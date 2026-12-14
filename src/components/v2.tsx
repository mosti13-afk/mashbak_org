import { count } from "@/i18n/count";
import clsx from "clsx";
import { Award, Briefcase, Building2, Handshake, HeartHandshake, MapPin, Star, Users } from "lucide-react";
import Link from "next/link";
import { LogoImg } from "@/components/LogoImg";
import { logoLetterSize } from "@/lib/logo-letter";
import { Chevron } from "@/components/shell/page";
import { Avatar } from "@/components/ui";
import type { Locale } from "@/i18n";
import { tr } from "@/i18n/config";
import guidance from "@/i18n/messages/guidance.json";
import publicSite from "@/i18n/messages/public-site.json";
import { fmt, type MemberDict } from "@/i18n/member";
import { distinctOffers } from "@/lib/onboarding-answers";
import { answerIn } from "@/lib/member-labels";
import { langOf } from "@/lib/text-lang";
import { mediaVariant } from "@/server/storage/names";
import type { MemberCard as MemberCardT } from "@/lib/data/repo";
import { displayName, fmtRelative, fmtTileDay, fmtTime, intlLocale } from "@/lib/format";
import type { AskWithAuthor, Company, EventWithStats, JobWithPoster, MemberStats } from "@/lib/types";

/* Rows and small pieces shared by member-app screens. Rows over cards: scannable, calm, one tap target each. */
// Ported from H/06-source-code/src/components/v2.tsx (docs/plans/M2.md section 2, Phase A): imports fixed; EventRow
// formats dates through intlLocale (Western digits, Q29) instead of "ar-EG"; companyLogo inlined from the
// reference lib/companies-seed.ts (not ported yet).

/** Stored logo, else the site's icon as kept by Mashbak (api/media/logo: fetched from Google's icon service once, on
 *  the server, so a member's browser never calls Google for it), else null (the caller shows the first letter). */
function companyLogo(c: { logo_url?: string | null; website?: string | null; name: string }) {
  if (c.logo_url) return c.logo_url;
  if (c.website) {
    try {
      const host = new URL(c.website).hostname.toLowerCase();
      if (/^[a-z0-9.-]{3,100}$/.test(host)) return `/api/media/logo/${host}`;
    } catch { /* fall through */ }
  }
  return null;
}

type CompanyLike = Pick<Company, "name" | "name_ar" | "name_he"> & { logo_url?: string | null; website?: string | null };

/** The company's own name, the same in every language of the site (Mostafa, 12 Nov 2026): "Amdocs" stays "Amdocs",
 *  a company with an Arabic or Hebrew name keeps that. The Arabic and Hebrew spellings stay in the data as search
 *  aliases. The locale argument is kept so callers do not change. */
export function companyName(c: CompanyLike, locale?: Locale) {
  void locale;
  return c.name;
}

export function CompanyLogo({ c, size = 44, className }: { c: CompanyLike | null | undefined; size?: number; className?: string }) {
  const src = c ? companyLogo({ ...c, name: c.name }) : null;
  return (
    <span className={clsx("grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-white", className)} style={{ width: size, height: size }}>
      {src ? <LogoImg src={src} letter={(c?.name ?? "?").slice(0, 1).toUpperCase()} size={size} />
        : c ? <span className="font-bold text-navy" style={{ fontSize: logoLetterSize(size) }}>{c.name.slice(0, 1).toUpperCase()}</span> : <Briefcase className="h-5 w-5 text-mist" />}
    </span>
  );
}

/** "Co-Impact partner" (D65): words only, the member app carries no Co-Impact logo (D61). */
export function PartnerBadge({ label }: { label: string }) {
  return <span className="badge badge-navy shrink-0" data-testid="partner-badge">{label}</span>;
}

