import type { ReactNode } from "react";
import type { Locale } from "@/i18n";
import { siteDict } from "@/i18n/site";
import { fmtDate } from "@/lib/format";
import { PageHero } from "./sections";

/** id: a fixed anchor for a section other pages link to; the rest are s1, s2... by place */
export type LegalSection = { id?: string; h: string; p?: string; li?: string[] };

/** Policy-style page (P9, P10): hero with "last updated", contents list on desktop, numbered sections, a closing box. */
// note: an optional line under the date (the privacy policy's version and the law it follows, 7 Dec 2026)
// small: body text at 14 px instead of 16 (the privacy policy, Mostafa 7 Dec 2026: "the text a bit smaller")
export function LegalPage({ locale, title, sub, updated, sections, note, small, children }: { locale: Locale; title: string; sub: string; updated: string; sections: LegalSection[]; note?: string; small?: boolean; children?: ReactNode }) {
  const t = siteDict[locale].policy;
  return (
    <>
      <PageHero a={title} sub={sub}>
        <p className="text-[14px] text-ink-2">{t.updated}: <time dateTime={updated}>{fmtDate(`${updated}T12:00:00Z`, locale)}</time>{note && <> · <span data-testid="legal-note">{note}</span></>}</p>
      </PageHero>
      <section className="container-x grid gap-8 pb-16 lg:grid-cols-[260px_1fr]">
        <nav aria-label={t.toc} className="hidden h-fit rounded-[24px] bg-sky p-5 lg:sticky lg:top-24 lg:block">
          <p className="mb-3 font-bold text-ink">{t.toc}</p>
          <ol className="space-y-2 text-[14px]">{sections.map((x, i) => <li key={i}><a href={`#${x.id ?? `s${i + 1}`}`} className="flex gap-2 text-ink-2 hover:text-navy"><span className="w-5 shrink-0 text-ink-2">{i + 1}</span>{x.h}</a></li>)}</ol>
        </nav>
        <div className={`min-w-0 max-w-[68ch] ${small ? "space-y-6" : "space-y-8"}`} data-small={small || undefined}>
          {sections.map((x, i) => (
            <article key={i} id={x.id ?? `s${i + 1}`} className="scroll-mt-24">
              <h2 className="t-h2">{i + 1}. {x.h}</h2>
              {x.p && <p className={`mt-3 break-words text-ink-2 ${small ? "text-[14px] leading-7" : "leading-8"}`}>{x.p}</p>}
              {x.li && <ul className={`mt-3 list-disc space-y-1.5 ps-5 text-ink-2 marker:text-green-deep ${small ? "text-[14px] leading-7" : ""}`}>{x.li.map((l) => <li key={l} className="break-words">{l}</li>)}</ul>}
            </article>
          ))}
          {children}
        </div>
      </section>
    </>
  );
}
