import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isLocale } from "@/i18n/config";
import copy from "@/i18n/messages/error-page.json";

// The tab says what the page says (audit 22 Nov 2026, B6: an unknown address carried the home page's title)
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: copy[isLocale(locale) ? locale : "ar"].notFound.title, robots: { index: false, follow: false } };
}

// Any unknown path under a locale renders our localized not-found page (with lang and dir), not Next's default.
export default function CatchAll() {
  notFound();
}