export function JobRow({ j, locale, M, reason }: { j: JobWithPoster; locale: Locale; M: MemberDict; reason?: string }) {
  const c = j.company_ref ?? { name: j.company, name_ar: null, name_he: null, logo_url: null };
  const where = j.location || j.city;
  const st = j.my_referral?.status;
  const n = j.insiders_count ?? 0;
  const coName = j.company_ref ? companyName(j.company_ref, locale) : j.company;
  // At most two badges, one meaning each colour (review 16 Nov 2026, UI-12): amber waiting, mint people at Mashbak or
  // accepted, navy Co-Impact partner, gray closed. "Managerial" is a word in the line above, not a badge.
  const badges = [
    !j.is_open ? <span key="closed" className="badge badge-gray">{M.jobs.closed}</span> : null,
    st === "pending" ? <span key="asked" className="badge badge-amber">{M.jobs.asked}</span> : null,
    st === "accepted" ? <span key="accepted" className="badge badge-mint">{M.jobs.accepted}</span> : null,
    n > 0 ? <span key="insiders" className="badge badge-mint"><Users className="h-4 w-4" aria-hidden />{fmt(M.jobs.insiders, { n })}</span> : null,
    j.company_ref?.is_partner ? <PartnerBadge key="partner" label={M.companies.partner} /> : null,
  ].filter(Boolean).slice(0, 2);
  return (
    <Link href={`/${locale}/app/jobs/${j.id}`} className="row items-start py-4">
      <CompanyLogo c={c} size={46} />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[16px] font-bold leading-6 text-ink" dir="auto" lang={langOf(j.title)}>{j.title}</span>
        <span className="row-sub block" dir="auto"><span lang={langOf(coName)}>{coName}</span>{where ? <> · <span lang={langOf(where)}>{where}</span></> : ""}{j.is_managerial ? ` · ${M.jobs.managerialTag}` : ""}</span>
        {reason && <span className="mt-1 flex items-center gap-1 text-[14px] font-bold text-green-deep" data-testid="why"><span className="min-w-0" dir="auto">{reason}</span></span>}
        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {badges}
          <span className="text-[12px] text-ink-2">{fmtRelative(j.created_at, locale)}</span>
        </span>
      </span>
      <Chevron />
    </Link>
  );
}

/**
 * A member in a list. Read top to bottom in a few seconds (Mostafa, 15 Nov 2026: "I can't read in a few seconds who
 * this person is, what he does and what field"): the name; the role, in dark text and never cut to one line; then
 * where and in which field, each with its icon: company, field of work, city. Last, in green, what tells this member
 * apart: the reason of a recommendation, or the offers beyond the two nearly everyone ticks, or how many they helped.
 * `field`: the label of the member's field of work in the page's language (the page reads the list of fields).
 */
