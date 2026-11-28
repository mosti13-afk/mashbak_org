"use client"; // reads the address: a not-found page gets no params

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Logo } from "@/components/ui";
import { isLocale, type Locale } from "@/i18n/config";
import copy from "@/i18n/messages/error-page.json";

/* An address that does not exist, in the visitor's language with a way on (audit 22 Nov 2026, U3: one line in three
   languages and only the logo to tap). Inside the member area the way on is the member home and Mashbakni; in Admin
   the overview; elsewhere the public home page. The layout above keeps lang and dir. */
export default function NotFound() {
  const raw = useParams<{ locale?: string }>()?.locale;
  const seg = (usePathname() ?? "").split("/");
  const locale: Locale = raw && isLocale(raw) ? raw : isLocale(seg[1] ?? "") ? (seg[1] as Locale) : "ar";
  const area = seg[2] === "app" || seg[2] === "admin" ? seg[2] : null;
  const t = copy[locale];
  return (
    <main className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 px-4 text-center" data-testid="not-found">
      <Logo height={56} />
      <p className="text-[56px] font-bold leading-none text-navy" dir="ltr">404</p>
      <h1 className="text-[20px] font-bold text-navy-ink">{t.notFound.title}</h1>
      <p className="max-w-md text-[16px] leading-7 text-ink-2">{t.notFound.text}</p>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
        <Link href={`/${locale}${area ? `/${area}` : ""}`} className="btn btn-primary" data-testid="not-found-home">{t.home}</Link>
        {area === "app" && <Link href={`/${locale}/app/mashbakni`} className="btn btn-outline" data-testid="not-found-ask">{t.notFound.ask}</Link>}
      </div>
    </main>
  );
}
