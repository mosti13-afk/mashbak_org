import clsx from "clsx";
import { ArrowLeft, ArrowRight, CalendarDays, Clock, Mail, MapPin, Phone, Sparkles } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getDict, type Locale } from "@/i18n";
import { tr } from "@/i18n/config";
import { pagesDict } from "@/i18n/pages";
import { siteDict } from "@/i18n/site";
import { PHONE_PATTERN } from "@/lib/schemas/contact";
import { contact, workingHours } from "@/lib/settings";
import type { Faq as FaqT, MemberReview, Program, SiteSettings } from "@/lib/types";
import { submitContact } from "@/server/actions/contact";
import { SubmitButton } from "../ui/client";
import { BubbleBand } from "./brand";
import { Faq, Quote, ReviewsRail } from "./interactive";
import { SafeSvg } from "./SafeSvg";
import { SocialRow } from "./Social";

// Ported from H/06-source-code/src/components/site/sections.tsx (unused Pillars, JoinSteps, ContactSection dropped).
export { SafeSvg };

export function SectionHead({ a, b, c, desc, center = true, className }: { a?: string; b?: string; c?: string; desc?: string; center?: boolean; className?: string }) {
  return (
    <div className={clsx("flex flex-col gap-3", center ? "items-center text-center" : "items-start text-start", className)}>
      <h2 className="max-w-3xl text-balance text-[28px] font-bold leading-[1.3] text-navy-ink md:text-[40px]">{[a, b, c].filter(Boolean).join(" ")}</h2>
      {desc && <p className="max-w-2xl text-balance text-[16px] leading-8 text-ink-2 md:text-[20px]">{desc}</p>}
    </div>
  );
}

/** "8 sessions · 3 months", only the parts a program provides (Q28). */
export function programLength(p: Program, locale: Locale) {
  const t = siteDict[locale].programs;
  return [p.sessions_count ? `${p.sessions_count} ${t.sessions}` : "", p.duration_months ? `${p.duration_months} ${t.months}` : ""].filter(Boolean).join(" · ");
}

export function ProgramTile({ p, locale }: { p: Program; locale: Locale }) {
  const len = programLength(p, locale);
  return (
    <Link href={`/${locale}/our_programs/${p.slug}`} className="card-link group flex h-full flex-col rounded-[24px] border border-line bg-white p-5 hover:border-navy/30">
      <span className="grid h-16 w-16 place-items-center overflow-hidden rounded-[18px] bg-sky p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.icon_url ? <img src={p.icon_url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" /> : <Sparkles className="h-7 w-7 text-mint" />}
      </span>
      <h3 className="mt-4 text-[20px] font-bold text-navy-ink" dir="auto">{tr(p.title, locale)}</h3>
      <p className="mt-1.5 line-clamp-3 flex-1 text-[16px] leading-7 text-ink-2">{tr(p.summary, locale)}</p>
      {/* length on one side, the "opens a page" arrow on the other, so every tile ends on the same line */}
      <span className="mt-4 flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[14px] text-ink-2">{len && <><Clock className="h-4 w-4" aria-hidden />{len}</>}</span>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky text-navy transition-colors group-hover:bg-navy group-hover:text-white" aria-hidden><ArrowRight className="h-4 w-4 rtl:rotate-180" /></span>
      </span>
    </Link>
  );
}

export function ProgramsSection({ programs, locale, limit = 6 }: { programs: Program[]; locale: Locale; limit?: number }) {
  const t = siteDict[locale].programs;
  return (
    <section data-landing-section="programs" className="bg-white py-16 md:py-24">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHead a={t.titleA} b={t.titleB} desc={t.body} center={false} />
          <Link href={`/${locale}/our_programs`} className="btn btn-outline">{t.all}</Link>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{programs.slice(0, limit).map((p) => <ProgramTile key={p.id} p={p} locale={locale} />)}</div>
      </div>
    </section>
  );
}

/** Home page: the first three programs (review 11 Nov 2026), each with its logo, name and its summary in one to three
    sentences (Mostafa, 13 Nov 2026: visitors should know what each one is without opening it). Phones list them one
    under the other; wider screens show three cards in a row. */