export function PersonRow({ m, locale, M, stats, right, reason, field, city, href, you }: { m: MemberCardT; locale: Locale; M: MemberDict; stats?: MemberStats; right?: React.ReactNode; reason?: string; field?: string; city?: string; href?: string; you?: string }) {
  const name = displayName(m, locale);
  const helped = helpedCount(stats);
  const st = m.connection?.status;
  // In the page's language (UX-03): offers through the onboarding lists, the city through the admin list (`city`)
  const offers = distinctOffers(m.help_offers).map((o) => answerIn("help", o, locale));
  const sector = (field ?? "").trim();
  const place = (city ?? m.city ?? "").trim();
  return (
    <Link href={href ?? `/${locale}/app/members/${m.id}`} className="row items-start py-4" data-testid="person-row">
      <Avatar src={m.avatar_url} name={name} size={52} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="row-title">{name}</span>
          {st === "accepted" && <span className="badge badge-navy shrink-0 py-0">{M.members.connected}</span>}
          {you && <span className="badge badge-mint shrink-0 py-0" data-testid="person-you">{you}</span>}
        </span>
        {m.headline && <span className="line-clamp-2 text-[14px] font-bold leading-6 text-ink-2" dir="auto" lang={langOf(m.headline)} data-testid="person-role">{m.headline}</span>}
        {(m.company || sector || place) && (
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[14px] leading-6 text-ink-2" data-testid="person-facts">
            {m.company && <span className="inline-flex min-w-0 max-w-full items-center gap-1"><Building2 className="h-4 w-4 shrink-0 text-mist" aria-hidden /><bdi className="truncate" lang={langOf(m.company)}>{m.company}</bdi></span>}
            {sector && <span className="inline-flex min-w-0 max-w-full items-center gap-1"><Briefcase className="h-4 w-4 shrink-0 text-mist" aria-hidden /><bdi className="truncate">{sector}</bdi></span>}
            {place && <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4 shrink-0 text-mist" aria-hidden /><bdi lang={langOf(place)}>{place}</bdi></span>}
          </span>
        )}
        {reason ? <span className="mt-1 flex items-start gap-1 text-[14px] font-bold leading-5 text-green-deep" data-testid="why"><span className="line-clamp-2 min-w-0" dir="auto">{reason}</span></span>
          : (offers.length > 0 || helped > 0) && (
          <span className="mt-1 line-clamp-2 text-[14px] leading-6 text-green-deep" data-testid="person-more">
            {offers.length > 0 ? <bdi>{fmt(guidance[locale].find.helpsWith, { x: offers.slice(0, 2).join(locale === "ar" ? "، " : ", ") })}</bdi> : count(locale, "helped", helped)}
          </span>
        )}
      </span>
      {right ?? <Chevron />}
    </Link>
  );
}

/** author null = deleted member: the "No name" label (member-engagement.json asks.noName) and an initial avatar (docs/plans/M4.md decision 1). */
export function AskRow({ a, locale, M, noName, reason }: { a: AskWithAuthor; locale: Locale; M: MemberDict; noName: string; reason?: string }) {
  const name = a.author ? displayName(a.author, locale) : noName;
  return (
    <Link href={`/${locale}/app/asks/${a.id}`} className="row items-start py-4">
      <Avatar src={a.author?.avatar_url ?? null} name={name} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {/* No kind badge (UI-12): since D69 every post is a help request */}
          {a.status === "closed" && <span className="badge badge-gray">{M.asks.closed}</span>}
          <span className="min-w-0 text-[12px] text-ink-2"><span dir="auto">{a.author ? name.split(" ")[0] : name}</span> · {fmtRelative(a.created_at, locale)}</span>
        </span>
        <span className="mt-1 line-clamp-2 text-[16px] font-bold leading-6 text-ink" dir="auto">{a.title}</span>
        {reason && <span className="mt-0.5 flex items-start gap-1 text-[14px] font-bold leading-5 text-green-deep" data-testid="why"><span className="line-clamp-2 min-w-0" dir="auto">{reason}</span></span>}
        {/* No "No replies yet" (UX review 13 Nov 2026, item 2): a count only from the first reply */}
        {(a.replies > 0 || a.my_reply) && <span className="t-small block">{[a.replies > 0 ? count(locale, "reply", a.replies) : "", a.my_reply ? M.asks.youReplied : ""].filter(Boolean).join(" · ")}</span>}
      </span>
      <Chevron />
    </Link>
  );
}

export function EventRow({ e, locale, href, labels, reason }: { e: EventWithStats; locale: Locale; href: string; labels: { registered: string; online: string; waitlist: string }; reason?: string }) {
  const d = new Date(e.starts_at);
  const day = new Intl.DateTimeFormat(intlLocale(locale), { day: "numeric", timeZone: "Asia/Jerusalem" }).format(d);
  const mon = new Intl.DateTimeFormat(intlLocale(locale), { month: "short", timeZone: "Asia/Jerusalem" }).format(d);
  // The weekday and the 24-hour time lead and never truncate; the place follows and may wrap (13 Nov 2026: "الخميس 0"
  // lost the hour, and rows showed 08:00 م next to 20:00 on the lead card)
  const time = `${fmtTileDay(e.starts_at, locale)} · ${fmtTime(e.starts_at, locale)}`;
  const st = e.my_registration?.status;
  return (
    <Link href={href} className="row py-4">
      {/* D116 (UI-14): the date always on its own navy tile (on the photo its contrast changed with every photo); the
          photo, when there is one, sits beside the text at the far end */}
      <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-navy text-white">
        <span className="text-center leading-none"><span className="block text-[20px] font-bold">{day}</span><span className="block text-[12px] text-white/90">{mon}</span></span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[16px] font-bold leading-6 text-ink">{tr(e.title, locale)}</span>
        <span className="block text-[14px] leading-6 text-ink-2"><bdi>{time}</bdi></span>
        <span className="flex items-start gap-1 text-[14px] leading-6 text-ink-2"><MapPin className="mt-1 h-4 w-4 shrink-0" aria-hidden /><span className="line-clamp-2 min-w-0" dir="auto">{e.is_online ? labels.online : tr(e.location, locale)}</span></span>
        {reason && <span className="mt-1 flex items-center gap-1 text-[14px] font-bold text-green-deep" data-testid="why"><span className="line-clamp-2 min-w-0" dir="auto">{reason}</span></span>}
        {st && <span className={`badge mt-1 ${st === "waitlist" ? "badge-amber" : "badge-mint"}`}>{st === "waitlist" ? labels.waitlist : labels.registered}</span>}
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {e.cover_url && <img src={mediaVariant(e.cover_url, 160) ?? e.cover_url} alt="" loading="lazy" width={64} height={64} className="hidden h-16 w-16 shrink-0 rounded-xl object-cover min-[360px]:block" />}
      <Chevron />
    </Link>
  );
}

export type BadgeKey = "referrer" | "connector" | "helper" | "hire" | "mentor";
export function badgesFor(s: MemberStats | undefined, mentor?: boolean): BadgeKey[] {
  const out: BadgeKey[] = [];
  if (s?.hires) out.push("hire");
  if ((s?.referrals ?? 0) >= 1) out.push("referrer");
  if ((s?.chats ?? 0) >= 3) out.push("connector");
  if ((s?.answers ?? 0) >= 2) out.push("helper");
  if (mentor) out.push("mentor");
  return out;
}
const BADGE_ICON = { referrer: Handshake, connector: Users, helper: HeartHandshake, hire: Star, mentor: Award } as const;
export function Badges({ keys, M, size = "sm" }: { keys: BadgeKey[]; M: MemberDict; size?: "sm" | "md" }) {
  if (!keys.length) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {keys.map((k) => {
        const I = BADGE_ICON[k];
        return (
          <span key={k} className={clsx("inline-flex items-center gap-1 rounded-full", k === "hire" ? "bg-sand text-sand-ink" : "bg-mint-soft text-green-deep",
            size === "md" ? "px-3 py-1 text-[14px]" : "px-2 py-0.5 text-[12px]")}>
            <I className={size === "md" ? "h-3.5 w-3.5" : "h-3 w-3"} />{M.badges[k]}
          </span>
        );
      })}
    </span>
  );
}
export const helpedCount = (s?: MemberStats) => (s ? s.referrals + s.chats + s.answers : 0);

