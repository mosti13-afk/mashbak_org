import { randomUUID } from "node:crypto";
import { ArrowRight, Mail, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import Link from "next/link";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { demoLogin, logout, resetLogin, sendLoginCode, sendPhoneLoginCode, verifyLoginCode, verifyPhoneLoginCode } from "@/app/actions";
import { CodeBoxes, ResendAfter } from "@/components/auth/CodeBoxes";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { PageBeacon } from "@/components/site/PageBeacon";
import { SocialIcon } from "@/components/site/Social";
import { COIMPACT_URL, CoImpactLogo, Logo } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { ForgetKeptForms } from "@/components/ui/KeptForm";
import { pagesDict } from "@/i18n/pages";
import { siteDict } from "@/i18n/site";
import { NONCE_HEADER } from "@/lib/csp";
import { DEMO_LOGIN, GOOGLE_CLIENT_ID } from "@/lib/env";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { pageMetadata } from "@/lib/seo";
import { getViewer } from "@/lib/session";
import { LOGIN_EMAIL_COOKIE } from "@/server/auth/codes";
import { linkedinEnabled } from "@/server/auth/linkedin";
import { LOGIN_PHONE_COOKIE, phoneLoginOffered } from "@/server/auth/phone-login";
import { safeNext } from "@/server/actions/back";

// Ported from H/06-source-code/src/app/[locale]/login/page.tsx. Email code sign-in (docs/specs/03-auth.md); the demo
// buttons show above it when DEMO_LOGIN is on (local and staging), where the reference replaced the form with them.
// M2: the Google and LinkedIn buttons (reference `social` block) above the email form, each only when configured
// (docs/plans/M2.md decisions 2 and 3).
// D62 (14 Nov 2026): the code can also come by text message to the member's mobile number (?by=phone), offered only
// where the code really goes out by SMS (src/server/auth/phone-login.ts).

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await pageLocale(params);
  const seo = pagesDict[locale].seo.login;
  return pageMetadata({ locale, path: "/login", title: seo.title, description: seo.description, noindex: true }); // a sign-in page is not a search result
}

