import { FieldMessages } from "@/components/ui/FieldMessages";
import { Haptics } from "@/components/ui/Haptics";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { preload } from "react-dom";
import "../globals.css";
import "../mashbakni.css";
import { getDict, isLocale, localeMeta, type Locale } from "@/i18n";
import { pagesDict } from "@/i18n/pages";
import { ServiceWorker } from "@/components/pwa";
import uiClient from "@/i18n/messages/ui-client.json";
import { DEMO_LOGIN, SITE_URL } from "@/lib/env";
import { SITE_NAME } from "@/lib/seo";

// Content comes from the database and the session, so every page renders on request
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "ar";
  const seo = pagesDict[locale].seo.home;
  const brand = SITE_NAME[locale];
  // Defaults for pages without their own metadata (member and admin areas); public pages call pageMetadata (M2 decision 7).
  return {
    title: { default: seo.title, template: `%s | ${brand}` },
    description: seo.description,
    metadataBase: new URL(SITE_URL),
    openGraph: { siteName: brand, title: seo.title, description: seo.description, images: [`/og/${locale}.png`] },
    applicationName: brand,
    appleWebApp: { capable: true, title: brand, statusBarStyle: "default" },
    icons: { icon: [{ url: "/icons/favicon-32.png", sizes: "32x32" }, { url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
    formatDetection: { telephone: false },
  };
}

const FIRST_FONTS: Record<Locale, string[]> = {
  // Quicksand 400 too: digits in dates, times and counts are on the first screen of every member page (PERF-12)
  ar: ["/fonts/ooredoo/ooredoo-arabic-Regular.woff2", "/fonts/ooredoo/ooredoo-arabic-Heavy.woff2", "/fonts/live/quicksand-latin-400-normal.woff2"],
  he: ["/fonts/live/varela-round-hebrew-400-normal.woff2"],
  en: ["/fonts/live/quicksand-latin-400-normal.woff2", "/fonts/live/quicksand-latin-700-normal.woff2"],
};

export const viewport: Viewport = { themeColor: "#0a476d", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function LocaleLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "ar";
  const t = getDict(locale);
  // The fonts the first screen is written in, fetched with the page instead of after the stylesheet is read (site
  // review, 13 Nov 2026: the phone home page shifted when the Arabic font arrived). English text uses Quicksand everywhere.
  for (const href of FIRST_FONTS[locale]) preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <html lang={locale} dir={localeMeta[locale].dir}>
      <body className="min-h-dvh">
        {DEMO_LOGIN && (
          <div className="bg-navy-ink px-4 py-1.5 text-center text-[12px] font-bold tracking-wide text-white/80">{t.common.demoBanner}</div>
        )}
        {children}
        <ServiceWorker />
        <Haptics />
        <FieldMessages required={uiClient[locale].fieldRequired} email={uiClient[locale].fieldEmail} />
      </body>
    </html>
  );
}