export function LocationLine({ text }: { text?: string | null }) {
  if (!text) return null;
  return <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /><span dir="auto">{text}</span></span>;
}

/**
 * "Coming soon" (D101, Mostafa 28 Nov 2026: "a placeholder where people cannot register yet, for the annual conference,
 * with not much details, so people can see there is an event coming"). A card, not an event: it has no page and no
 * registration. Shown while the site setting COMING_EVENT is true; the copy is `public-site` events.coming.
 */
export function ComingEvent({ locale, className, apply }: { locale: Locale; className?: string; apply?: boolean }) {
  const C = publicSite[locale].events.coming;
  return (
    <div className={clsx("flex gap-4 rounded-[20px] border border-line bg-white p-4 sm:p-5", apply ? "items-start" : "items-center", className)} data-testid="coming-event">
      <span className="grid h-16 w-16 shrink-0 place-items-center rounded-[20px] bg-navy text-center leading-none text-white" aria-hidden>
        <span><span className="block text-[14px] font-bold">{C.month}</span><span className="mt-1 block text-[14px] text-white/90" dir="ltr">{C.year}</span></span>
      </span>
      <div className="min-w-0 flex-1">
        <span className="badge badge-mint">{C.badge}</span>
        <p className="mt-1 text-balance text-[20px] font-bold leading-7 text-navy-ink">{C.title}</p>
        <p className="sr-only">{C.month} <span dir="ltr">{C.year}</span></p>
        <p className="mt-0.5 text-[14px] leading-6 text-ink-2">{C.note}</p>
        {/* PLAN D122: on the public site, the way in for someone who is not a member yet. The application remembers the
            card (came_for), and once approved, Home leads to the events page. Members who follow it land on Home. */}
        {apply && (
          <div className="mt-3 flex flex-col items-start gap-2" data-testid="coming-event-apply">
            <p className="text-[14px] leading-6 text-ink-2">{C.applyHint}</p>
            <Link href={`/${locale}/application?for=conference`} className="btn btn-primary max-sm:w-full">{C.apply}</Link>
          </div>
        )}
      </div>
    </div>
  );
}
