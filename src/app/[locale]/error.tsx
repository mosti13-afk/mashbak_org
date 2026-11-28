"use client"; // error boundaries are Client Components

import { useParams } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "@/components/ui";
import { isLocale, type Locale } from "@/i18n/config";
import copy from "@/i18n/messages/error-page.json";

/* Any error below the locale layout (a page, the site, member or Admin shell): the visitor's language instead of the
   framework's English page (site review, 13 Nov 2026). The layout above keeps lang and dir. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const raw = useParams<{ locale?: string }>()?.locale;
  const locale: Locale = raw && isLocale(raw) ? raw : "ar";
  const t = copy[locale];
  useEffect(() => {
    console.error(error); // the server log holds the details under the same digest
  }, [error]);
  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 px-4 text-center" data-testid="error-page">
      <Logo height={56} />
      <h1 className="text-[20px] font-bold text-navy-ink">{t.title}</h1>
      <p className="max-w-md text-[16px] leading-7 text-ink-2">{t.text}</p>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={() => retry()} className="btn btn-primary">{t.retry}</button>
        {/* a full page load, so a broken client state is dropped too */}
        <a href={`/${locale}`} className="inline-flex min-h-11 items-center px-3 text-[14px] font-bold text-navy underline-offset-4 hover:underline">{t.home}</a>
      </div>
    </main>
  );
}