export default async function Login({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const L = siteDict[locale].login;
  const N = siteDict[locale].nav;
  const q = await searchParams;
  // R23: a return path (member or admin area of this locale) from the session guards, e.g. a scanned check-in QR
  const next = safeNext(sp(q.next), locale);
  const viewer = await getViewer();
  if (viewer && (viewer.status === "active" || viewer.role === "admin")) redirect(next ?? `/${locale}/${viewer.role === "admin" ? "admin" : "app"}`);
  const jar = await cookies();
  const pendingEmail = jar.get(LOGIN_EMAIL_COOKIE)?.value;
  const phoneOffered = phoneLoginOffered();
  const by = phoneOffered && sp(q.by) === "phone" ? "phone" : "email";
  const pendingPhone = by === "phone" ? jar.get(LOGIN_PHONE_COOKIE)?.value : undefined;
  const step = sp(q.step) === "code" && (by === "phone" ? pendingPhone : pendingEmail) ? "code" : "email";
  const errors: Record<string, string> = {
    email: L.badEmail,
    notfound: L.notFound,
    rate: L.rate,
    send: L.sendFailed,
    code: L.badCode,
    suspended: L.suspended,
    oauth: L.oauthFailed,
    phone: L.badPhone,
    nophone: L.phoneNotFound,
  };
  const err = sp(q.error);
  const errText = err && Object.hasOwn(errors, err) ? errors[err] : null;
  // "Your application is under review": a signed-in pending profile, or (no session) an email whose application is
  // still pending, from the sign-in gate on the email, Google and LinkedIn paths (?error=pending).
  const underReview = (viewer && viewer.status !== "active") || err === "pending";
  const hidden = <><input type="hidden" name="locale" value={locale} />{next && <input type="hidden" name="next" value={next} />}</>;
  const nx = next ? `next=${encodeURIComponent(next)}` : "";
  // Email or mobile: two links, no script. Each keeps the return path.
  const choice = phoneOffered && (
    <nav className="seg mb-5 sm:flex sm:w-full sm:[&>a]:flex-1" data-testid="login-by">
      <Link href={`/${locale}/login${nx ? `?${nx}` : ""}`} aria-current={by === "email" ? "page" : undefined}><Mail className="h-4 w-4" aria-hidden />{L.email}</Link>
      <Link href={`/${locale}/login?by=phone${nx ? `&${nx}` : ""}`} aria-current={by === "phone" ? "page" : undefined}><Smartphone className="h-4 w-4" aria-hidden />{L.phoneTab}</Link>
    </nav>
  );
  // D116 (UI-02): six boxes over one real input (paste and the phone's code suggestion keep working)
  const codeInput = <CodeBoxes label={L.code} />;
  const linkedin = linkedinEnabled();
  const divider = <div className="my-6 flex items-center gap-3 text-[14px] text-mist"><span className="h-px flex-1 bg-line" />{L.or}<span className="h-px flex-1 bg-line" /></div>;
  const social = (GOOGLE_CLIENT_ID || linkedin) && (
    <>
      <div className="grid gap-3">
        {GOOGLE_CLIENT_ID && <GoogleButton clientId={GOOGLE_CLIENT_ID} locale={locale} next={next} nonce={(await headers()).get(NONCE_HEADER) ?? undefined} />}
        {linkedin && (
          <a href={`/auth/linkedin?locale=${locale}`} data-testid="linkedin-signin" className="btn btn-outline btn-lg w-full">
            <span className="text-[#0A66C2]"><SocialIcon name="linkedin" className="h-5 w-5" /></span>{L.linkedin}
          </a>
        )}
      </div>
      {divider}
    </>
  );

  return (
    <main className="flex min-h-dvh flex-col bg-sky">
      <PageBeacon />
      <ForgetKeptForms />
      <header className="container-x flex h-16 items-center justify-between">
        <Link href={`/${locale}`} aria-label={N.backHome}><Logo height={40} /></Link>
        <Link href={`/${locale}`} className="inline-flex h-11 items-center gap-1.5 text-[14px] text-mist hover:text-navy"><ArrowRight className="h-4 w-4 ltr:rotate-180" />{N.back}</Link>
      </header>

      <div className="flex flex-1 flex-col items-center justify-start px-4 pb-10 pt-4 sm:justify-center sm:pt-0">
        <section className="w-full max-w-[440px] rounded-[24px] bg-white p-6 ring-1 ring-line sm:p-8">
          <h1 className="t-h1">{L.heading}</h1>

          {underReview && (
            <div role="status" data-testid="login-pending" className="mt-5 rounded-[20px] bg-mint-soft p-4">
              <p className="font-bold text-navy">{L.pendingTitle}</p>
              <p className="mt-1 text-[16px] text-ink-2">{L.pendingBody}</p>
              {viewer && <form action={logout} className="mt-3">{hidden}<SubmitButton className="btn btn-outline btn-sm">{t.common.logout}</SubmitButton></form>}
            </div>
          )}

          {/* A form sent after the session ended (A11Y-12): say why the member is here; they come back to the page after sign-in */}
          {sp(q.expired) === "1" && !underReview && (
            <p role="status" data-testid="login-expired" className="mt-5 rounded-[20px] bg-mint-soft p-4 text-[16px] leading-7 text-ink">{L.expired}</p>
          )}

          <div className="mt-6">
            {errText && <p role="alert" className="mb-4 rounded-xl bg-[#fdecea] px-4 py-3 text-[14px] text-[#b3261e]">{errText}</p>}

            {step === "email" ? (
              <>
                {DEMO_LOGIN && (
                  <>
                    <div className="grid gap-3">
                      <form action={demoLogin}>{hidden}<input type="hidden" name="as" value="member" />
                        <SubmitButton className="btn btn-primary btn-lg w-full"><UserRound className="h-4 w-4" />{t.login.demoMember}</SubmitButton></form>
                      <form action={demoLogin}>{hidden}<input type="hidden" name="as" value="admin" />
                        <SubmitButton className="btn btn-outline btn-lg w-full"><ShieldCheck className="h-4 w-4" />{t.login.demoAdmin}</SubmitButton></form>
                    </div>
                    {divider}
                  </>
                )}
                {social}
                {choice}
                {by === "phone" ? (
                  <form action={sendPhoneLoginCode} className="space-y-4" data-testid="login-phone-form">
                    {hidden}
                    <input type="hidden" name="nonce" value={randomUUID()} />
                    <label className="block">
                      <span className="label">{L.phone}</span>
                      <span className="relative block">
                        <Smartphone className="pointer-events-none absolute start-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-mist" />
                        <input name="phone" type="tel" required maxLength={32} autoComplete="tel" inputMode="tel" dir="ltr" placeholder="050 123 4567" className="input px-11 rtl:text-right" />
                      </span>
                      <span className="mt-1.5 block text-[14px] leading-6 text-ink-2">{L.phoneHint}</span>
                    </label>
                    <SubmitButton className="btn btn-primary btn-lg w-full">{L.sendCode}</SubmitButton>
                  </form>
                ) : (
                  <form action={sendLoginCode} className="space-y-4">
                    {hidden}
                    <label className="block">
                      <span className="label">{L.email}</span>
                      <span className="relative block">
                        <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-mist" />
                        <input name="email" type="email" required maxLength={254} autoComplete="email" inputMode="email" dir="ltr" placeholder={L.emailPh} className="input px-11 rtl:text-right" />
                      </span>
                    </label>
                    <SubmitButton className="btn btn-primary btn-lg w-full">{L.sendCode}</SubmitButton>
                  </form>
                )}
              </>
            ) : by === "phone" ? (
              <>
                <p className="text-[16px] leading-7 text-ink-2">{L.codeSentPhone} <b dir="ltr" className="inline-block text-ink">{pendingPhone}</b></p>
                <form action={verifyPhoneLoginCode} className="mt-5 space-y-4">
                  {hidden}
                  {codeInput}
                  <SubmitButton className="btn btn-primary btn-lg w-full">{L.verify}</SubmitButton>
                </form>
                <div className="mt-4 flex items-center justify-center gap-5 text-[14px]">
                  <form action={sendPhoneLoginCode}>{hidden}<input type="hidden" name="phone" value={pendingPhone} /><input type="hidden" name="nonce" value={randomUUID()} /><input type="hidden" name="step" value="code" /><ResendAfter label={L.resend} waiting={L.resendIn} /></form>
                  <form action={resetLogin}>{hidden}<input type="hidden" name="by" value="phone" /><button className="h-11 text-ink-2">{L.changePhone}</button></form>
                </div>
              </>
            ) : (
              <>
                {/* D116 (UI-02): the address on its own line, never broken inside a word; a very long one is cut with an ellipsis */}
                <p className="text-[16px] leading-7 text-ink-2">{L.codeSent}</p>
                <p dir="ltr" className="bidi truncate text-[16px] font-bold text-ink" title={pendingEmail} data-testid="login-email">{pendingEmail}</p>
                <form action={verifyLoginCode} className="mt-5 space-y-4">
                  {hidden}
                  {codeInput}
                  <SubmitButton className="btn btn-primary btn-lg w-full">{L.verify}</SubmitButton>
                </form>
                <div className="mt-4 flex items-center justify-center gap-5 text-[14px]">
                  <form action={sendLoginCode}>{hidden}<input type="hidden" name="email" value={pendingEmail} /><input type="hidden" name="step" value="code" /><ResendAfter label={L.resend} waiting={L.resendIn} /></form>
                  <form action={resetLogin}>{hidden}<button className="h-11 text-ink-2">{L.change}</button></form>
                </div>
              </>
            )}
          </div>

          <div className="mt-8 border-t border-line pt-5 text-[14px] text-ink-2">
            <p>{L.notMember} <Link href={`/${locale}/application`} className="font-bold text-navy hover:underline">{siteDict[locale].apply}</Link></p>
            <p className="mt-2">{L.trouble} <Link href={`/${locale}/contact`} className="text-navy underline underline-offset-2">{L.support}</Link></p>
          </div>
        </section>
        {/* Who stands behind the sign-in: Mashbak is a Co-Impact community */}
        <a href={COIMPACT_URL} target="_blank" rel="noreferrer" data-testid="login-coimpact" aria-label={siteDict[locale].footer.endorsement} className="mt-4 inline-flex min-h-11 items-center opacity-80 hover:opacity-100">
          <CoImpactLogo height={20} />
        </a>
      </div>
    </main>
  );
}
