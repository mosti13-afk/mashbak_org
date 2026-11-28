import type { ReactNode } from "react";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { PageBeacon } from "@/components/site/PageBeacon";
import { pagesDict } from "@/i18n/pages";
import { pageLocale } from "@/lib/page";

export default async function SiteLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await pageLocale(params);
  return (
    <>
      <a href="#main-content" className="sr-only z-50 rounded-[14px] bg-navy px-4 py-3 font-bold text-white focus:not-sr-only focus:fixed focus:start-3 focus:top-3">{pagesDict[locale].a11y.skip}</a>
      <Header locale={locale} />
      <main id="main-content" tabIndex={-1} className="outline-none">{children}</main>
      <Footer locale={locale} />
      <PageBeacon />
    </>
  );
}
