import type { Metadata } from "next";
import { getDict, isLocale, type Dict, type Locale } from "@/i18n";
import { opsDict, type OpsDict } from "@/i18n/admin-ops";
import { SITE_NAME } from "@/lib/seo";

/** «الإدارة: الفعاليات | مشبك» (A11Y-02, 16 Nov 2026). Absolute, because a layout's title template does not reach the
 *  page in its own folder (the Admin overview), and every Admin page should read the same way. */
export function adminPageTitle(locale: Locale, page: string): Metadata["title"] {
  return { absolute: `${opsDict[locale].titlePrefix.replace("{page}", page)} | ${SITE_NAME[locale]}` };
}

/**
 * `generateMetadata` for an Admin page (A11Y-02): the page's own name, from the words on its heading. One line per page:
 * `export const generateMetadata = adminTitle((t) => t.admin.nav.jobs);`
 */
export function adminTitle(pick: (t: Dict, o: OpsDict, locale: Locale) => string) {
  return async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => {
    const { locale: raw } = await params;
    const locale: Locale = isLocale(raw) ? raw : "ar";
    return { title: adminPageTitle(locale, pick(getDict(locale), opsDict[locale], locale)) };
  };
}
