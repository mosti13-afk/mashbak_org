import { CalendarDays, FileText, HandHelping, Handshake, MessageCircle, Search } from "lucide-react";
import { introOfDay } from "@/lib/intro";
import { sharedField } from "@/lib/fields";
import { cookies } from "next/headers";
import Link from "next/link";
import { MashbakniMark } from "@/components/app/MashbakniButton";
import { Chevron } from "@/components/shell/page";
import engagement from "@/i18n/messages/member-engagement.json";
import guidance from "@/i18n/messages/guidance.json";
import { Avatar } from "@/components/ui";
import { GoingFaces } from "@/components/app/Going";
import { GOING_MIN, goingSummary } from "@/lib/going";
import { helpedCount, JobRow } from "@/components/v2";
import { JobsAskLine } from "@/components/app/JobsAskLine";
import { ProfileCompletion } from "@/components/app/ProfileCompletion";
import { profileCompletion } from "@/lib/profile-completion";
import { COMPLETION_SECTION } from "@/lib/profile-sections";
import { distinctOffers } from "@/lib/onboarding-answers";
import { fmt, memberDict, opportunitiesDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { count } from "@/i18n/count";
import { tr } from "@/i18n/config";
import { displayName, fmtDayMonth, fmtRelative, fmtTileDay, fmtTime, waLink } from "@/lib/format";
import { dayHash } from "@/lib/insiders";
import { givesMostly, nearMatch, recommendAsks, recommendEvents, recommendHelpees, recommendJobs, recommendPeople, strongMatch, type Why } from "@/lib/recommend";
import { answerTalked, respondConnection, saveEventSurvey } from "@/server/actions/community";
import { jobPool, jobViewer } from "@/server/job-pool";
import { pickAfterEvent } from "@/lib/after-event";
import { pickTalked } from "@/lib/talked";
import { conferenceCta, showConferenceCard } from "@/lib/conference";
import { comingEvent } from "@/lib/settings";
import { waOpening } from "@/lib/wa-opening";
import type { Locale } from "@/i18n";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { jerusalemToday } from "@/lib/schemas/application";
import { requireMember } from "@/lib/session";
import onboarding from "@/i18n/messages/onboarding.json";
import { Notice } from "@/components/ui";
import { sp, type SearchParams } from "@/lib/page";
import { memberTitle } from "@/lib/member-titles";
import { wants } from "@/lib/notify/prefs";
import { PROFILE_BAR_COOKIE } from "@/lib/hints";
import { joinedWithin, NEW_MEMBERS_DAYS, NEWS_ASK_DAYS } from "@/lib/newcomer";
import { answerCvShare, answerNewsWhatsApp, hideProfileBar } from "@/server/actions/account";
import { askCvShare } from "@/lib/cv-share";
import { channelOffered } from "@/server/notify/providers/select";
import { SnakeEventCard } from "@/components/site/SnakeEventCard";
import { snakeEvent, snakeMyEvent, snakeOpen } from "@/server/snake";

// Member Home. Rebuilt after the member experience review of 13 Nov 2026 (Mostafa: "when I enter the main page I feel
// overwhelmed"): the old page asked five things before it showed one person, ran 2.5 to 3.8 phone screens and led with
// jobs. Now, top to bottom:
//   1. the greeting and one line (what is new since the last visit, the first day, or the member's impact);
//   2. one bar: search for a person or a company, or ask Mashbakni (from lg also the two post buttons);
//   3. ONE next step, the only dark card on the page (see `step` below for the rule);
//   4. "This week for you": at most three rows, a person, an event, an ask or offer, each with its reason;
//   5. jobs: one recommended job (fitting, else close to the member's work) and a line to ask Mashbakni for more (D78);
//   6. the four newest members, in one row (for a member who said "no" to job offers, 6 comes before 5);
//   7. on a phone the two post buttons (I need / I can) and, until the profile is complete, one reminder line.
// 15 Nov 2026 (PLAN D67, Mostafa: "I don't see much" and, on a wide screen, "the buttons are everywhere"): 5 and 6
// fill the side column, and the bar of 2 runs across the page on the edges of the two columns.
// The questions that used to sit here moved: "open to job offers?" to onboarding, the vote on the next event topic and
// the last event's recap to the Events tab. Recommendations still come from lib/recommend.ts and each says why.


export const generateMetadata = memberTitle((l) => shellDict[l].home);

export default async function Home({ params, searchParams }: LocaleParams & { searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const M = memberDict[locale];
  const O = opportunitiesDict[locale];
  const S = shellDict[locale];
  const v = await requireMember(locale);
  // Onboarding is a pop-up over the member area until it is answered (12 Nov 2026, app/layout.tsx).
  const b = `/${locale}/app`;
  const W = onboarding[locale];
  const query = await searchParams;
  const welcomed = sp(query.welcome);
  const newsWaDone = sp(query.newsWa);
  const cvShareDone = sp(query.cvShare);
  const talkedDone = sp(query.talked);
  // PLAN D90 (Mostafa, 17 Nov 2026: "ask once in the app"): community news goes by email unless the member chooses
  // WhatsApp too (D87). One light card in the side column asks once, only a member who could get it there.
  // PLAN D111: asked in the member's first week only; later the choice is in the notification settings
  const askNewsWa = joinedWithin(v.created_at, NEWS_ASK_DAYS) && !v.news_wa_asked_at && channelOffered("whatsapp") && !!v.phone && v.notify_whatsapp !== false && !wants(v.notify_prefs, "news", "whatsapp");
  // PLAN D118 (Mostafa, 7 Dec 2026: "ask them once"): may the team pass the CV to a partner company for a specific
  // job. One light card asks a member with a CV who has not answered; the news question goes first when both apply.
  const askCv = askCvShare(v) && !askNewsWa;
  const followed = await repo.followedCompanyIds(v.id);
  // The visit before this one (UX review 13 Nov 2026, item 10), for "Since your last visit"
  const since = await repo.touchSeen().catch(() => null);
  // The member as the job matching reads them (company industry, CV text), then the jobs looked up by it
  const jv = await jobViewer(v);
  const [pool, refs, cons, members, events, asksAll, survey, newest, metAll, talkedAll, cameFor, settings] = await Promise.all([
    jobPool(jv, followed),
    repo.listMyReferrals(v.id),
    repo.listConnections(v.id),
    repo.listMembers({ viewerId: v.id, chats: true }),
    repo.listEvents({ when: "upcoming", viewerId: v.id }),
    repo.listAsks({ viewerId: v.id, kind: "ask" }).catch(() => []), // help requests only (PLAN D69)
    // An event the member attended in the last two weeks without a survey answer yet (Mostafa, 13 Nov 2026)
    repo.pendingSurvey(v.id).catch(() => null),
    // The side column (15 Nov 2026): who joined last
    repo.listMembers({ viewerId: v.id, limit: 4 }).catch(() => []),
    // Home's "you met people at <event>?" card (28 Nov 2026)
    repo.afterEventCandidates(v.id).catch(() => []),
    // «تحدّثتما؟» (D121): the member's own answers about the تشبيك requests they sent
    repo.listTalked(v.id).catch(() => []),
    // PLAN D122: whether the member's application came from the conference card
    repo.myCameFor().catch(() => null),
    repo.getSettings().catch(() => null),
  ]);
  // Snake (Mustafa, 29 Dec 2026: "put it in the home screen of the application as a separate card... so people can see
  // it, and only people who registered can play"): while the contest runs and an event has the game, every member sees
  // the card; a member registered for that event gets the way to the game, any other the way to the event page.
  const [snakeFor, snakeMine] = snakeOpen() ? await Promise.all([snakeEvent().catch(() => null), snakeMyEvent(v.id).catch(() => null)]) : [null, null];
  // Recommendations come from the member's profile (12 Nov 2026, lib/recommend.ts): jobs at followed companies plus
  // the newest 150 open jobs ranked by role, field, interests, city, management goal and colleagues inside; each row
  // says why. Without any match the newest jobs show, as before.
  const G = guidance[locale];
  const R = G.rec;
  const sep = locale === "ar" ? "، " : ", ";
  const say = (why: Why[]) => why.map((w) => fmt((R.why as Record<string, string>)[w.key] ?? (O.fit as Record<string, string>)[w.key] ?? "", { x: w.x ?? "" })).filter(Boolean).join(sep) || undefined;
  // The jobs that fit (role, interest, chosen goal, followed company, field), the same list as on the jobs page; when
  // none fits, the newest jobs under the plain title, never under "Jobs that fit your profile" (UX review 13 Nov, items 3, 21).
  // Jobs that fit about equally take turns from day to day, the same rotation as on the jobs page (14 Nov 2026)
  const day = jerusalemToday();
  const fitting = recommendJobs(pool, jv, followed, { limit: 4, matchedOnly: true, strictCap: true, rotate: (j) => dayHash(`${v.id}|${day}|j|${j.id}`) });
  // "Are you open to job offers?" (item 26): "no" hides the jobs block, like for members who mainly give
  const notLooking = v.job_search === "no";
  const jobsMatched = fitting.length > 0 && fitting.some((x) => strongMatch(x.why));
  // A member who joined to help (only "Helping other members" as a goal, or director and above) sees whom they could
  // help first, no "your first step: one request" card, and jobs only when one fits (items 8 and 29); see below
  // Who waits for this member's answer; the one who has waited longest leads (13 Nov 2026: a returning member did not
  // notice two requests that sat on the second screen)
  const waiting = [
    ...refs.filter((r) => r.direction === "incoming" && r.status === "pending")
      .map((r) => ({ id: r.id, type: "referral" as const, who: r.requester, kind: M.requests.referral, what: `${r.job.title} · ${r.job.company}`, at: r.created_at })),
    ...cons.filter((c) => c.direction === "incoming" && c.status === "pending")
      .map((c) => ({ id: c.id, type: "chat" as const, who: c.other, kind: M.requests.chat, what: c.message, at: c.created_at })),
  ].sort((a, z) => a.at.localeCompare(z.at));
  // "You met people at <event>?" (28 Nov 2026): from the day after an event the member came to, until 7 days after,
  // up to three others who came, each with the ordinary تشبيك request (lib/after-event.ts; the D50 rules decide who is
  // listed). Someone already waiting for the member's answer is left out (they are in the card above). The order
  // rotates from day to day so the same three do not always lead.
  const waitingIds = new Set(waiting.map((w) => w.who?.id ?? ""));
  const met = pickAfterEvent(metAll.map((x) => ({
    ...x,
    people: x.people.filter((m) => !waitingIds.has(m.id))
      .sort((a, z) => dayHash(`${v.id}|${day}|met|${a.id}`) - dayHash(`${v.id}|${day}|met|${z.id}`)),
  })));
  // «تحدّثتما؟» (D121, the Studio's idea, Mostafa's yes 7 Dec 2026): 7 to 21 days after a تشبيك request the member sent
  // was accepted, one light line asks once whether the two talked; «ليس بعد» brings back the WhatsApp button (D76
  // text) for a week. Nothing is sent and the other member never sees the answer (lib/talked.ts, migration 0052).
  const talked = pickTalked(cons, new Map(talkedAll.map((x) => [x.connection_id, x])));
  // «قدّم طلبًا وسجّل للمؤتمر» (D122, the Studio's idea, Mostafa's yes 13 Dec 2026): someone who applied from the
  // conference card sees, for 30 days after the approval, one card on top that leads to the events page, until they
  // register for an upcoming event (lib/conference.ts, migration 0053). Registration stays the ordinary one.
  const conference = showConferenceCard(cameFor, { comingOn: !!settings && comingEvent(settings), upcoming: events });
  // People: who can help with what the member is working on, who is inside a followed company, the same field or
  // interests; the daily hash rotates members who match equally, so the list changes from day to day.
  const open = members.filter((m) => !m.connection || m.connection.status === "declined" || m.connection.status === "withdrawn");
  const giver = givesMostly(v);
  const helpees = giver ? recommendHelpees(open, v, { limit: 3, rotate: (id) => dayHash(`${v.id}|${day}|h|${id}`) }) : [];
  const helped = new Set(helpees.map((x) => x.m.id));
  const people = recommendPeople(open.filter((m) => !helped.has(m.id)), v, followed, { limit: 3, rotate: (id) => dayHash(`${v.id}|${day}|${id}`) });
  // One introduction a day (PLAN D107, Mostafa 2 Dec 2026: «تعارف هذا اليوم»; it was one a week since the UX review of
  // 13 Nov, item 37): the best match, stable for the Jerusalem day, and a button that asks Mashbakni to draft the chat
  // request (its answer has "Send to <name>")
  // The five best matches take turns, one a day: a clear best match would otherwise stay "today's" for weeks (review).
  const introPool = giver ? [] : recommendPeople(open, v, followed, { limit: 5, rotate: (id) => dayHash(`${v.id}|intro|${id}`) }).filter((x) => x.why.length);
  const intro = giver ? helpees.find((x) => x.why.length) ?? null : introOfDay(introPool, day);
  // Events: the ones the member registered for first, then the best fit for the profile, then the soonest
  const upcoming = recommendEvents(events, v, { limit: 3 });

  const N = G.next;
  const H = G.hub;
  const first = displayName(v, locale).split(" ")[0];
  const sentAny = refs.some((r) => r.direction === "outgoing") || cons.some((c) => c.direction === "outgoing");

  // ---- 1. the line under the greeting -------------------------------------------------------------------------------
  // "Since your last visit": new members (in the member's field when there are any), new jobs that fit, new posts
  const isNew = (at: string | null | undefined) => !!since && !!at && at > since;
  const newField = members.filter((m) => isNew(m.created_at) && !!sharedField(v, m)).length;
  const newAll = members.filter((m) => isNew(m.created_at)).length;
  const showJobs = !notLooking && jobsMatched;
  // The jobs block is there for every member (Mostafa, 15 Nov 2026: "I don't see much", then "I would add 2-3
  // recommended jobs" where a block of partner companies stood, then "2 jobs only"): the jobs that fit; when none fits, the open jobs
  // closest to the profile (the member's city or part of the country, a partner company, colleagues inside); when
  // none is close, the newest. Mostafa, 15 Nov 2026: "why the homepage shows the newest job? It should show
  // recommended jobs": the first two cases share one title and each row says why it is there; "newest" is left for
  // a member no open job is close to, and is never called a recommendation. The Jobs page leads with the same two.
  // A member who said "no" to job offers still sees the block, below the new members instead of above.
  // D78 (Mostafa, 15 Nov 2026: "maybe give one recommended job and say if you want more, go to Mashbakni"): one job,
  // and a line that opens Mashbakni with the question written. A job is "close" only by the member's work (the field
  // in its description, a management role the member wants), never by the city, the partner badge or colleagues
  // alone; with nothing close, the line alone, no newest jobs.
  const near = !jobsMatched ? recommendJobs(pool, jv, followed, { limit: 1, strictCap: true, rotate: (j) => dayHash(`${v.id}|${day}|j|${j.id}`) }).filter((x) => nearMatch(x.why)) : [];
  const jobRows: { j: (typeof pool)[number]; why: Why[] }[] = jobsMatched ? fitting.slice(0, 1) : near;
  const jobsTitle = G.hub.jobs;
  const jobsAsk = `${b}/mashbakni?q=${encodeURIComponent(R.jobsAsk)}`;

  const news = since ? [
    newField ? fmt(N.newMembersField, { n: newField }) : newAll ? fmt(N.newMembers, { n: newAll }) : "",
    showJobs ? (() => { const n = recommendJobs(pool.filter((j) => isNew(j.created_at)), jv, followed, { limit: 99, matchedOnly: true, perCompany: 99 }).length; return n ? fmt(N.newJobs, { n }) : ""; })() : "",
    (() => { const n = asksAll.filter((a) => a.member_id !== v.id && isNew(a.created_at)).length; return n ? fmt(N.newPosts, { n }) : ""; })(),
  ].filter(Boolean) : [];
  // A member who mostly gives sees what they gave so far instead (the Account screen had this line alone)
  const mine = giver && !news.length ? helpedCount((await repo.memberStats([v.id]).catch(() => ({} as Record<string, undefined>)))[v.id]) : 0;

  // ---- 3. the next step: the first of these that applies -----------------------------------------------------------
  //   a. someone waits for the member's answer (a chat request is answered on the card; a referral opens Activity,
  //      where the CV and the note are);
  //   b. an event the member attended and has not rated;
  //   c. an event the member registered for that starts within 48 hours;
  //   d. a new member who has not asked anyone yet: one suggested person and a 20-minute chat;
  //   e. a member who mostly gives: one member their experience could help;
  //   f. the introduction of the day.
  const soon = events.filter((e) => e.my_registration?.status === "registered" && isSoon(e.starts_at)).sort((a, z) => a.starts_at.localeCompare(z.starts_at))[0] ?? null;
  const suggested = giver ? helpees[0] ?? null : intro ?? people[0] ?? null;
  const step: "waiting" | "survey" | "event" | "first" | "give" | "intro" | null =
    waiting.length ? "waiting" : survey ? "survey" : soon ? "event" : !giver && !sentAny && suggested ? "first" : giver && suggested ? "give" : suggested?.why.length ? "intro" : null;
  const lead = step === "first" || step === "give" || step === "intro" ? suggested : null;

  // ---- 4. this week for you: one person, one event, one ask or offer -----------------------------------------------
  const taken = new Set<string>([lead?.m.id ?? "", ...waiting.map((w) => w.who?.id ?? ""), ...(met?.people.map((m) => m.id) ?? [])]);
  const person = (giver ? helpees : people).find((x) => !taken.has(x.m.id)) ?? people.find((x) => !taken.has(x.m.id)) ?? null;
  const event = upcoming.find((x) => x.e.id !== soon?.id) ?? null;
  const ask = recommendAsks(asksAll, v, v.id, { limit: 1 })[0] ?? null;
  // Who's coming on the event row (D124): a few faces and the count, from the 3rd registration
  const eventGoing = event && event.e.registered_count >= GOING_MIN
    ? goingSummary(await repo.eventGoing(event.e.id, v.id).catch(() => []), event.e.registered_count, v,
      event.e.my_registration?.status === "registered" || event.e.my_registration?.status === "attended")
    : null;
  const E = engagement[locale].asks;
  const rows = [person, event, ask].filter(Boolean).length;
  // A quiet week (no event or no post): a second person takes the free row
  const person2 = rows < 3 && person ? (giver ? helpees : people).find((x) => !taken.has(x.m.id) && x.m.id !== person.m.id) ?? people.find((x) => !taken.has(x.m.id) && x.m.id !== person.m.id) ?? null : null;

  // ---- 6. the profile reminder: one line, only what is missing ----------------------------------------------------
  // "Link your profile to your company" only for a member who named a company (a member between jobs had a step they
  // could not finish); "one sentence about you" joined the list when it left onboarding
  // PLAN D81 (Mostafa: "a bar for profile completion: the CV, the about me and all the other things"): eleven items,
  // in the order that helps the job and people matching most (lib/profile-completion.ts)
  const completion = profileCompletion(v);
  const barHidden = (await cookies()).get(PROFILE_BAR_COOKIE)?.value === "1";

  const when = (iso: string) => `${fmtTileDay(iso, locale)} · ${fmtTime(iso, locale)}`;
  const personLine = (m: { headline?: string | null; company?: string | null }) => [m.headline, m.company].filter(Boolean).join(" · ");
  // No reason from the profile match: what the member says they can help with, as in the directory
  const helpLine = (m: { help_offers?: string[] | null; city?: string | null }) => {
    const offers = distinctOffers(m.help_offers);
    return offers.length ? fmt(G.find.helpsWith, { x: offers.slice(0, 2).join(sep) }) : undefined;
  };
  const F = G.find;
  // One way to post: a request for help (PLAN D69; before: "I need" and "I can")
  const post = (wide: boolean) => (
    <Link href={`${b}/asks/new`} className={`tap flex h-12 items-center justify-center gap-2 rounded-xl border border-line bg-white text-center text-[16px] font-bold text-navy hover:border-navy ${wide ? "px-5" : "w-full px-3"}`}><HandHelping className="h-5 w-5 shrink-0" aria-hidden />{M.asks.newAsk}</Link>
  );

  const jobsBlock = (
      <section data-testid="opportunities">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="t-h2">{jobsTitle}</h2>
          <Link href={`${b}/jobs`} className="flex min-h-11 shrink-0 items-center px-1 text-[14px] font-bold text-navy hover:underline">{H.allJobs}</Link>
        </div>
        {jobRows.length > 0 && <div className="list">{jobRows.map(({ j, why }) => <JobRow key={j.id} j={j} locale={locale} M={M} reason={say(why)} />)}</div>}
        <JobsAskLine href={jobsAsk} text={jobRows.length ? R.jobsMore : R.jobsNone} button={R.jobsAskButton} />
      </section>
  );

  // PLAN D111: for a member's first two weeks; later the line under the greeting counts who joined since the last visit
  const membersBlock = joinedWithin(v.created_at, NEW_MEMBERS_DAYS) && newest.length >= 3 && (
      <section data-testid="home-new-members">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="t-h2">{F.newMembers}</h2>
          <Link href={`${b}/members`} className="flex min-h-11 shrink-0 items-center px-1 text-[14px] font-bold text-navy hover:underline">{H.allMembers}</Link>
        </div>
        {/* One row of four (Mostafa, 15 Nov 2026) */}
        <div className="grid grid-cols-4 gap-x-2 rounded-[20px] border border-line bg-white p-4">
          {newest.slice(0, 4).map((m) => {
            const name = displayName(m, locale);
            return (
              <Link key={m.id} href={`${b}/members/${m.id}`} title={name} className="tap flex min-w-0 flex-col items-center gap-1.5 rounded-xl text-center">
                <Avatar src={m.avatar_url} name={name} size={52} />
                <span className="w-full truncate text-[14px] font-bold leading-5 text-ink" dir="auto">{name.split(" ")[0]}</span>
                <span className="-mt-1.5 line-clamp-1 w-full text-[12px] leading-5 text-ink-2" dir="auto">{m.company || m.city || m.headline || ""}</span>
              </Link>
            );
          })}
        </div>
      </section>
  );

  return (
    <div className="mx-auto max-w-[1080px]">
      <header className="mb-4">
        <h1 className="t-h1">{fmt(M.home.hello, { name: first })}</h1>
        {news.length > 0 ? (
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] leading-6 text-green-deep" data-testid="whats-new">
            <span className="font-bold">{N.whatsNew}:</span>{news.map((x, i) => <span key={x}>{i > 0 && <span aria-hidden className="me-2 text-line">·</span>}{x}</span>)}
          </p>
        ) : !since ? <p className="mt-1 text-[14px] leading-6 text-green-deep" data-testid="first-day">{H.firstDay}</p>
          : mine > 0 ? <p className="mt-1 text-[14px] leading-6 text-green-deep" data-testid="my-impact">{S.acc.impact}: {count(locale, "helped", mine)}</p> : null}
      </header>

      {/* One bar across the page, on the same edges as the columns below (Mostafa, 15 Nov 2026: on a wide screen the
          search, Mashbakni and the two post buttons sat alone on one side). The field: Enter searches the members
          directory (names, companies, fields, cities); the Mashbakni button sends the same words as a question. On a
          phone the two post buttons stay at the end of the page. */}
      <div className="mb-4 flex items-center gap-3 lg:mb-6" data-testid="home-bar">
        <form role="search" action={`${b}/members`} className="flex min-w-0 flex-1 gap-2 lg:gap-3" data-testid="home-field">
          <label className="relative block min-w-0 flex-1">
            <Search className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-mist" aria-hidden />
            <input name="q" placeholder={H.field} aria-label={H.field} className="h-12 w-full rounded-xl border border-line bg-white ps-11 pe-3 text-[16px] text-ink placeholder:text-[14px] placeholder:text-mist focus:border-navy focus:outline-none focus:ring-4 focus:ring-mint/25" enterKeyHint="search" />
          </label>
          {/* PLAN D111: on a phone Mashbakni is the centre tab right below, so this button shows from the wide layout up */}
          {/* Enter searches: a form's default button is its first submit button, so the search one comes first */}
          <button type="submit" className="sr-only" tabIndex={-1}>{H.field}</button>
          <button formAction={`${b}/mashbakni`} className="tap hidden h-12 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[14px] font-bold text-navy hover:border-navy lg:flex lg:px-4" data-testid="home-ask">
            <MashbakniMark className="h-6 w-6" /><span>{N.askTitle}</span>
          </button>
        </form>
        <div className="hidden shrink-0 gap-3 lg:flex" data-testid="home-post-wide">{post(true)}</div>
      </div>

      {/* PLAN D111: the member can put the bar away for two weeks (the Profile page keeps it) */}
      {completion.percent < 100 && !barHidden && (
        <ProfileCompletion slim percent={completion.percent} missing={completion.missing} copy={N.completion} itemHref={(k) => `${b}/profile/edit/${COMPLETION_SECTION[k] ?? "basics"}`} href={`${b}/profile`} sep={sep}
          hide={{ action: hideProfileBar, fields: <input type="hidden" name="locale" value={locale} /> }} />
      )}

      {welcomed && <div role="status" className="mb-4"><Notice>{W.saved}</Notice></div>}
      {(newsWaDone === "yes" || newsWaDone === "no") && <div className="mb-4" data-testid="news-wa-done"><Notice>{newsWaDone === "yes" ? H.newsWa.doneYes : H.newsWa.doneNo}</Notice></div>}
      {talkedDone === "yes" && <div className="mb-4" data-testid="talked-done"><Notice>{H.talked.doneYes}</Notice></div>}
      {(cvShareDone === "yes" || cvShareDone === "no") && <div className="mb-4" data-testid="cv-share-done"><Notice>{cvShareDone === "yes" ? H.cvShare.doneYes : H.cvShare.doneNo}</Notice></div>}

      {conference && (() => {
        const CF = H.conference;
        return (
          <section className="mb-6 rounded-[20px] bg-navy p-4 text-white lg:p-5" data-testid="home-conference" aria-labelledby="conference-title">
            <h2 id="conference-title" className="text-[16px] font-bold leading-6">{CF.title}</h2>
            <p className="mt-1 text-[14px] leading-6 text-white/80">{CF.sub}</p>
            <Link href={`${b}/events`} className="mt-4 flex h-12 items-center justify-center rounded-xl bg-white px-4 text-[16px] font-bold text-navy hover:bg-mint-soft sm:w-fit" data-testid="conference-book">{conferenceCta(!!settings && comingEvent(settings), events.length) === "book" ? CF.book : CF.events}</Link>
          </section>
        );
      })()}

      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] [&>*]:min-w-0">
        <div className="flex flex-col gap-8 [&>*]:min-w-0">
          {step === "waiting" && (() => {
            const w = waiting[0];
            const name = w.who ? displayName(w.who, locale) : "";
            return (
              <section className="rounded-[20px] bg-navy p-4 text-white lg:p-5" data-testid="needs-you" aria-label={S.needsYou}>
                <p className="text-[12px] font-bold leading-5 text-mint">{S.needsYou}</p>
                <div className="mt-3 flex items-center gap-3">
                  {w.who && <Avatar src={w.who.avatar_url} name={name} size={44} />}
                  <div className="min-w-0">
                    <p className="truncate text-[16px] font-bold leading-6">{name}</p>
                    <p className="text-[12px] leading-5 text-white/80">{w.kind} · {fmtRelative(w.at, locale)}</p>
                  </div>
                </div>
                <p className="bidi mt-3 line-clamp-3 text-[14px] leading-6" dir="auto">{w.what}</p>
                {w.type === "chat" ? (
                  <form action={respondConnection} className="mt-4 flex gap-3">
                    <input type="hidden" name="locale" value={locale} /><input type="hidden" name="back" value={b} /><input type="hidden" name="id" value={w.id} />
                    <button name="accept" value="1" className="h-12 flex-1 rounded-xl bg-white text-[16px] font-bold text-navy hover:bg-mint-soft" data-testid="next-accept">{M.requests.accept}</button>
                    <button name="accept" value="0" className="h-12 flex-1 rounded-xl border border-white/70 text-[16px] font-bold text-white hover:bg-white/10" data-testid="next-decline">{M.requests.decline}</button>
                  </form>
                ) : <Link href={`${b}/activity`} className="mt-4 flex h-12 items-center justify-center rounded-xl bg-white text-[16px] font-bold text-navy hover:bg-mint-soft">{H.next.answer}</Link>}
                {waiting.length > 1 && (
                  <Link href={`${b}/activity`} className="mt-1 flex min-h-11 items-center justify-center gap-1 text-[14px] font-bold text-white">
                    {fmt(H.next.moreWaiting, { n: waiting.length })}<Chevron />
                  </Link>
                )}
              </section>
            );
          })()}

          {step === "survey" && survey && (
            <section className="rounded-[20px] bg-navy p-4 text-white lg:p-5" data-testid="home-survey">
              <h2 className="text-[16px] font-bold leading-6">{fmt(N.survey.homeTitle, { event: survey.title[locale] || survey.title.ar || "" })}</h2>
              <p className="mt-0.5 text-[14px] leading-6 text-white/80">{N.survey.sub}</p>
              <form action={saveEventSurvey} className="mt-3">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="event_id" value={survey.id} />
                <div className="flex gap-2" dir="ltr">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="submit" name="rating" value={n} className="h-12 min-w-0 flex-1 rounded-xl bg-white text-[16px] font-bold text-navy hover:bg-mint-soft">{n}</button>
                  ))}
                </div>
                <div className="mt-1.5 flex justify-between text-[12px] text-white/80" dir="ltr"><span>{N.survey.low}</span><span>{N.survey.high}</span></div>
              </form>
            </section>
          )}

          {step === "event" && soon && (
            <section className="rounded-[20px] bg-navy p-4 text-white lg:p-5" data-testid="home-next-event">
              <p className="text-[12px] font-bold leading-5 text-mint">{H.next.event} · {t.events.registered}</p>
              <h2 className="mt-2 text-[16px] font-bold leading-6">{tr(soon.title, locale)}</h2>
              <p className="mt-0.5 text-[14px] leading-6 text-white/80"><bdi>{when(soon.starts_at)}</bdi> · {soon.is_online ? t.events.online : tr(soon.location, locale)}</p>
              <Link href={`${b}/events/${soon.id}`} className="mt-4 flex h-12 items-center justify-center rounded-xl bg-white text-[16px] font-bold text-navy hover:bg-mint-soft">{H.next.ticket}</Link>
            </section>
          )}

          {lead && (
            <section className="rounded-[20px] bg-navy p-4 text-white lg:p-5" data-testid={step === "first" ? "first-request" : step === "give" ? "home-helpees" : "home-intro"}>
              <p className="text-[12px] font-bold leading-5 text-mint">{step === "first" ? H.next.first : step === "give" ? H.next.give : N.introTitle}</p>
              <Link href={`${b}/members/${lead.m.id}${step === "give" ? "?offer=1" : ""}`} className="mt-3 flex items-center gap-3">
                <Avatar src={lead.m.avatar_url} name={displayName(lead.m, locale)} size={44} />
                <span className="min-w-0">
                  <span className="block truncate text-[16px] font-bold leading-6">{displayName(lead.m, locale)}</span>
                  <span className="bidi line-clamp-2 text-[12px] leading-5 text-white/80" dir="auto">{personLine(lead.m)}</span>
                </span>
              </Link>
              {(say(lead.why) || helpLine(lead.m)) && <p className="bidi mt-3 text-[14px] leading-6" dir="auto" data-testid="why">{say(lead.why) || helpLine(lead.m)}</p>}
              <Link href={`${b}/members/${lead.m.id}${step === "give" ? "?offer=1" : ""}`} className="mt-4 flex min-h-12 items-center justify-center rounded-xl bg-white px-4 text-center text-[16px] font-bold text-navy hover:bg-mint-soft" data-testid="next-chat">{fmt(H.next.chat, { name: displayName(lead.m, locale).split(" ")[0] })}</Link>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-x-6">
                <Link href={`${b}/mashbakni?q=${encodeURIComponent(N.introAsk.replace("{name}", displayName(lead.m, locale)))}`} className="flex min-h-11 items-center text-[14px] font-bold text-white">{N.introCta}</Link>
                <Link href={`${b}/members`} className="flex min-h-11 items-center text-[14px] font-bold text-white">{H.next.other}</Link>
              </div>
            </section>
          )}

          {talked && (() => {
            const T = H.talked;
            const c = talked.c;
            const full = displayName(c.other, locale);
            const name = full.split(" ")[0];
            const hidden = <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={c.id} /></>;
            return (
              <section className="rounded-[20px] border border-line bg-white p-4 lg:p-5" data-testid="home-talked" data-state={talked.state} aria-labelledby="talked-title">
                <div className="flex items-center gap-3">
                  <Link href={`${b}/members/${c.other.id}`} className="shrink-0" aria-label={full}><Avatar src={c.other.avatar_url} name={full} size={44} /></Link>
                  <div className="min-w-0">
                    <h2 id="talked-title" className="text-[16px] font-bold leading-6 text-ink" dir="auto">{fmt(talked.state === "ask" ? T.title : T.remindTitle, { name })}</h2>
                    <p className="text-[14px] leading-6 text-ink-2">{talked.state === "ask" ? fmt(T.sub, { when: fmtRelative(c.responded_at ?? c.created_at, locale) }) : T.remindSub}</p>
                  </div>
                </div>
                {talked.state === "ask" ? (
                  <form action={answerTalked} className="mt-3 flex gap-3">
                    {hidden}
                    <button name="yes" value="1" className="tap h-11 flex-1 rounded-xl bg-navy text-[14px] font-bold text-white hover:bg-navy/90" data-testid="talked-yes">{T.yes}</button>
                    <button name="yes" value="0" className="tap h-11 flex-1 rounded-xl border border-line bg-white text-[14px] font-bold text-navy hover:border-navy" data-testid="talked-not-yet">{T.notYet}</button>
                  </form>
                ) : (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:gap-3">
                    {/* The same opening text as the button on Activity (D76); the member can still change it in WhatsApp */}
                    {c.phone ? (
                      <a href={waLink(c.phone, waOpening(locale, v, c.other, true))} target="_blank" rel="noopener noreferrer" data-testid="talked-wa" className="tap flex h-11 shrink-0 items-center sm:flex-1 justify-center gap-2 rounded-xl bg-[#25D366] px-3 text-[14px] font-bold text-navy-deep hover:bg-[#1ebe5a]">
                        <MessageCircle className="h-4 w-4" aria-hidden />{M.requests.whatsapp}
                      </a>
                    ) : (
                      <Link href={`${b}/members/${c.other.id}`} data-testid="talked-profile" className="tap flex h-11 shrink-0 items-center sm:flex-1 justify-center rounded-xl bg-navy px-3 text-[14px] font-bold text-white hover:bg-navy/90" dir="auto">{fmt(T.profile, { name })}</Link>
                    )}
                    <form action={answerTalked} className="flex sm:flex-1">
                      {hidden}
                      <button name="yes" value="1" className="tap h-11 flex-1 rounded-xl border border-line bg-white px-3 text-[14px] font-bold text-navy hover:border-navy" data-testid="talked-yes">{T.talkedNow}</button>
                    </form>
                  </div>
                )}
              </section>
            );
          })()}

          {met && (() => {
            const MA = H.metAt;
            return (
              <section className="rounded-[20px] border border-line bg-white p-4 lg:p-5" data-testid="home-met-at" aria-labelledby="met-at-title">
                <h2 id="met-at-title" className="text-[16px] font-bold leading-6 text-ink" dir="auto">{fmt(MA.title, { event: tr(met.event.title, locale) })}</h2>
                <p className="mt-0.5 text-[14px] leading-6 text-ink-2">{MA.sub}</p>
                <ul className="mt-3 flex flex-col gap-3">
                  {met.people.map((m) => {
                    const name = displayName(m, locale);
                    return (
                      <li key={m.id} className="flex items-center gap-3" data-testid="met-at-person">
                        <Link href={`${b}/members/${m.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                          <Avatar src={m.avatar_url} name={name} size={44} />
                          <span className="min-w-0">
                            <span className="block truncate text-[16px] font-bold leading-6 text-ink" dir="auto">{name}</span>
                            {personLine(m) && <span className="bidi line-clamp-1 block text-[12px] leading-5 text-ink-2" dir="auto">{personLine(m)}</span>}
                          </span>
                        </Link>
                        {/* The ordinary request: the member's page opens with its تشبيك form (?draft=1), nothing is sent from here */}
                        <Link href={`${b}/members/${m.id}?draft=1`} className="tap flex h-11 shrink-0 items-center rounded-xl bg-navy px-3 text-[14px] font-bold text-white hover:bg-navy/90" data-testid="met-at-request" aria-label={`${MA.request}: ${name}`}>{MA.request}</Link>
                      </li>
                    );
                  })}
                </ul>
                <Link href={`${b}/events/${met.event.id}`} className="mt-2 flex min-h-11 items-center gap-1 text-[14px] font-bold text-navy hover:underline">{MA.all}<Chevron /></Link>
              </section>
            );
          })()}

          {snakeFor && (
            <SnakeEventCard locale={locale} open={!!snakeMine} registerHref={`${b}/events/${snakeFor}`} className="" testid="home-snake" />
          )}

          {/* D116 (UI-09): what is suggested for the member sits on a light green surface, so Home is not all white cards */}
          <section data-testid="home-week" className="rounded-[20px] bg-mint-soft p-3 lg:p-4">
            <h2 className="t-h2 mb-3 px-1">{H.week}</h2>
            <div className="list">
              {person && (
                <WeekRow href={`${b}/members/${person.m.id}${giver && helped.has(person.m.id) ? "?offer=1" : ""}`} testid="home-people" label={giver && helped.has(person.m.id) ? H.kinds.helpee : H.kinds.person}
                  icon={<Avatar src={person.m.avatar_url} name={displayName(person.m, locale)} size={44} />}
                  title={displayName(person.m, locale)} meta={personLine(person.m)} reason={say(person.why) || helpLine(person.m)} />
              )}
              {person2 && (
                <WeekRow href={`${b}/members/${person2.m.id}${giver && helped.has(person2.m.id) ? "?offer=1" : ""}`} testid="home-people-2" label={giver && helped.has(person2.m.id) ? H.kinds.helpee : H.kinds.person}
                  icon={<Avatar src={person2.m.avatar_url} name={displayName(person2.m, locale)} size={44} />}
                  title={displayName(person2.m, locale)} meta={personLine(person2.m)} reason={say(person2.why) || helpLine(person2.m)} />
              )}
              {event ? (
                <WeekRow href={`${b}/events/${event.e.id}`} testid="home-events" label={event.e.my_registration?.status === "registered" ? `${H.kinds.event} · ${t.events.registered}` : H.kinds.event}
                  icon={<DateTile iso={event.e.starts_at} locale={locale} />}
                  title={tr(event.e.title, locale)} meta={<><bdi>{when(event.e.starts_at)}</bdi> · {event.e.is_online ? t.events.online : tr(event.e.location, locale)}</>} reason={say(event.why)}
                  foot={eventGoing?.show && (
                    <span className="mt-1.5 flex items-center gap-2" data-testid="home-going">
                      {eventGoing.faces.length > 0 && <GoingFaces people={eventGoing.faces.slice(0, 3)} more={0} locale={locale} size={24} />}
                      <span className="text-[13px] leading-5 text-ink-2" dir="auto">{fmt(guidance[locale].hub.going.count, { n: event.e.registered_count })}</span>
                    </span>
                  )} />
              ) : !soon && (
                /* No event scheduled: the question about the next topic lives on the Events tab */
                <WeekRow href={`${b}/events`} testid="home-events" label={H.kinds.event} icon={<IconDisc><CalendarDays className="h-5 w-5" aria-hidden /></IconDisc>} title={N.noEvents} />
              )}
              {ask && (
                <WeekRow href={`${b}/asks/${ask.a.id}`} testid="home-asks" tone={ask.a.kind === "ask" ? "sand" : "mint"}
                  label={[ask.a.kind === "ask" ? M.asks.asks : M.asks.offers, ask.a.author ? displayName(ask.a.author, locale).split(" ")[0] : E.noName, fmtRelative(ask.a.created_at, locale)].join(" · ")}
                  icon={<IconDisc tone={ask.a.kind === "ask" ? "sand" : "mint"}>{ask.a.kind === "ask" ? <HandHelping className="h-5 w-5" aria-hidden /> : <Handshake className="h-5 w-5" aria-hidden />}</IconDisc>}
                  title={ask.a.title} reason={ask.a.replies === 0 && ask.why.some((w) => w.key === "aHelp") ? R.firstReply : say(ask.why)} />
              )}
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-8 [&>*]:min-w-0">
          {/* A member who said "no" to job offers sees the new members first, then the jobs */}
          {notLooking ? <>{membersBlock}{jobsBlock}</> : <>{jobsBlock}{membersBlock}</>}

          <div className="lg:hidden" data-testid="home-post">{post(false)}</div>

          {askNewsWa && (
            <section className="rounded-[20px] border border-line bg-white p-4" data-testid="news-wa-ask" aria-labelledby="news-wa-title">
              <div className="flex items-start gap-3">
                <IconDisc tone="mint"><MessageCircle className="h-5 w-5" aria-hidden /></IconDisc>
                <div className="min-w-0">
                  <h2 id="news-wa-title" className="text-[16px] font-bold leading-6 text-ink">{H.newsWa.title}</h2>
                  <p className="mt-0.5 text-[14px] leading-6 text-ink-2">{H.newsWa.body}</p>
                </div>
              </div>
              <form action={answerNewsWhatsApp} className="mt-3 grid grid-cols-2 gap-2">
                <input type="hidden" name="locale" value={locale} />
                <button name="answer" value="yes" className="min-h-12 rounded-xl bg-navy px-2 text-[14px] font-bold leading-5 text-white hover:bg-navy/90 sm:text-[16px]" data-testid="news-wa-yes">{H.newsWa.yes}</button>
                <button name="answer" value="no" className="min-h-12 rounded-xl border border-line bg-white px-2 text-[14px] font-bold leading-5 text-navy hover:border-navy sm:text-[16px]" data-testid="news-wa-no">{H.newsWa.no}</button>
              </form>
            </section>
          )}

          {askCv && (
            <section className="rounded-[20px] border border-line bg-white p-4" data-testid="cv-share-ask" aria-labelledby="cv-share-title">
              <div className="flex items-start gap-3">
                <IconDisc tone="mint"><FileText className="h-5 w-5" aria-hidden /></IconDisc>
                <div className="min-w-0">
                  <h2 id="cv-share-title" className="text-[16px] font-bold leading-6 text-ink">{H.cvShare.title}</h2>
                  <p className="mt-0.5 text-[14px] leading-6 text-ink-2">{H.cvShare.body}</p>
                </div>
              </div>
              <form action={answerCvShare} className="mt-3 grid grid-cols-2 gap-2">
                <input type="hidden" name="locale" value={locale} />
                <button name="answer" value="yes" className="min-h-12 rounded-xl bg-navy px-2 text-[14px] font-bold leading-5 text-white hover:bg-navy/90 sm:text-[16px]" data-testid="cv-share-yes">{H.cvShare.yes}</button>
                <button name="answer" value="no" className="min-h-12 rounded-xl border border-line bg-white px-2 text-[14px] font-bold leading-5 text-navy hover:border-navy sm:text-[16px]" data-testid="cv-share-no">{H.cvShare.no}</button>
              </form>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/** An event the member registered for that starts within the next 48 hours (a server component renders per request). */
const isSoon = (iso: string) => { const d = Date.parse(iso) - Date.now(); return d > -3 * 3_600_000 && d < 48 * 3_600_000; };

function IconDisc({ children, tone = "sky" }: { children: React.ReactNode; tone?: "sky" | "sand" | "mint" }) {
  return <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${tone === "sand" ? "bg-steel/20 text-navy" : tone === "mint" ? "bg-mint-soft text-green-deep" : "bg-sky text-navy"}`}>{children}</span>;
}

function DateTile({ iso, locale }: { iso: string; locale: Locale }) {
  const d = fmtDayMonth(iso, locale);
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy text-center leading-none text-white" aria-hidden>
      <span><span className="block text-[16px] font-bold">{d.day}</span><span className="mt-0.5 block text-[12px] text-white/90">{d.month}</span></span>
    </span>
  );
}

/** One row of "This week for you": what kind of thing it is, its title, one line of detail and the reason it is here. */
function WeekRow({ href, testid, label, icon, title, meta, reason, tone, foot }: {
  href: string; testid: string; label: string; icon: React.ReactNode; title: string; meta?: React.ReactNode; reason?: string; tone?: "sand" | "mint";
  foot?: React.ReactNode;
}) {
  return (
    <Link href={href} className="row items-start py-4" data-testid={testid}>
      {icon}
      <span className="min-w-0 flex-1">
        <span className={`block text-[12px] font-bold leading-5 ${tone === "sand" ? "text-navy" : "text-ink-2"}`} dir="auto">{label}</span>
        <span className="line-clamp-2 text-[16px] font-bold leading-6 text-ink" dir="auto">{title}</span>
        {meta && <span className="line-clamp-2 text-[14px] leading-6 text-ink-2" dir="auto">{meta}</span>}
        {reason && <span className="mt-0.5 flex items-start gap-1 text-[14px] leading-6 text-green-deep" data-testid="why"><span className="line-clamp-2 min-w-0" dir="auto">{reason}</span></span>}
        {foot}
      </span>
      <Chevron />
    </Link>
  );
}
