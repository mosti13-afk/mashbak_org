import { BadgeCheck, Check, Mail, MessageCircle } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ApplicationForm } from "@/components/forms/ApplicationForm";
import { ClearApplyDraft } from "@/components/forms/ClearApplyDraft";
import { pagesDict } from "@/i18n/pages";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { optionsFor } from "@/lib/dropdowns";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { jerusalemToday } from "@/lib/schemas/application";
import { pageMetadata } from "@/lib/seo";
import { whatsappConfigured } from "@/server/notify/providers/select";
import { getViewer } from "@/lib/session";
import { loginPath } from "@/server/actions/back";

// Ported from H/06-source-code/src/app/[locale]/(site)/application/page.tsx (P7, V3, V4). The inline S block and the
// error texts moved to public-site.json (application.confirmation, application.errors; docs/plans/M2.md decision 12).

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await pageLocale(params);
  const seo = pagesDict[locale].seo.application;
  return pageMetadata({ locale, path: "/application", title: seo.title, description: seo.description });
}

/** Latest date of birth that is 18 today in Jerusalem (Feb 29 falls back to Feb 28). */
function maxBirthDate(): string {
  const [y, m, d] = jerusalemToday().split("-");
  const day = m === "02" && d === "29" ? "28" : d;
  return `${Number(y) - 18}-${m}-${day}`;
}

export default async function Application({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const t = siteDict[locale];
  const q = await searchParams;
  const viewer = await getViewer();
  if (viewer && (viewer.status === "active" || viewer.role === "admin")) redirect(`/${locale}/app`); // bug report #8

  // PLAN D123: the email or phone was on the admins' auto-accept list, so the application is already accepted
  if (sp(q.ok) === "accepted") {
    return (
      <div className="container-x max-w-3xl py-10 sm:py-16" data-testid="application-accepted">
        <ClearApplyDraft />
        <span className="grid h-14 w-14 place-items-center rounded-[20px] bg-mint-soft text-green-deep"><BadgeCheck className="h-6 w-6" /></span>
        <h1 className="mt-5 t-h1">{t.application.acceptedTitle}</h1>
        <p className="mt-2 text-[16px] leading-8 text-ink-2">{t.application.acceptedBody}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link href={loginPath(locale)} className="btn btn-primary">{t.application.acceptedCta}</Link>
          <Link href={`/${locale}`} className="btn btn-ghost">{t.nav.backHome}</Link>
        </div>
      </div>
    );
  }

  if (sp(q.ok)) {
    const S = t.application.confirmation;
    const wa = whatsappConfigured();
    return (
      <div className="container-x max-w-3xl py-10 sm:py-16" data-testid="application-submitted">
        <ClearApplyDraft />
        <span className="grid h-14 w-14 place-items-center rounded-[20px] bg-mint-soft text-green-deep"><BadgeCheck className="h-6 w-6" /></span>
        <h1 className="mt-5 t-h1">{t.application.successTitle}</h1>
        <p className="mt-2 text-[16px] leading-8 text-ink-2">{t.application.successBody}</p>
        <ol className="mt-8 space-y-0">
          {S.steps.map((x, i) => (
            <li key={x} className="relative flex gap-4 pb-6 last:pb-0">
              {i < S.steps.length - 1 && <span className="absolute start-[15px] top-8 h-[calc(100%-24px)] w-px bg-line" aria-hidden />}
              <span className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-full text-[14px] font-bold ${i === 0 ? "bg-mint text-white" : "bg-haze text-mist"}`}>{i === 0 ? <Check className="h-4 w-4" /> : i + 1}</span>
              <span className={`min-w-0 pt-1 text-[16px] ${i === 0 ? "font-bold text-ink" : "text-ink-2"}`}>{x}</span>
            </li>
          ))}
        </ol>
        <section className="mt-10 rounded-[24px] bg-sky p-5 sm:p-6">
          <h2 className="text-[16px] font-bold text-navy-ink">{S.preview}</h2>
          {/* The WhatsApp card shows only once WhatsApp is connected (launch may come first, Mostafa 11 Nov 2026):
              the page must not promise a message that will not arrive. */}
          <div className={`mt-4 grid gap-3 ${wa ? "sm:grid-cols-2" : ""}`}>
            <div className="min-w-0 rounded-[20px] bg-white p-4 ring-1 ring-line">
              <p className="flex items-center gap-2 text-[14px] text-mist"><Mail className="h-4 w-4 shrink-0" /><span dir="ltr">info@mashbak.org</span></p>
              <p className="mt-2 font-bold text-ink">{t.application.successTitle}</p>
            </div>
            {wa && (
              <div className="min-w-0 rounded-[20px] bg-white p-4 ring-1 ring-line" data-testid="confirmation-whatsapp">
                <p className="flex items-center justify-between text-[14px] text-mist"><span className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-green-deep" />{S.wa}</span><span>{S.now}</span></p>
                <p className="mt-2 text-[14px] leading-6 text-ink">{S.msg}</p>
              </div>
            )}
          </div>
        </section>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link href={`/${locale}/our_programs`} className="btn btn-primary">{t.nav.programs}</Link>
          <Link href={`/${locale}`} className="btn btn-ghost">{t.nav.backHome}</Link>
        </div>
      </div>
    );
  }

  const dd = await repo.listDropdowns().catch(() => []);
  const lists = {
    city: optionsFor(dd, "CITY", locale), academic: optionsFor(dd, "ACADEMIC_TITLE", locale), org: optionsFor(dd, "ORGANIZATION", locale),
    years: optionsFor(dd, "YEARS_OF_EXPERIENCE", locale), sector: optionsFor(dd, "WORK_SECTOR", locale), heard: optionsFor(dd, "REFERRAL_SOURCE", locale),
  };
  const E = t.application.errors;
  const err = sp(q.error);
  // "member": the email already belongs to a member (decision 9 counts it as a duplicate), who is pointed to sign-in
  const error = err === "member"
    ? <>{E.member}{" "}<Link href={loginPath(locale)} className="flex min-h-11 w-fit items-center underline underline-offset-2">{t.login.title}</Link></>
    // "phone": the number is already with us under another email (PLAN D129)
    : err === "phone"
    ? <>{E.phone}{" "}<span className="flex flex-wrap gap-x-5"><Link href={loginPath(locale)} className="flex min-h-11 w-fit items-center underline underline-offset-2">{t.login.title}</Link><Link href={`/${locale}/contact`} className="flex min-h-11 w-fit items-center underline underline-offset-2">{t.nav.contact}</Link></span></>
    : err === "age" ? E.age : err === "dup" ? E.dup : err === "rate" ? E.rate : err ? E.invalid : undefined;
  return (
    <>
      {/* PageHero (narrow) of the reference sections.tsx */}
      <section className="bg-white pb-6 pt-6 md:pb-10 md:pt-12">
        <div className="container-x max-w-3xl">
          <h1 className="text-balance text-[28px] font-bold leading-[1.25] text-navy-ink md:text-[40px]">{[t.application.titleA, t.application.titleB].filter(Boolean).join(" ")}</h1>
          <p className="mt-3 text-balance text-[16px] leading-8 text-ink-2 md:text-[20px]">{t.application.sub}</p>
        </div>
      </section>
      <section className="container-x max-w-3xl pb-16">
        <ApplicationForm t={t.application} locale={locale} lists={lists} maxDob={maxBirthDate()} error={error} cameFor={sp(q.for) === "conference" ? "conference" : undefined} />
      </section>
    </>
  );
}
