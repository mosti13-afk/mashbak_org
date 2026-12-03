import { waOpening } from "@/lib/wa-opening";
import { ChatMessageField } from "@/components/app/ChatMessageField";
import engagement from "@/i18n/messages/member-engagement.json";
import extra from "@/i18n/messages/member-extra.json";
import guidance from "@/i18n/messages/guidance.json";
import { count } from "@/i18n/count";
import { Briefcase, Building2, Clock, Coffee, Eye, Inbox, MapPin, MessageCircle, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { BackLink, DoneCard } from "@/components/shell/page";
import { Avatar, Notice } from "@/components/ui";
import { Dialog, SubmitButton } from "@/components/ui/client";
import { KeptForm } from "@/components/ui/KeptForm";
import { AskRow, Badges, CompanyLogo, JobRow, badgesFor, companyName } from "@/components/v2";
import { fmt, memberDict, opportunitiesDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { displayName, fmtDate, waLink } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { num } from "@/lib/settings";
import { requireMember } from "@/lib/session";
import type { Connection } from "@/lib/types";
import { MashbakniMark } from "@/components/app/MashbakniButton";
import { requestConnection, respondConnection } from "@/server/actions/community";
import { localeOf } from "@/lib/member-titles";
import { answerIn, listLabel, placeLabels } from "@/lib/member-labels";
import { langOf } from "@/lib/text-lang";
import { requestReadiness } from "@/lib/profile-completion";
import { sharedField } from "@/lib/fields";
import { COMPLETION_SECTION } from "@/lib/profile-sections";

// Member profile (A6, M5 entry point), ported from H/06-source-code/src/app/[locale]/app/members/[id]/page.tsx.
// Data from member_profiles (decision 1); the phone comes only from connection_phone() after an accepted chat request
// (Q26). Chat request states (decision 3): can request, pending (the designed pill in the primary action's place, with
// the sent date under it), accepted (WhatsApp only with a shared phone), declined with cooldown, not open to chats, plus
// the ?error= codes of requestConnection.
// 12 Nov 2026 (Mostafa: "profiles feel dull"): the page now also shows what the member view already holds and what the
// community already shows elsewhere: sector, member since, what can be asked of them, what the two members have in
// common, open jobs at their company, their open asks and offers, and a line when there is no introduction yet.
// Nothing new leaves the database: member_profiles columns, the jobs list and the asks list a member already sees.
// PLAN D93 (Mostafa, 22 Nov 2026: "plain, simple, but not too simple"): the introduction comes right under the name,
// then the areas of expertise and how the member helps. Gone from the page: "member since", the member's goals and
// interests (they are private now, used only for suggestions), the "open to" labels and the interests two members
// share. LinkedIn is a button with its icon, and the help given is shown as numbers with their names.

/** The LinkedIn mark (lucide has no brand icons), drawn in the current colour */
const LinkedInIcon = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-[#0A66C2]" fill="currentColor" aria-hidden>
    <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.86 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
  </svg>
);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One read of the member per request, shared by the title and the page */
const loadMember = cache((id: string, viewerId: string) => (UUID.test(id) ? repo.getMember(id, viewerId) : Promise.resolve(null)));

/** The page title is the member's name (A11Y-02) */
export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const locale = await localeOf(params);
  const v = await requireMember(locale);
  const m = await loadMember((await params).id, v.id);
  return m ? { title: displayName(m, locale) } : notFound();
}

/** When I may ask again after my declined request (epoch ms), or 0 when I may ask now. */
function cooldownUntil(c: Connection | null, viewerId: string, days: number): number {
  if (c?.status !== "declined" || c.requester_id !== viewerId || !c.responded_at) return 0;
  const at = Date.parse(c.responded_at) + days * 864e5;
  return at > Date.now() ? at : 0;
}

export default async function MemberPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const M = memberDict[locale];
  const O = opportunitiesDict[locale];
  const S = shellDict[locale];
  const v = await requireMember(locale);
  const { id } = await params;
  const q = await searchParams;
  // The member's own page opens only as a preview: "how people view my profile" (Mostafa, 15 Nov 2026). It shows what
  // every member sees (member_profiles), without the request buttons and without "what you have in common".
  const self = id === v.id;
  if (self && sp(q.preview) !== "1") redirect(`/${locale}/app/profile`);
  if (!UUID.test(id)) notFound();
  const m = await loadMember(id, v.id);
  if (!m) notFound();
  const name = displayName(m, locale);
  const [stats, company, settings, companyJobs, posts, dropdowns] = await Promise.all([
    repo.memberStats([m.id]), m.company_id ? repo.getCompany(m.company_id) : Promise.resolve(null), repo.getSettings(),
    m.company_id ? repo.listJobs({ viewerId: v.id, companyId: m.company_id, limit: 4 }).catch(() => []) : Promise.resolve([]),
    repo.listAsks({ viewerId: v.id, authorId: m.id, kind: "ask" }).catch(() => []),
    repo.listDropdowns().catch(() => []),
  ]);
  // Field, city and offers in the page's language (UX-03); stored values stay as they are
  const place = placeLabels(dropdowns, m, locale);
  const P = guidance[locale].profile;
  const E = engagement[locale].asks;
  const st = stats[m.id];
  const c = m.connection;
  const b = `/${locale}/app`;
  const error = sp(q.error);
  const X = extra[locale].profile;
  // From "Your experience can help here" on Home (UX-05): the same chat request, worded as an offer. The first
  // sentence no longer names the member's goal: goals are private since D93
  const offer = sp(q.offer) === "1" && !self;

  // Declined requests I sent: I may ask again after the cooldown (measured from responded_at).
  const cooldownDays = num(settings, "CONTACT_REQUEST_COOLDOWN_DAYS", 7);
  const againAt = cooldownUntil(c, v.id, cooldownDays);
  const inCooldown = againAt > 0;
  const open = m.open_to_chats !== false;
  const canAsk = open && (!c || c.status === "withdrawn" || (c.status === "declined" && !inCooldown));

  const chatLabel = offer ? X.offerChat : M.members.requestChat;
  const first = name.split(" ")[0];
  const offerText = offer ? fmt(X.offerTextNoGoal, { first }) : "";
  // D106: what my own profile lacks before I ask (photo, current role, what I can help with). Named, linked, never blocking.
  const NX = guidance[locale].next;
  const lacks = self ? [] : requestReadiness(v);
  // Arabic lists repeat و (D68); English labels are lower-cased inside the sentence.
  const lacksLabels = lacks.map((k) => (locale === "en" ? NX.completion.items[k].replace(/^\w/, (ch) => ch.toLowerCase()) : NX.completion.items[k]));
  const lacksList = locale === "ar" ? lacksLabels.join(" و") : lacksLabels.join(", ");
  const lacksNote = lacks.length > 0 && (
    <div data-testid="chat-profile-hint" className="rounded-[20px] bg-mint-soft px-4 pt-3 text-start text-[14px] leading-6 text-ink-2">
      <p>{fmt(NX.requestHint.text, { x: lacksList })}</p>
      <Link href={`${b}/profile/edit/${COMPLETION_SECTION[lacks[0]]}`} className="flex min-h-11 items-center font-bold text-navy underline-offset-2 hover:underline">{NX.requestHint.cta}</Link>
    </div>
  );
  const form = (
    <Dialog openInitially={error === "invalid" || sp(q.draft) === "1"} trigger={<><Coffee className="h-5 w-5" aria-hidden />{chatLabel}</>} triggerClass="btn btn-primary btn-lg w-full sm:w-auto" title={chatLabel}>
      <KeptForm keep={`chat-${m.id}`} restore={error === "invalid"} action={requestConnection} className="space-y-4">
        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="to" value={m.id} />
        {!offer && <p className="text-[14px] leading-6 text-ink-2">{t.app.members.connectHint}</p>}
        {lacksNote}
        <label className="block">
          <span className="sr-only">{chatLabel}</span>
          <ChatMessageField memberId={m.id} placeholder={M.members.chatPh} draftNote={guidance[locale].mashbakni.drafted} initial={offerText} />
        </label>
        <SubmitButton className="btn btn-primary btn-lg w-full">{M.members.sendChat}</SubmitButton>
        {/* D101: the same help as on the referral box and the home suggestion. Mashbakni writes a first draft and its
            answer comes back here with the text filled in (?draft=1). */}
        {!offer && (
          <Link href={`${b}/mashbakni?q=${encodeURIComponent(guidance[locale].next.introAsk.replace("{name}", name))}`} data-testid="chat-draft"
            className="flex min-h-11 items-center justify-center gap-2 text-[14px] font-bold text-navy hover:underline"><MashbakniMark className="h-5 w-5" />{guidance[locale].next.introCta}</Link>
        )}
      </KeptForm>
    </Dialog>
  );
  const state = (icon: ReactNode, text: string, testid: string) => (
    <p data-testid={testid} className="flex items-start gap-2 rounded-[20px] bg-white p-4 text-[14px] leading-6 text-ink-2 ring-1 ring-line">{icon}<span className="min-w-0">{text}</span></p>
  );

  let primary: ReactNode = null;
  let note: ReactNode = null;
  if (self) {
    primary = null;
  } else if (c?.status === "accepted") {
    primary = m.phone
      ? <a href={waLink(m.phone, waOpening(locale, v, m, c.requester_id === v.id))} target="_blank" rel="noopener noreferrer" className="btn btn-lg w-full bg-[#25D366] text-navy-deep hover:bg-[#1ebe5a] sm:w-auto"><MessageCircle className="h-5 w-5" aria-hidden />{M.requests.whatsapp}</a>
      : <span className="btn btn-lg btn-secondary pointer-events-none w-full sm:w-auto">{M.members.connected}</span>;
    if (!m.phone) note = state(<MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-mist" />, t.app.connections.noPhone, "chat-no-phone");
  } else if (c?.status === "pending" && c.requester_id === v.id) {
    primary = (
      <div className="w-full sm:w-auto">
        <span data-testid="chat-pending-pill" className="btn btn-lg btn-secondary pointer-events-none w-full sm:w-auto">{M.members.pendingChat}</span>
        <p data-testid="chat-pending" className="t-small mt-2 px-1">{fmt(O.chat.pendingOn, { date: fmtDate(c.created_at, locale) })}</p>
      </div>
    );
  } else if (c?.status === "pending") {
    // D116 (UI-12): the request is answered here, on the same card as on Home (before: a link to Activity only)
    primary = (
      <section className="w-full rounded-[20px] bg-navy p-4 text-start text-white sm:max-w-md" data-testid="chat-incoming" aria-label={S.needsYou}>
        <p className="flex items-center gap-1.5 text-[12px] font-bold leading-5 text-mint"><Inbox className="h-4 w-4" aria-hidden />{S.needsYou} · {fmtDate(c.created_at, locale)}</p>
        {c.message && <p className="bidi mt-2 line-clamp-4 text-[14px] leading-6" dir="auto">{c.message}</p>}
        <form action={respondConnection} className="mt-4 flex gap-3">
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="back" value={`${b}/members/${m.id}`} /><input type="hidden" name="id" value={c.id} />
          <button name="accept" value="1" className="h-12 flex-1 rounded-xl bg-white text-[16px] font-bold text-navy hover:bg-mint-soft" data-testid="chat-incoming-accept">{M.requests.accept}</button>
          <button name="accept" value="0" className="h-12 flex-1 rounded-xl border border-white/70 text-[16px] font-bold text-white hover:bg-white/10" data-testid="chat-incoming-decline">{M.requests.decline}</button>
        </form>
      </section>
    );
  } else if (inCooldown) {
    note = state(<Clock className="mt-0.5 h-4 w-4 shrink-0 text-mist" />, fmt(O.chat.declined, { name, date: fmtDate(new Date(againAt).toISOString(), locale) }), "chat-cooldown");
  } else if (!open) {
    note = state(<Coffee className="mt-0.5 h-4 w-4 shrink-0 text-mist" />, fmt(O.chat.notOpen, { name }), "chat-closed");
  } else if (canAsk) {
    primary = form;
  }
  // What the two members share: the same company, city or field (compared case-blind). Interests are private (D93).
  const same = (a?: string | null, x?: string | null) => !!a && !!x && a.trim().toLowerCase() === x.trim().toLowerCase();
  const common = self ? [] : [
    (m.company_id && m.company_id === v.company_id) || same(m.company, v.company) ? P.sameCompany : null,
    same(m.city, v.city) ? fmt(P.sameCity, { x: place.city }) : null,
    sharedField(v, m) ? fmt(P.sameSector, { x: listLabel(dropdowns, "WORK_SECTOR", sharedField(v, m), locale) }) : null,
  ].filter((s): s is string => !!s);
  const coName = company ? companyName(company, locale) : m.company ?? "";
  // The help this member gave, as numbers with their names (D93: "how many members I helped" said better)
  const given = st ? ([["chats", st.chats], ["referrals", st.referrals], ["answers", st.answers]] as const).filter(([, n]) => n > 0) : [];
  const errText = error === "cooldown" ? O.chat.errCooldown : error === "rate" ? O.chat.errRate : error === "closed" ? fmt(O.chat.notOpen, { name })
    : error === "exists" ? O.chat.errExists : error === "invalid" ? O.chat.errInvalid : null;

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={self ? `${b}/profile` : `${b}/members`} label={self ? S.acc.editProfile : S.members} />
      {self && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[20px] bg-mint-soft px-4 py-3" data-testid="profile-preview">
          <p className="flex items-center gap-2 text-[14px] font-bold leading-6 text-navy"><Eye className="h-4 w-4 shrink-0" aria-hidden />{P.preview}</p>
          <Link href={`${b}/profile`} className="flex min-h-11 items-center text-[14px] font-bold text-navy underline underline-offset-4">{S.acc.editProfile}</Link>
        </div>
      )}
      {/* D116 (UI-24): a done moment after the request, with the next step */}
      {sp(q.sent) && <DoneCard title={M.members.chatSent} testid="chat-sent"
        actions={<Link href={`${b}/members`} className="flex min-h-11 items-center text-[14px] font-bold text-navy hover:underline">{guidance[locale].hub.next.other}</Link>} />}
      {errText && <Notice tone="red">{errText}</Notice>}
      <header className="text-center sm:text-start">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          <Avatar src={m.avatar_url} name={name} size={96} />
          <div className="min-w-0 max-w-full">
            <h1 className="t-h1 break-words">{name}</h1>
            {m.headline && <p className="break-words text-[16px] text-ink-2" dir="auto" lang={langOf(m.headline)}>{m.headline}</p>}
            <p className="t-small mt-1 flex flex-wrap items-center justify-center gap-x-3 sm:justify-start">
              {company ? <Link href={`${b}/companies/${company.slug}`} className="tap-44 inline-flex min-w-0 items-center gap-1.5 text-navy hover:underline"><CompanyLogo c={company} size={20} className="rounded-[6px]" /><span className="truncate">{companyName(company, locale)}</span></Link>
                : m.company && <span className="inline-flex min-w-0 items-center gap-1"><Building2 className="h-4 w-4 shrink-0" /><span className="truncate" dir="auto">{m.company}</span></span>}
              {m.city && <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" /><span dir="auto" lang={langOf(place.city)}>{place.city}</span></span>}
              {m.years_experience != null && <span data-testid="member-experience">{fmt(extra[locale].experience, { x: count(locale, "year", m.years_experience) })}</span>}
            </p>
            {place.field && (
              <p className="t-small mt-1 flex flex-wrap items-center justify-center gap-x-3 sm:justify-start" data-testid="member-meta">
                <span className="inline-flex min-w-0 items-center gap-1"><Briefcase className="h-4 w-4 shrink-0" /><span className="truncate" dir="auto" lang={langOf(place.field)}>{place.field}</span></span>
              </p>
            )}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 empty:hidden sm:justify-start">
          <Badges keys={badgesFor(st, m.open_to_mentoring)} M={M} size="md" />
        </div>
        {(primary || m.linkedin_url) && (
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            {primary}
            {m.linkedin_url && <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-lg w-full sm:w-auto" data-testid="member-linkedin"><LinkedInIcon /><span dir="ltr">LinkedIn</span></a>}
          </div>
        )}
        {!self && company && companyJobs.length > 0 && m.open_to_referrals !== false && (
          <p className="t-small mt-3 px-1 text-start" data-testid="member-referral-line">{fmt(X.referralLine, { company: coName })}</p>
        )}
        {note && <div className="mt-4 text-start">{note}</div>}
      </header>

      {/* The introduction leads (D93), then what the member is especially good at and how they help */}
      <section className="mt-6">
        <h2 className="sr-only">{t.app.members.about}</h2>
        {m.bio
          ? <p className="whitespace-pre-line break-words rounded-[20px] bg-white p-5 text-[16px] leading-7 text-ink-2 ring-1 ring-line" dir="auto" data-testid="member-bio">{m.bio}</p>
          : <p className="rounded-[20px] border border-dashed border-line p-5 text-[14px] leading-6 text-ink-2" data-testid="member-no-bio">{fmt(P.noBio, { name })}</p>}
      </section>
      {!!m.expertise?.length && (
        <section className="mt-7" data-testid="member-expertise">
          <h2 className="list-label mt-0">{P.expertise}</h2>
          <div className="flex flex-wrap gap-2">{m.expertise.map((x) => <span key={x} className="chip h-auto min-h-9 max-w-full whitespace-normal break-words bg-navy py-1 text-[14px] font-bold text-white" dir="auto">{x}</span>)}</div>
        </section>
      )}
      {!!m.help_offers?.length && (
        <section className="mt-7">
          <h2 className="list-label mt-0">{M.members.canHelp}</h2>
          <div className="flex flex-wrap gap-2">{m.help_offers.map((h) => <span key={h} className="chip h-auto min-h-9 max-w-full whitespace-normal break-words border-mint/40 bg-mint-soft py-1 text-[14px] text-navy" dir="auto">{answerIn("help", h, locale)}</span>)}</div>
        </section>
      )}
      {given.length > 0 && (
        <section className="mt-7" data-testid="member-given">
          <h2 className="list-label mt-0">{fmt(P.given.title, { name: first })}</h2>
          <dl className="grid gap-2" style={{ gridTemplateColumns: `repeat(${given.length}, minmax(0, 1fr))` }}>
            {given.map(([k, n]) => (
              <div key={k} className="flex flex-col-reverse rounded-[20px] bg-white px-3 py-3 text-center ring-1 ring-line">
                <dt className="text-[12px] leading-5 text-ink-2">{P.given[k]}</dt>
                <dd className="text-[28px] font-bold leading-8 text-navy" dir="ltr">{n}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {common.length > 0 && (
        <section className="mt-7 rounded-[20px] bg-mint-soft p-4 sm:p-5" data-testid="member-common">
          <h2 className="flex items-center gap-2 text-[14px] font-bold text-navy"><Sparkles className="h-4 w-4 shrink-0 text-green-deep" />{P.common}</h2>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[14px] leading-6 text-ink">{common.map((x) => <li key={x} className="min-w-0 break-words" dir="auto">{x}</li>)}</ul>
        </section>
      )}
      {company && companyJobs.length > 0 && (
        <section className="mt-7" data-testid="member-company-jobs">
          <h2 className="list-label mt-0">{fmt(P.jobsAt, { company: coName })}</h2>
          {m.open_to_referrals !== false && <p className="t-small -mt-1 mb-2 px-1">{fmt(P.jobsHint, { name: name.split(" ")[0] })}</p>}
          <div className="list">{companyJobs.slice(0, 3).map((j) => <JobRow key={j.id} j={j} locale={locale} M={M} />)}</div>
          <Link href={`${b}/companies/${company.slug}`} className="mt-2 inline-flex min-h-11 items-center px-1 text-[14px] font-bold text-navy hover:underline">{fmt(P.allJobs, { company: coName })}</Link>
        </section>
      )}
      {posts.length > 0 && (
        <section className="mt-7" data-testid="member-asks">
          <h2 className="list-label mt-0">{fmt(P.asks, { name: name.split(" ")[0] })}</h2>
          <div className="list">{posts.slice(0, 3).map((a) => <AskRow key={a.id} a={a} locale={locale} M={M} noName={E.noName} />)}</div>
        </section>
      )}
    </div>
  );
}
