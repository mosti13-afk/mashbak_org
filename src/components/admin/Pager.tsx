import Link from "next/link";
import { adminDict } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";

/**
 * Previous and next links under an Admin list (30 rows a page). `href(page)` builds the address of a page with the
 * list's filters kept. Nothing is rendered for a list that fits on one page.
 */
export function Pager({ locale, p, href }: {
  locale: Locale; p: { page: number; pages: number; total: number; from: number; to: number }; href: (page: number) => string;
}) {
  const U = adminDict[locale].ui;
  if (p.pages <= 1) return null;
  const fill = (s: string, v: Record<string, number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
  const side = "btn btn-outline h-11 min-w-24";
  const off = "btn btn-outline h-11 min-w-24 cursor-not-allowed opacity-50";
  return (
    <nav aria-label={U.pager} className="mt-4 flex flex-wrap items-center justify-between gap-3" data-testid="pager">
      {p.page > 1 ? <Link href={href(p.page - 1)} rel="prev" className={side}>{U.prev}</Link> : <span aria-disabled="true" className={off}>{U.prev}</span>}
      <p className="text-center text-[14px] text-ink-2" aria-live="polite">
        <span className="block font-bold text-ink">{fill(U.pageOf, { page: p.page, pages: p.pages })}</span>
        <span>{fill(U.shown, { from: p.from, to: p.to, total: p.total })}</span>
      </p>
      {p.page < p.pages ? <Link href={href(p.page + 1)} rel="next" className={side}>{U.next}</Link> : <span aria-disabled="true" className={off}>{U.next}</span>}
    </nav>
  );
}