export function ProgramsStrip({ programs, locale, limit = 3 }: { programs: Program[]; locale: Locale; limit?: number }) {
  const t = siteDict[locale].programs;
  if (!programs.length) return null;
  return (
    <section data-landing-section="programs" className="bg-white py-16 md:py-24">
      <div className="container-x">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="max-w-3xl text-balance text-[28px] font-bold leading-[1.3] text-navy-ink md:text-[40px]">{[t.titleA, t.titleB].filter(Boolean).join(" ")}</h2>
          <Link href={`/${locale}/our_programs`} className="btn btn-outline max-sm:hidden">{t.all}</Link>
        </div>
        <ul className="mt-7 grid gap-3 sm:gap-4 md:grid-cols-3" data-testid="programs-strip">
          {programs.slice(0, limit).map((p) => (
            <li key={p.id} className="min-w-0">
              <Link href={`/${locale}/our_programs/${p.slug}`} className="card-link flex h-full gap-4 rounded-[20px] bg-white p-4 ring-1 ring-line hover:ring-navy/30 sm:p-5 md:flex-col md:gap-3">
                <span className="grid h-[72px] w-[72px] shrink-0 place-items-center overflow-hidden rounded-[18px] bg-sky p-1.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.icon_url ? <img src={p.icon_url} alt="" loading="lazy" className="max-h-full max-w-full object-contain" /> : <Sparkles className="h-6 w-6 text-mint" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-balance text-[16px] font-bold leading-6 text-navy-ink sm:text-[20px]" dir="auto">{tr(p.title, locale)}</span>
                  {tr(p.summary, locale) && <span className="mt-1 line-clamp-3 text-[14px] leading-6 text-ink-2 sm:text-[16px] sm:leading-7" dir="auto" data-testid="program-summary">{tr(p.summary, locale)}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex justify-center sm:hidden"><Link href={`/${locale}/our_programs`} className="btn btn-outline">{t.all}</Link></div>
      </div>
    </section>
  );
}

/** Every story it is given goes into the rail (three in view from md, one on a phone; the rest by swipe or the
    arrows). `limit` is for a caller that really wants fewer; the home page passes none. */
export function ReviewsSection({ reviews, locale, limit = reviews.length }: { reviews: MemberReview[]; locale: Locale; limit?: number }) {
  const t = siteDict[locale].reviews;
  return (
    <section data-landing-section="reviews" className="overflow-x-clip bg-sky py-16 md:py-24">
      <div className="container-x">
        <SectionHead a={t.titleA} b={t.titleB} c={t.titleC} desc={t.body} center={false} />
        <ReviewsRail label={t.badge} prev={t.prev} next={t.next}>
          {reviews.slice(0, limit).map((r) => (
            <figure key={r.id} className="flex w-[85%] shrink-0 snap-start flex-col md:w-[calc((100%-2rem)/3)]">
              {/* five lines, then "Read more" opens the whole quote in place (review 11 Nov 2026: full paragraphs made the
                  section 46% of the page's words on a phone; a silent cut read as a glitch, so the control is explicit) */}
              <blockquote className="bubble flex-1 bg-white p-5 text-[16px] leading-7 text-ink-2 ring-1 ring-line">
                {/* the headline is the member's own words too (admin: Member voices); a story without one shows the quote alone */}
                {r.headline?.[locale] && <p className="mb-2 text-balance text-[20px] font-bold leading-8 text-navy-ink" data-testid="review-headline" dir="auto">{r.headline[locale]}</p>}
                <Quote more={t.more} less={t.less}>{tr(r.quote, locale)}</Quote>
              </blockquote>
              <figcaption className="mt-5 flex items-center gap-3 px-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {r.photo_url ? <img src={r.photo_url} alt="" width={44} height={44} className="h-11 w-11 rounded-full object-cover" loading="lazy" /> : <span className="h-11 w-11 rounded-full bg-haze" />}
                <span className="min-w-0"><span className="block font-bold text-ink">{tr(r.name, locale)}</span><span className="bidi line-clamp-2 text-[14px] leading-5 text-ink-2" dir="auto">{[tr(r.role_title, locale), r.organization].filter(Boolean).join(" · ")}</span></span>
              </figcaption>
            </figure>
          ))}
        </ReviewsRail>
      </div>
    </section>
  );
}

/** `nested`: on the home page the FAQ belongs to the "how to join" section, so it is not counted as its own. */
export function FaqSection({ faqs, locale, limit, more, nested }: { faqs: FaqT[]; locale: Locale; limit?: number; more?: boolean; nested?: boolean }) {
  const t = siteDict[locale].faq;
  return (
    <section data-landing-section={nested ? undefined : "faq"} className={nested ? "bg-white py-16 md:py-24" : "bg-sky py-16 md:py-24"}>
      {nested ? (
        // Home (D101): the heading on one side and the questions on the other, on the same edges as every other
        // section; before, this was the only centred block of the page
        <div className="container-x grid gap-8 lg:grid-cols-[1fr_2fr] lg:gap-16">
          <div>
            <SectionHead a={t.titleA} b={t.titleB} center={false} />
            {more && limit && faqs.length > limit && <Link href={`/${locale}/faq`} className="btn btn-outline mt-6 max-lg:hidden">{t.all}</Link>}
          </div>
          <div>
            <Faq items={faqs.slice(0, limit ?? faqs.length).map((f) => ({ q: tr(f.question, locale), a: tr(f.answer, locale) }))} />
            {more && limit && faqs.length > limit && <div className="mt-6 lg:hidden"><Link href={`/${locale}/faq`} className="btn btn-outline">{t.all}</Link></div>}
          </div>
        </div>
      ) : (
        <div className="container-x max-w-3xl">
          <SectionHead a={t.titleA} b={t.titleB} center={false} />
          <div className="mt-8"><Faq items={faqs.slice(0, limit ?? faqs.length).map((f) => ({ q: tr(f.question, locale), a: tr(f.answer, locale) }))} /></div>
          {more && limit && faqs.length > limit && <div className="mt-6 text-center"><Link href={`/${locale}/faq`} className="btn btn-outline">{t.all}</Link></div>}
        </div>
      )}
    </section>
  );
}

const Req = () => <span className="text-danger" aria-hidden> *</span>;

export function ContactBlock({ s, locale, sent, error }: { s: SiteSettings; locale: Locale; sent?: boolean; error?: "1" | "rate" | null }) {
  const t = siteDict[locale].contact;
  const common = getDict(locale).common;
  const c = contact(s);
  const hours = workingHours(s);
  const rows = [
    c.phoneNumber && { icon: <Phone className="h-5 w-5" />, label: t.phone, value: c.phoneNumber, href: `tel:${c.phoneNumber}`, ltr: true },
    c.email && { icon: <Mail className="h-5 w-5" />, label: t.email, value: c.email, href: `mailto:${c.email}`, ltr: true },
    c.headOfficeAddress && { icon: <MapPin className="h-5 w-5" />, label: t.office, value: tr(c.headOfficeAddress, locale), href: c.headOfficeLocationUrl, ltr: false },
  ].filter(Boolean) as { icon: ReactNode; label: string; value: string; href?: string; ltr: boolean }[];
  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:gap-12">
      <section className="min-w-0 rounded-[24px] bg-white p-5 ring-1 ring-line sm:p-7 lg:col-span-7">
        <h2 className="t-h2">{t.formTitle}</h2>
        <div aria-live="polite">
          {sent && <p role="status" className="mt-4 rounded-xl bg-mint-soft p-3 text-[14px] font-bold text-green-deep">{t.sent}</p>}
          {error && <p role="alert" className="mt-4 rounded-xl bg-danger-soft p-3 text-[14px] font-bold text-danger-deep">{error === "rate" ? pagesDict[locale].contact.rateLimited : t.error}</p>}
        </div>
        <form action={submitContact} className="mt-5 space-y-4">
          <input type="hidden" name="locale" value={locale} />
          <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden />
          <label className="block"><span className="label">{t.name}<Req /></span><input name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder={t.namePh} className="input text-[16px]" dir="auto" /></label>
          <label className="block"><span className="label">{t.email}<Req /></span><input name="email" type="email" inputMode="email" required maxLength={254} autoComplete="email" placeholder={t.emailPh} className="input text-[16px]" dir="ltr" /></label>
          <label className="block"><span className="label">{t.phone} <span className="font-normal text-ink-2">({common.optional})</span></span><input name="phone" type="tel" inputMode="tel" maxLength={20} pattern={PHONE_PATTERN} autoComplete="tel" className="input text-[16px]" dir="ltr" /></label>
          <label className="block"><span className="label">{t.message}<Req /></span><textarea name="message" required minLength={2} maxLength={4000} rows={5} placeholder={t.messagePh} className="textarea text-[16px]" dir="auto" /></label>
          <SubmitButton className="btn btn-primary btn-lg w-full sm:w-auto">{t.send}</SubmitButton>
        </form>
      </section>
      <aside className="min-w-0 space-y-3 lg:col-span-5">
        <h2 className="t-h2">{t.info}</h2>
        {rows.map((x) => (
          <a key={x.label} href={x.href} target={x.href?.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className="flex min-w-0 items-center gap-3 rounded-[18px] bg-white p-4 ring-1 ring-line">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-mint-soft text-navy" aria-hidden>{x.icon}</span>
            <span className="min-w-0"><span className="block text-[14px] text-ink-2">{x.label}</span><span className="block break-all font-bold text-ink" dir={x.ltr ? "ltr" : undefined}>{x.value}</span></span>
          </a>
        ))}
        {hours.length > 0 && (
          <div className="rounded-[18px] bg-white p-4 ring-1 ring-line">
            <p className="mb-2 flex items-center gap-2 font-bold text-ink"><CalendarDays className="h-4 w-4 text-green-deep" aria-hidden />{t.hours}</p>
            {hours.map((h, i) => (
              <p key={i} className="flex justify-between gap-3 py-1 text-[14px]"><span className="text-ink-2">{tr(h.title, locale)}</span><span className={clsx("font-bold", h.valueHexColor === "#FF6B6B" ? "text-danger" : "text-green-deep")}>{tr(h.value, locale)}</span></p>
            ))}
          </div>
        )}
        <div className="flex items-center justify-between gap-3 pt-1 text-[14px] text-ink-2">{t.follow}<SocialRow c={c} className="text-navy" /></div>
      </aside>
    </div>
  );
}

export function CtaBand({ locale }: { locale: Locale }) {
  const t = siteDict[locale].cta;
  return (
    <section className="container-x py-14">
      {/* 28 Nov 2026: one filled speech bubble (the logo's silhouette) in place of the rounded block with a mint glow */}
      <BubbleBand>
        <h2 className="mx-auto max-w-2xl text-balance text-[28px] font-bold md:text-[40px]">{[t.a, t.b, t.c].filter(Boolean).join(" ")}</h2>
        <p className="mx-auto mt-3 max-w-xl text-[16px] leading-7 text-white/75 md:text-[20px] md:leading-8">{t.body}</p>
        <Link href={`/${locale}/application`} className="btn btn-light btn-lg mt-7">{t.button}</Link>
      </BubbleBand>
    </section>
  );
}

export function PageHero({ a, b, sub, children, back, narrow }: { a: string; b?: string; sub?: string; children?: ReactNode; back?: { href: string; label: string }; narrow?: boolean }) {
  return (
    <section className="bg-white pb-6 pt-6 md:pb-10 md:pt-12">
      <div className={clsx("container-x", narrow && "max-w-3xl")}>
        {back && <Link href={back.href} className="mb-4 inline-flex h-11 items-center gap-1 text-[14px] text-ink-2 hover:text-navy"><ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />{back.label}</Link>}
        <div className="max-w-3xl">
          <h1 className="text-balance text-[28px] font-bold leading-[1.25] text-navy-ink md:text-[40px]">{[a, b].filter(Boolean).join(" ")}</h1>
          {sub && <p className="mt-3 text-balance text-[16px] leading-8 text-ink-2 md:text-[20px]">{sub}</p>}
          {children && <div className="mt-6">{children}</div>}
        </div>
      </div>
    </section>
  );
}
