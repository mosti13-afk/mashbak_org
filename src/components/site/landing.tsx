import { Picture } from "@/components/site/Picture";
import clsx from "clsx";
import { AppWindow, Bell, Building2, Check, Mail, MessageCircle, MessageSquareText, Send, ShieldCheck, Smartphone, Users } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { MashbakniButton } from "@/components/app/MashbakniButton";
import type { Locale } from "@/i18n";
import type { LandingDict } from "@/i18n/landing";
import type { HeroFacts } from "@/lib/settings";
import home from "@/i18n/messages/home.json";
import site from "@/i18n/messages/public-site.json";
import { getDict } from "@/i18n";
import type { EventWithStats } from "@/lib/types";
import { COIMPACT_URL, CoImpactLogo } from "@/components/ui";
import { ComingEvent, EventRow } from "@/components/v2";
import { BubbleBand, ClipFrame } from "./brand";
import { HeroDemo } from "./HeroDemo";
import { RotatingFaces, VideoCard } from "./interactive";

/* Landing building blocks, ported from H/06-source-code/src/components/site/landing.tsx. Mock content uses illustrative names only.
   Each top-level section carries data-landing-section (CL-2: exactly 8). Hero facts come from HERO_FACTS (decision 13, Q23). */

export function Hero({ locale, L, faces, facts }: { locale: Locale; L: LandingDict; faces: string[]; facts: HeroFacts }) {
  const H = L.hero;
  const stats = [
    { n: facts.members, l: H.stats.members },
    { n: facts.companies, l: H.stats.companies },
  ];
  // The second half of the title carries the brand colour and a mint underline (no copy change: same words, same order)
  const words = H.title.trim().split(/\s+/);
  const cut = Math.ceil(words.length / 2);
  const head = words.slice(0, cut).join(" ");
  const tail = words.slice(cut).join(" ");
  return (
    <section data-landing-section="hero" className="relative overflow-x-clip bg-gradient-to-b from-sky to-white">
      {/* 28 Nov 2026: the blurred colour clouds left (they could be any site's). The ground is the quiet grey fading to
          white, and the brand is the logo's own outline drawn around the photo (ClipFrame). */}
      {/* Phones (review 11 Nov 2026): headline, text, apply, then the photo inside the first screen; the faces and numbers
          follow it, and sign-in stays in the menu. From lg the photo sits beside the text as before. */}
      <div className="container-x relative grid items-center gap-x-16 gap-y-8 pb-14 pt-8 sm:pt-12 lg:grid-cols-[1fr_minmax(0,560px)] lg:pb-24 lg:pt-16">
        <div className="text-start lg:col-start-1 lg:row-start-1 lg:self-end">
          <h1 className="text-balance text-[40px] font-bold leading-[1.18] text-navy-ink sm:text-[56px] xl:text-[56px]">{head} <span className="box-decoration-clone bg-[linear-gradient(transparent_64%,rgb(120_191_152/0.45)_64%,rgb(120_191_152/0.45)_92%,transparent_92%)] px-1 text-navy">{tail}</span></h1>
          <p className="mt-5 max-w-xl text-[16px] leading-8 text-ink-2 sm:mt-6 sm:text-[20px] sm:leading-9">{H.sub}</p>
          <div className="mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row sm:items-center">
            <Link href={`/${locale}/application`} className="btn btn-primary btn-lg">{H.apply}</Link>
            <Link href={`/${locale}/login`} className="btn btn-outline btn-lg max-sm:hidden" data-testid="hero-login">{H.login}</Link>
          </div>
        </div>
        {/* The community leads (product decision 11 Nov 2026): a real gathering photo; the app demo moved to Platform */}
        <figure className="relative mx-[3%] mb-[7%] mt-[2%] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mx-[4%]">
          <ClipFrame className="text-navy" />
          {/* On a phone the photo is about 360 px wide; "62vw" keeps a dense screen on the 800 px file (80 KB, not 124) */}
          <Picture src="/media/home/community.jpg" sizes="(min-width: 1024px) 520px, (max-width: 640px) 62vw, 100vw" alt={home[locale].heroAlt} width={1040} height={693} fetchPriority="high" className="relative aspect-[4/3] w-full rounded-[32px] object-cover shadow-[0_24px_60px_rgb(6_42_64/0.18)] ring-4 ring-white" />
        </figure>
        {/* Faces (three, rotating) beside the two headline numbers; the founding year lives on the About page */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4 lg:col-start-1 lg:row-start-2 lg:self-start">
          {faces.length > 0 && <RotatingFaces faces={faces} />}
          <dl className="flex gap-2 sm:gap-3">
            {stats.map((s) => (
              <div key={s.l} className="rounded-[18px] bg-white px-4 py-2.5 leading-tight ring-1 ring-line">
                <dt className="sr-only">{s.l}</dt>
                <dd className="text-[20px] font-bold text-navy"><bdi dir="ltr">{s.n}</bdi></dd>
                <dd className="mt-0.5 text-[12px] leading-5 text-ink-2 sm:text-[14px]" aria-hidden>{s.l}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function UseCard({ icon, title, desc, children, className, tone = "bg-mint-soft text-navy" }: { icon: ReactNode; title: string; desc: string; children?: ReactNode; className?: string; tone?: string }) {
  return (
    <article className={clsx("flex flex-col rounded-[28px] bg-white p-6 ring-1 ring-line sm:p-7", className)}>
      <span className={clsx("grid h-12 w-12 place-items-center rounded-[14px]", tone)}>{icon}</span>
      <h3 className="mt-5 text-[20px] font-bold text-navy-ink">{title}</h3>
      <p className="mt-2 text-[16px] leading-7 text-ink-2">{desc}</p>
      {children && <div className="mt-6 flex flex-1 items-end">{children}</div>}
    </article>
  );
}

export function UseCases({ L }: { L: LandingDict }) {
  const U = L.uses;
  return (
    <section data-landing-section="uses" className="bg-sky py-16 md:py-24">
      <div className="container-x">
        <div className="max-w-2xl">
          <h2 className="text-balance text-[28px] font-bold leading-[1.3] text-navy-ink md:text-[40px]">{U.title}</h2>
          <p className="mt-3 text-[16px] leading-8 text-ink-2 md:text-[20px]">{U.sub}</p>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          <UseCard icon={<Building2 className="h-6 w-6" />} title={U.companies.t} desc={U.companies.d}>
            <div className="flex w-full items-center gap-3 rounded-[18px] bg-sky p-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-white font-bold text-navy ring-1 ring-line">{U.companies.co.slice(0, 1)}</span>
              <span className="min-w-0 flex-1"><span className="block font-bold text-ink">{U.companies.co}</span><span className="block text-[14px] text-ink-2">{U.companies.members}</span></span>
              <span className="shrink-0 rounded-full bg-white px-3 py-1 text-[12px] font-bold text-navy ring-1 ring-line">{U.companies.jobs}</span>
            </div>
          </UseCard>
          <UseCard icon={<Send className="h-6 w-6 rtl:-scale-x-100" />} title={U.referral.t} desc={U.referral.d} tone="bg-navy text-white">
            <ol className="flex w-full items-start gap-1.5" aria-label={U.referral.t}>
              {U.referral.steps.map((s, i) => (
                <li key={s} className="flex min-w-0 flex-1 flex-col gap-2">
                  <span className={clsx("h-1.5 rounded-full", i < 3 ? "bg-mint" : "bg-haze")} />
                  <span className={clsx("flex items-center gap-1 truncate text-[12px]", i < 3 ? "font-bold text-green-deep" : "text-ink-2")}>{i < 3 && <Check className="h-3 w-3 shrink-0" />}{s}</span>
                </li>
              ))}
            </ol>
          </UseCard>
          <UseCard icon={<Users className="h-6 w-6" />} title={U.asks.t} desc={U.asks.d} tone="bg-steel/20 text-navy">
            <div className="w-full rounded-[18px] bg-sky p-3.5">
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[12px] font-bold text-navy ring-1 ring-line">{U.asks.tag}</span>
              <p className="mt-2 font-bold text-ink">{U.asks.text}</p>
              <p className="mt-1 flex items-center gap-1.5 text-[14px] text-ink-2"><MessageSquareText className="h-3.5 w-3.5" />{U.asks.replies}</p>
            </div>
          </UseCard>
          <UseCard icon={<Bell className="h-6 w-6" />} title={U.notify.t} desc={U.notify.d} tone="bg-teal text-white">
            <ul className="flex flex-wrap gap-2">
              {U.notify.channels.map((c, i) => {
                const I = [AppWindow, Mail, MessageCircle, Smartphone][i];
                return <li key={c} className="inline-flex h-10 items-center gap-2 rounded-full bg-sky px-3.5 text-[14px] font-bold text-navy-ink"><I className="h-4 w-4 text-green-deep" />{c}</li>;
              })}
            </ul>
          </UseCard>
        </div>
      </div>
    </section>
  );
}

export function MashbakniBand({ L }: { L: LandingDict }) {
  const M = L.mbk;
  return (
    <section data-landing-section="mashbakni" className="bg-navy-deep py-16 text-white md:py-24">
      <div className="container-x grid items-center gap-12 lg:grid-cols-[minmax(0,440px)_1fr] lg:gap-16">
        {/* character + sample exchange */}
        <div className="relative mx-auto w-full max-w-[440px]">
          <div className="flex justify-center"><MashbakniButton size={128} label={L.demo.mbk} /></div>
          <div className="mt-10 space-y-4">
            <div className="flex justify-end"><p className="bubble bubble-me max-w-[88%] bg-navy text-[14px] leading-7 text-white">{M.q}</p></div>
            <div className="flex"><p className="bubble max-w-[92%] bg-white text-[14px] leading-7 text-ink">{M.a}</p></div>
          </div>
        </div>
        <div>
          <h2 className="text-balance text-[28px] font-bold leading-[1.3] md:text-[40px]">{M.title}</h2>
          <p className="mt-3 max-w-2xl text-[16px] leading-8 text-white/75 md:text-[20px]">{M.sub}</p>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {M.can.map((c) => (
              <li key={c} className="flex gap-3 rounded-[18px] bg-white/[0.06] p-4 text-[16px] leading-7 text-white/90">
                <Check className="mt-1 h-5 w-5 shrink-0 text-mint" />{c}
              </li>
            ))}
          </ul>
          <div className="mt-8 border-t border-white/10 pt-6">
            <p className="flex items-center gap-2 font-bold text-mint"><ShieldCheck className="h-5 w-5" />{M.limitsTitle}</p>
            <ul className="mt-3 space-y-2">{M.limits.map((x) => <li key={x} className="text-[16px] leading-7 text-white/75">{x}</li>)}</ul>
          </div>
        </div>
      </div>
    </section>
  );
}

export function HowToJoin({ L, locale }: { L: LandingDict; locale: Locale }) {
  return (
    <section id="how" data-landing-section="how" className="bg-sky py-16 md:py-24">
      <div className="container-x">
        <h2 className="text-balance text-[28px] font-bold leading-[1.3] text-navy-ink md:text-[40px]">{L.how.title}</h2>
        <ol className="mt-10 grid gap-8 md:grid-cols-3 md:gap-6">
          {L.how.steps.map((s, i) => (
            <li key={i} className="relative flex gap-4 md:flex-col">
              {i < L.how.steps.length - 1 && <span className="absolute start-5 top-12 h-[calc(100%-8px)] w-px bg-line md:start-14 md:top-5 md:h-px md:w-[calc(100%-40px)]" aria-hidden />}
              <span className={clsx("relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-[16px] font-bold", ["bg-mint text-navy-deep", "bg-teal text-white", "bg-navy text-white"][i % 3])}>{i + 1}</span>
              <span className="min-w-0">
                <span className="block text-[20px] font-bold text-navy-ink">{s.t}</span>
                <span className="mt-1 block text-[16px] leading-7 text-ink-2">{s.d}</span>
              </span>
            </li>
          ))}
        </ol>
        <Link href={`/${locale}/application`} className="btn btn-primary btn-lg mt-10">{L.hero.apply}</Link>
      </div>
    </section>
  );
}

export function FinalCta({ L, locale }: { L: LandingDict; locale: Locale }) {
  return (
    <section data-landing-section="cta" className="container-x py-16 md:py-24">
      {/* 28 Nov 2026: the same filled speech bubble as the inner pages, in place of the mint block */}
      <BubbleBand>
        <h2 className="mx-auto max-w-2xl text-balance text-[28px] font-bold leading-[1.3] md:text-[40px]">{L.cta.title}</h2>
        <p className="mx-auto mt-3 max-w-xl text-[16px] leading-7 text-white/75 md:text-[20px]">{L.cta.sub}</p>
        <Link href={`/${locale}/application`} className="btn btn-light btn-lg mt-8">{L.cta.apply}</Link>
      </BubbleBand>
    </section>
  );
}

/* ---- Community-first home (product decision by Mostafa, 11 Nov 2026) ----
   Order after the product review of 11 Nov: hero, events, community, reviews, platform, programs, how (with the FAQ), cta.
   Still exactly 8 sections. Proof that the community is alive (dated events, the video) comes before the long reads. */

/** Upcoming events with their photos and the way to register (public event pages). With no upcoming event the page
    passes the latest past ones (`past`), so the section never stands empty; it renders nothing only when there are none at all. */
export function HomeEvents({ events, locale, past, coming }: { events: EventWithStats[]; locale: Locale; past?: boolean; coming?: boolean }) {
  const t = getDict(locale);
  if (!events.length && !coming) return null;
  const labels = { registered: t.events.registered, online: t.events.online, waitlist: t.events.waitlisted };
  return (
    <section data-landing-section="events" className="bg-white py-16 md:py-24">
      <div className="container-x">
        {/* D101: on the page's edge like every other section, with the link at the end of the heading row */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-balance text-[28px] font-bold leading-[1.3] text-navy-ink md:text-[40px]">{t.events.title}</h2>
            <p className="mt-3 max-w-xl text-[16px] leading-8 text-ink-2 md:text-[20px]">{t.events.sub}</p>
          </div>
          <Link href={`/${locale}/events`} className="btn btn-outline max-sm:hidden">{site[locale].events.all}</Link>
        </div>
        {past && <p className="mt-6 text-[14px] font-bold text-green-deep" data-testid="home-events-past">{t.events.past}</p>}
        {events.length > 0 && (
          <div className={clsx("list max-w-3xl", past ? "mt-3" : "mt-8")} data-testid="home-events">
            {events.slice(0, coming ? 2 : 3).map((e) => <EventRow key={e.id} e={e} locale={locale} href={`/${locale}/events/${e.id}`} labels={labels} />)}
          </div>
        )}
        {coming && <ComingEvent locale={locale} className={clsx("max-w-3xl", events.length ? "mt-3" : "mt-8")} />}
        <div className="mt-6 sm:hidden"><Link href={`/${locale}/events`} className="btn btn-outline btn-lg">{site[locale].events.all}</Link></div>
      </div>
    </section>
  );
}

/** Who the community is: the community video (or, with `photo`, the gathering photo), one line about it and who runs
    it. On the About page since the site review of 13 Nov 2026 (the home page went from 10 sections to 7). The numbers stay in the hero only
    (review 11 Nov 2026: they were shown twice, and the founding year twice in this section). */
export function Community({ locale, facts, photo }: { locale: Locale; facts: HeroFacts; photo?: boolean }) {
  const C = home[locale].community;
  return (
    <section data-landing-section="community" className="bg-sky py-14 md:py-24">
      <div className="container-x grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
        {/* The community video (moved here from the About page, 11 Nov 2026); it loads only when played. Cover: a gathering photo */}
        {photo
          ? <Picture src="/media/home/meetup.jpg" sizes="(min-width: 1024px) 560px, 100vw" alt={C.alt1} width={900} height={600} loading="lazy" className="aspect-video w-full rounded-[20px] object-cover shadow-[0_20px_25px_-5px_rgba(0,0,0,0.12)]" />
          : <VideoCard src="/videos/mashbek-intro.mp4" poster="/media/home/video-poster-960.webp" label={site[locale].about.video} />}
        <div>
          <h2 className="text-balance text-[28px] font-bold leading-[1.3] text-navy-ink md:text-[40px]">{C.title}</h2>
          <p className="mt-3 text-[16px] leading-8 text-ink-2 md:text-[20px]">{C.body}</p>
          <p className="mt-4 text-[16px] font-bold leading-7 text-navy">{C.coimpact.replace("{year}", facts.since)}</p>
          {/* About page only: the Co-Impact logo on a white tile (the logo sits on white or navy, never on a tint) */}
          {photo && (
            <a href={COIMPACT_URL} target="_blank" rel="noreferrer" data-testid="about-coimpact" className="mt-4 inline-flex rounded-[14px] bg-white px-4 py-3 ring-1 ring-line">
              <CoImpactLogo height={30} />
            </a>
          )}
          {/* photo = the block is on the About page itself: no link to the page the reader is on */}
          {!photo && <Link href={`/${locale}/about`} className="btn btn-outline mt-5">{C.about}</Link>}
        </div>
      </div>
    </section>
  );
}

/** Mashbak in a minute (12 Nov 2026: first-time visitors said the page did not tell them what Mashbak is). Right under
 *  the hero, three plain answers: who it is for, what members do, who is behind it (the cost card left on 13 Nov 2026,
 *  Mostafa). The facts are the ones the FAQ already states. */
export function WhatIs({ L }: { L: LandingDict }) {
  const W = L.what;
  const items = [W.who, W.do, W.by];
  // 28 Nov 2026: three equal cards with an icon each read as a template. Now the three questions are the headings of
  // one ruled row (a column each from md), and the answer about who is behind Mashbak carries the Co-Impact logo.
  return (
    <section data-landing-section="what" className="bg-white py-10 md:py-16">
      <div className="container-x">
        <h2 className="text-balance text-[28px] font-bold leading-[1.3] text-navy-ink md:text-[28px]">{W.title}</h2>
        <ul className="mt-5 border-y border-line sm:mt-6 md:grid md:grid-cols-3 [&>*]:min-w-0" data-testid="what-is">
          {items.map(({ t, d }, i) => (
            <li key={t} className={clsx("py-5 md:px-7 md:py-7", i > 0 && "border-t border-line md:border-s md:border-t-0", i === 0 && "md:ps-0", i === items.length - 1 && "md:pe-0")}>
              <h3 className="text-[20px] font-bold leading-7 text-navy">{t}</h3>
              <p className="mt-1.5 text-[16px] leading-7 text-ink-2">{d}</p>
              {i === items.length - 1 && (
                <a href={COIMPACT_URL} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center" data-testid="what-coimpact"><CoImpactLogo height={24} /></a>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** The platform in one short section (review 11 Nov 2026): heading first, four one-line things members do there, one picture. */
export function Platform({ L, locale }: { L: LandingDict; locale: Locale }) {
  const U = L.uses;
  const P = home[locale].platform;
  const items = [
    { icon: <Building2 className="h-5 w-5" />, t: U.companies.t, tone: "bg-mint-soft text-navy" },
    { icon: <Send className="h-5 w-5 rtl:-scale-x-100" />, t: U.referral.t, tone: "bg-navy text-white" },
    { icon: <Users className="h-5 w-5" />, t: U.asks.t, tone: "bg-steel/20 text-navy" },
  ];
  return (
    <section data-landing-section="platform" className="bg-white py-14 md:py-24">
      <div className="container-x grid items-center gap-8 lg:grid-cols-[1fr_minmax(0,460px)] lg:gap-16">
        <div>
          <h2 className="text-balance text-[28px] font-bold leading-[1.3] text-navy-ink md:text-[40px]">{P.title}</h2>
          <p className="mt-3 text-[16px] leading-8 text-ink-2 md:text-[20px]">{P.sub}</p>
          <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
            {items.map((x) => (
              <li key={x.t} className="flex items-center gap-3 rounded-[16px] bg-sky px-3.5 py-3">
                <span className={clsx("grid h-10 w-10 shrink-0 place-items-center rounded-[12px]", x.tone)} aria-hidden>{x.icon}</span>
                <span className="text-[16px] font-bold text-navy-ink">{x.t}</span>
              </li>
            ))}
            <li className="flex items-center gap-3 rounded-[16px] bg-navy-deep px-3.5 py-3 text-white">
              <MashbakniButton size={40} label={L.demo.mbk} className="shrink-0" />
              <span className="text-[16px] font-bold">{L.mbk.title}</span>
            </li>
          </ul>
        </div>
        <HeroDemo D={L.demo} />
      </div>
    </section>
  );
}
