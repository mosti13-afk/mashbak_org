import { ArrowRight, BellOff, CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { siteDict } from "@/i18n/site";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { confirmUnsubscribe } from "@/server/actions/unsubscribe";
import { readUnsubscribeToken } from "@/server/notify/unsubscribe";
import { notifyVars } from "@/server/notify/vars";

// /[locale]/unsubscribe?t= (docs/plans/M4.md decision 13): the link in digest and broadcast emails. GET only shows a
// confirmation with a POST button, so mail scanners that open links cannot unsubscribe anyone; the form then turns the
// category's email off and shows the done state. Public page (no session needed), never indexed, minimal shell.

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await pageLocale(params);
  return { title: notifyVars[locale].unsubscribe.title, robots: { index: false, follow: false } };
}

export default async function UnsubscribePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const U = notifyVars[locale].unsubscribe;
  const N = siteDict[locale].nav;
  const q = await searchParams;
  const token = sp(q.t) ?? "";
  const parsed = readUnsubscribeToken(token);
  const category = parsed ? U.categories[parsed.category] : "";
  const settings = `/${locale}/app/account/notifications`;
  const done = sp(q.done) === "1";
  const error = sp(q.error) === "1";

  const settingsLink = (
    <Link href={settings} className="btn btn-outline btn-lg mt-6 w-full" data-testid="unsubscribe-settings">{U.settings}</Link>
  );

  return (
    <main className="flex min-h-dvh flex-col bg-sky pb-[env(safe-area-inset-bottom)]">
      <header className="container-x flex h-16 items-center justify-between">
        <Link href={`/${locale}`} aria-label={N.backHome}><Logo height={40} /></Link>
        <Link href={`/${locale}`} className="inline-flex h-11 items-center gap-1.5 text-[14px] text-ink-2 hover:text-navy"><ArrowRight className="h-4 w-4 ltr:rotate-180" />{N.back}</Link>
      </header>

      <div className="flex flex-1 items-start justify-center px-4 pb-10 pt-4 sm:items-center sm:pt-0">
        <section className="w-full max-w-[440px] rounded-[28px] bg-white p-6 ring-1 ring-line sm:p-8" data-testid="unsubscribe">
          {!parsed ? (
            <>
              <h1 className="t-h1">{U.title}</h1>
              <p role="alert" className="mt-4 text-[16px] leading-7 text-ink-2" data-testid="unsubscribe-invalid">{U.invalid}</p>
              {settingsLink}
            </>
          ) : done ? (
            <>
              <CheckCircle2 aria-hidden className="h-10 w-10 text-green-deep" strokeWidth={1.75} />
              <h1 className="t-h1 mt-3">{U.title}</h1>
              <p role="status" className="mt-4 text-[16px] leading-7 text-ink-2" data-testid="unsubscribe-done">{U.done.replace("{category}", category)}</p>
              {settingsLink}
            </>
          ) : (
            <>
              <BellOff aria-hidden className="h-10 w-10 text-navy" strokeWidth={1.75} />
              <h1 className="t-h1 mt-3">{U.title}</h1>
              {error && <p role="alert" className="mt-4 rounded-[14px] bg-[#fdecea] px-4 py-3 text-[14px] text-[#b3261e]">{U.error}</p>}
              <p className="mt-4 text-[16px] leading-7 text-ink-2">{U.body.replace("{category}", category)}</p>
              <form action={confirmUnsubscribe} className="mt-6">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="t" value={token} />
                <SubmitButton className="btn btn-primary btn-lg w-full">{U.confirm}</SubmitButton>
              </form>
              <Link href={settings} className="mt-3 inline-flex h-11 w-full items-center justify-center text-[14px] text-ink-2 underline">{U.settings}</Link>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
