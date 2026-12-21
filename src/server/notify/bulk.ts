import "server-only";
import { PRIVATE_TEMPLATES } from "@/lib/private-log";
import { dayHash } from "@/lib/insiders";
import guidance from "@/i18n/messages/guidance.json";
import { opportunitiesDict } from "@/i18n/member";
import { prefFit, prefsOf } from "@/lib/job-prefs";
import { recommendAsks, recommendJobs, recommendPeople, type Why } from "@/lib/recommend";
import { isLocale, type L10n, type Locale } from "@/i18n/config";
import { audienceFilter } from "@/lib/data/pg/map";
import { EMAIL_BULK_PER_MINUTE, SITE_URL, WHATSAPP_BULK_PER_MINUTE } from "@/lib/env";
import { fmtDateTime, toLocalInput } from "@/lib/format";
import { clip } from "@/lib/seo";
import { wants, type NotifyPrefs } from "@/lib/notify/prefs";
import { claimLease, releaseLease } from "@/server/cron";
import { withService } from "@/server/db";
import { isCampaignBatch } from "./campaign-rules";
import { digestEmpty, type DigestData, type DigestEvent, type DigestJob, type DigestPerson } from "./digest";
import { greetingName, notify, type Recipient } from "./index";
import { claimNextBulk, deliverClaimed, MIN_SEND_MS, skipClaimed, type PendingRow } from "./outbox";
import { TEMPLATE_CATEGORY, type TemplateKey } from "./templates";
import { notifyVars } from "./vars";

// Bulk notifications (docs/plans/M4.md decisions 10 to 12): the summary email (every two weeks since PLAN D93), broadcast enqueueing and the throttled
// bulk email lane of the outbox. Every recipient is enqueued through notify() with a once key (digest:<week>:<member>,
// broadcast:<id>:<member>) and a batch tag, so reruns and the outbox cron's resumeBulk never write anything twice, and
// batch rows wait for sendBulk instead of being flushed inline. All reads and writes use the service pool.

const log = (severity: "INFO" | "WARNING" | "ERROR", message: string, extra: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ severity, message, ...extra }));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const DAY_MS = 864e5;
/** Passes that ended with notify() errors before a digest run or broadcast is finalized anyway (review D1): each pass
 *  retries the failed members (their once keys rolled back); a member that keeps failing must not hold the run open. */
export const BULK_MAX_ERROR_PASSES = 5;

/** How often the summary goes out (PLAN D93, Mostafa 22 Nov 2026: "once every 2 weeks"). The Scheduler job still calls
 *  the route every Sunday; a run in the 13 days after a finished one is refused, and each one covers 14 days of news. */
export const DIGEST_EVERY_DAYS = 14;

/** The Asia/Jerusalem calendar date of an instant, YYYY-MM-DD (the digest week key). */
export function jerusalemDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

interface MemberRow {
  id: string; email: string | null; phone: string | null; locale: string | null; full_name_ar: string; full_name_en: string;
  company_id: string | null; notify_email: boolean; notify_whatsapp: boolean; notify_prefs: NotifyPrefs | null;
  // for the personal part (item 36)
  headline: string | null; company: string | null; sector: string | null; city: string | null; years_experience: number | null;
  interests: string[] | null; career_goals: string[] | null; current_interests: string[] | null; help_offers: string[] | null;
  expertise: string[] | null;
  open_to_mentoring: boolean | null; job_search: string | null; mentee_requested_at?: string | null; job_fields?: string[] | null; job_roles?: string[] | null;
  job_regions?: string[] | null; job_modes?: string[] | null; job_types?: string[] | null; job_manage?: string | null;
}
const MEMBER_COLS = "p.id, p.email, p.phone, p.locale, p.full_name_ar, p.full_name_en, p.company_id, p.notify_email, p.notify_whatsapp, p.notify_prefs, "
  + "p.headline, p.company, p.sector, p.sector_2, p.sector_3, p.city, p.years_experience, p.interests, p.career_goals, p.current_interests, p.help_offers, p.expertise, p.open_to_mentoring, p.job_search, p.mentee_requested_at, p.job_fields, p.job_roles, p.job_regions, p.job_modes, p.job_types, p.job_manage";

const localeOf = (m: Pick<MemberRow, "locale">): Locale => (isLocale(m.locale ?? "") ? (m.locale as Locale) : "ar");
/** The display name in the member's language (the person named in someone else's digest). */
const fullNameOf = (m: Pick<MemberRow, "locale" | "full_name_ar" | "full_name_en">) =>
  (localeOf(m) === "en" ? m.full_name_en || m.full_name_ar : m.full_name_ar || m.full_name_en) ?? "";

/** Same shape as memberRecipient, from a row loaded in bulk (greeted by the first name, MSG-15). SMS is never used
 *  for bulk mail. */
function recipientOf(m: MemberRow): Recipient {
  const locale = localeOf(m);
  return {
    memberId: m.id, email: m.email, phone: m.phone, locale,
    name: greetingName(fullNameOf(m)),
    emailOk: m.notify_email !== false, whatsappOk: m.notify_whatsapp !== false, smsOk: false, prefs: m.notify_prefs ?? null,
  };
}

/** The reason a person or a job is in the summary, in the reader's language (the same words as the home page). */
function whyText(locale: Locale, why: Why[]): string {
  const w = why[0];
  if (!w) return "";
  const text = (guidance[locale].rec.why as Record<string, string | undefined>)[w.key] ?? (opportunitiesDict[locale].fit as Record<string, string | undefined>)[w.key];
  // a function replacer: member text ("$&" in an expertise tag) is put in as it is
  return text ? text.replace("{x}", () => w.x ?? "") : "";
}

type EventRow = { id: string; title: L10n; description: L10n; location: L10n; is_online: boolean; cover_url: string | null; starts_at: Date; open: boolean }

export interface DigestResult { week: string; members: number; queued: number; skipped: number; errors: number; done: boolean; refused?: "recent" }

/**
 * The summary email (decision 10, Q33, spec 7.12; every two weeks and in sections since PLAN D93). Per active member
 * who gets it by email: requests waiting, one or two people, their next event (a reminder when registered, else an
 * invitation to the next open event), one question, up to 3 new jobs at followed companies or their own and up to 3
 * that fit. No email when there is nothing personal in it (no waiting request, job, person or question; MSG-10).
 * Idempotent per Jerusalem date (once keys); a run in the 13 days after a finished unforced one is refused unless
 * force (forced runs never refuse a later one, review D6); dry counts without writing; an unfinished run (budget
 * spent, or notify errors, review D1) is continued by resumeBulk. max: at most this many members queued in this call
 * (tests). The caller holds the "digest" lease.
 */
export async function sendWeeklyDigest(o: { now?: Date; budgetMs?: number; dry?: boolean; force?: boolean; max?: number } = {}): Promise<DigestResult> {
  const end = Date.now() + Math.max(0, o.budgetMs ?? 240_000);
  const firstNow = o.now ?? new Date();
  const week = jerusalemDate(firstNow);
  const out: DigestResult = { week, members: 0, queued: 0, skipped: 0, errors: 0, done: false };

  const run = (
    await withService((c) => c.query<{ started_at: Date; finished_at: Date | null }>("select started_at, finished_at from digest_runs where week = $1", [week]))
  ).rows[0];
  if (!run && !o.force) {
    const recent = (
      await withService((c) =>
        c.query("select week from digest_runs where finished_at is not null and not forced and week < $1::date and week > $1::date - $2::int limit 1", [week, DIGEST_EVERY_DAYS]),
      )
    ).rowCount;
    if (recent) return { ...out, refused: "recent" };
  }
  // Data are read as of the run's start, so a resumed run sends the same content; force reads current data (once keys
  // still keep every member to one digest per week key).
  const now = o.now ?? (o.force ? firstNow : (run?.started_at ?? firstNow));
  if (o.force && !o.dry) log("WARNING", "weekly digest forced", { week });
  if (!run && !o.dry) {
    await withService((c) =>
      c.query("insert into digest_runs (week, started_at, forced) values ($1, $2, $3) on conflict (week) do nothing", [week, now, !!o.force]),
    );
  }
  const since = new Date(now.getTime() - DIGEST_EVERY_DAYS * DAY_MS);

  const data = await withService(async (c) => {
    const q = <T extends Record<string, unknown>>(sql: string, p: unknown[] = []) => c.query<T>(sql, p).then((r) => r.rows);
    const members = await q<MemberRow & Record<string, unknown>>(`select ${MEMBER_COLS} from profiles p where p.status = 'active' and p.email is not null order by p.id`);
    const prefix = `digest:${week}:`;
    return {
      members,
      follows: await q<{ member_id: string; company_id: string }>("select member_id, company_id from company_follows"),
      jobs: await q<{ id: string; title: string; company: string; company_id: string; description: string; is_managerial: boolean;
        location: string | null; city: string | null; work_mode: string | null; job_type: string | null; source: string | null }>(
        `select id, title, company, company_id, description, is_managerial, location, city, work_mode::text, job_type::text, source from jobs
          where is_open and not archived and expires_at > $1 and company_id is not null and created_at > $2 and created_at <= $1
          order by created_at desc, id limit 2000`,
        [now, since],
      ),
      refs: await q<{ id: string; n: number }>("select insider_id as id, count(*)::int as n from referral_requests where status = 'pending' and insider_id is not null group by insider_id"),
      chats: await q<{ id: string; n: number }>("select recipient_id as id, count(*)::int as n from connections where status = 'pending' group by recipient_id"),
      asks: await q<{ id: string; member_id: string; kind: "ask" | "offer"; title: string; body: string | null; tags: string[] | null }>(
        `select a.id, a.member_id, a.kind, a.title, a.body, a.tags from asks a
          where a.status = 'open' and a.kind = 'ask' and a.created_at > $1 and a.created_at <= $2
            and exists (select 1 from profiles p where p.id = a.member_id and p.status = 'active')`,
        [since, now],
      ),
      // The coming events: the first one open to everyone is the invitation (never an event of a closed group: it is
      // for that group's members only, migration 0014); a member's own next registration is their reminder.
      events: await q<EventRow>(
        `select e.id, e.title, e.description, e.location, e.is_online, e.cover_url, e.starts_at,
                not exists (select 1 from programs g where g.id = e.program_id and g.is_group and g.group_closed) as open
           from events e where e.status = 'published' and e.starts_at > $1 order by e.starts_at limit 200`, [now]),
      // who already talks to whom (a pending or accepted تشبيك): never suggested again as "someone to meet"
      links: await q<{ a: string; b: string }>("select requester_id as a, recipient_id as b from connections where status in ('pending', 'accepted')"),
      regs: await q<{ member_id: string; event_id: string; status: "registered" | "waitlist" }>(
        `select r.member_id, r.event_id, r.status from registrations r join events e on e.id = r.event_id
          where r.status in ('registered', 'waitlist') and e.status = 'published' and e.starts_at > $1`, [now]),
      // closed groups: their tag (lower case) and who is in them, so a member's email never counts or names a post
      // of a closed group they are not in (migration 0014)
      closed: await q<{ tag: string; members: string[] }>(
        `select lower(public.group_tag(g.title, g.slug)) as tag,
                array(select gm.member_id::text from group_members gm where gm.program_id = g.id) as members
           from programs g where g.is_group and g.group_closed`),
      // Equality on the primary key (review D9a): a LIKE prefix cannot use the index under a non-C collation.
      done: new Set(
        (await q<{ key: string }>("select key from notify_once where key = any($1::text[])", [members.map((m) => prefix + m.id)])).map((r) => r.key.slice(prefix.length)),
      ),
    };
  });

  const eligible = data.members.filter((m) => m.notify_email !== false && wants(m.notify_prefs, "digest", "email"));
  out.members = eligible.length;
  const followsOf = new Map<string, Set<string>>();
  for (const f of data.follows) (followsOf.get(f.member_id) ?? followsOf.set(f.member_id, new Set()).get(f.member_id)!).add(f.company_id);
  const refs = new Map(data.refs.map((r) => [r.id, r.n]));
  const chats = new Map(data.chats.map((r) => [r.id, r.n]));

  const regsOf = new Map<string, Map<string, "registered" | "waitlist">>();
  for (const r of data.regs) (regsOf.get(r.member_id) ?? regsOf.set(r.member_id, new Map()).get(r.member_id)!).set(r.event_id, r.status);
  const linked = new Map<string, Set<string>>();
  for (const { a, b } of data.links) {
    (linked.get(a) ?? linked.set(a, new Set()).get(a)!).add(b);
    (linked.get(b) ?? linked.set(b, new Set()).get(b)!).add(a);
  }
  const site = SITE_URL.replace(/\/$/, "");

  let finished = true;
  for (const m of eligible) {
    if (data.done.has(m.id)) continue;
    const mine = new Set(followsOf.get(m.id) ?? []);
    if (m.company_id) mine.add(m.company_id);
    // "No" to job offers hides jobs on the home page, and here too (13 Nov 2026)
    const locale = localeOf(m);
    const T = notifyVars[locale].digest;
    // A job the member's work preferences rule out (PLAN D95: region, work mode, job type, managing people) is left out
    const prefs = prefsOf(m);
    const jobs: DigestJob[] = m.job_search === "no" ? [] : data.jobs.filter((j) => mine.has(j.company_id) && prefFit(j, prefs) !== "miss").slice(0, 3).map((j) => ({ id: j.id, title: j.title, company: j.company, why: T.jobFollowed }));
    // The personal part (UX review 13 Nov 2026, item 36): new jobs that fit the profile, people, one question
    // The fields and roles the member is looking for lead, as on the home page and Jobs (PLAN D91)
    const viewer = { ...m, interests: m.interests ?? [], career_goals: m.career_goals ?? [], current_interests: m.current_interests ?? [], job_fields: m.job_fields ?? [], job_roles: m.job_roles ?? [] };
    const shownJobs = new Set(jobs.map((j) => j.id));
    const fitJobs: DigestJob[] = m.job_search === "no" ? [] : recommendJobs(data.jobs.map((j) => ({ ...j, insiders_count: 0 })), viewer, [...mine], { limit: 3, matchedOnly: true })
      .filter((r) => !shownJobs.has(r.j.id)).map((r) => ({ id: r.j.id, title: r.j.title, company: r.j.company, why: whyText(locale, r.why) }));
    // One or two people (PLAN D93): the best fit, then the next one who is there for a different reason, so the two
    // cards do not say the same thing twice.
    const fits = recommendPeople(data.members.filter((p) => p.id !== m.id && !linked.get(m.id)?.has(p.id)), viewer, [...mine], { limit: 6, rotate: (id) => dayHash(`${week}|${m.id}|${id}`) }).filter((r) => r.why.length);
    const picked = fits.slice(0, 1);
    const second = fits.slice(1).find((r) => r.why[0].key !== picked[0]?.why[0].key);
    if (second) picked.push(second);
    const people: DigestPerson[] = picked.map((r) => ({
      id: r.m.id, name: fullNameOf(r.m), sub: [r.m.headline, r.m.company].map((x) => x?.trim()).filter(Boolean).join(" · "), why: whyText(locale, r.why),
    }));
    const hidden = new Set(data.closed.filter((g) => !g.members.includes(m.id)).map((g) => g.tag));
    const asks = hidden.size ? data.asks.filter((a) => a.member_id === m.id || !(a.tags ?? []).some((t) => hidden.has(t.toLowerCase()))) : data.asks;
    const bestPost = recommendAsks(asks, { ...viewer, help_offers: m.help_offers ?? [] }, m.id, { limit: 1 })[0];
    const post = bestPost && bestPost.why.length ? { id: bestPost.a.id, title: bestPost.a.title } : null;
    const waiting = (refs.get(m.id) ?? 0) + (chats.get(m.id) ?? 0);
    // The event (PLAN D93): the member's own next event as a reminder, or the next open event as an invitation
    const myRegs = regsOf.get(m.id);
    const ev = data.events.find((e) => myRegs?.get(e.id) === "registered") ?? data.events.find((e) => e.open);
    const event: DigestEvent | null = ev
      ? {
          id: ev.id, title: ev.title?.[locale] || ev.title?.ar || "",
          when: fmtDateTime(new Date(ev.starts_at).toISOString(), locale),
          where: ev.is_online ? notifyVars[locale].online : (ev.location?.[locale] || ev.location?.ar || ""),
          about: clip(ev.description?.[locale] || ev.description?.ar || "", 220),
          image: ev.cover_url?.startsWith(`/api/media/event/${ev.id}/`) ? `${site}/api/media/event-og/${ev.id}.jpg` : null,
          state: myRegs?.get(ev.id) ?? "none",
        }
      : null;
    const digest: DigestData = { waiting, jobs, event, fitJobs, people, post };
    // New posts by others and the event alone never make an email (MSG-10): nothing personal, no email
    if (digestEmpty(digest)) {
      out.skipped++;
      continue;
    }
    if (Date.now() >= end || (o.max !== undefined && out.queued >= o.max)) {
      finished = false;
      break;
    }
    if (o.dry) {
      out.queued++;
      continue;
    }
    const to = { ...recipientOf(m), phone: null };
    const res = await notify("weekly_digest", to, {}, { once: `digest:${week}:${m.id}`, batch: `digest:${week}`, digest });
    if (res === "queued") out.queued++;
    else if (res === "skipped") out.skipped++;
    else if (res === "error") out.errors++; // no once key was written: the next pass retries this member
  }
  out.done = finished;
  if (!o.dry) {
    // A pass with errors leaves the run open (review D1) until BULK_MAX_ERROR_PASSES such passes.
    const row = (
      await withService((c) =>
        c.query<{ done: boolean; error_passes: number }>(
          `update digest_runs set members = $2, queued = queued + $3, error_passes = error_passes + $5,
                  finished_at = case when $4 and ($5 = 0 or error_passes + $5 >= $6) then coalesce(finished_at, now()) else finished_at end
            where week = $1
            returning finished_at is not null as done, error_passes`,
          [week, out.members, out.queued, finished, out.errors ? 1 : 0, BULK_MAX_ERROR_PASSES],
        ),
      )
    ).rows[0];
    out.done = finished && (row?.done ?? false);
    if (out.errors && out.done) log("ERROR", "weekly digest finalized with members left out", { week, errors: out.errors, passes: row?.error_passes });
  }
  log("INFO", "weekly digest", { ...out, dry: !!o.dry });
  return out;
}

/**
 * Enqueues a broadcast to every active member of its audience who has no once key yet (decision 11): in-app always,
 * email unless unticked (member's news choice applies inside notify), WhatsApp only when ticked (bulk WhatsApp lane, M5 decision 7),
 * never SMS. Status becomes enqueued when every recipient is done (a pass with notify errors leaves it queued for the
 * next resume, up to BULK_MAX_ERROR_PASSES such passes; review D1). One caller at a time per broadcast: the lease
 * broadcast:<id> (review D4); a call that cannot take it does nothing. max: at most this many queued in this call (tests).
 */
export async function enqueueBroadcast(id: string, budgetMs = 15_000, o: { max?: number } = {}): Promise<{ queued: number; done: boolean }> {
  const end = Date.now() + Math.max(0, budgetMs);
  const lease = `broadcast:${id}`;
  const holder = await claimLease(lease, Math.ceil(Math.max(0, budgetMs) / 1000) + 60);
  if (!holder) return { queued: 0, done: false };
  try {
    const b = (
      await withService((c) =>
        c.query<{ title: L10n; body: L10n; channels: string[]; audience: string; link: string | null; status: string }>(
          "select title, body, channels, audience, link, status from broadcasts where id::text = $1",
          [id],
        ),
      )
    ).rows[0];
    if (!b || b.status === "enqueued") return { queued: 0, done: true };
    const f = audienceFilter(b.audience, 2);
    const members = (
      await withService((c) =>
        c.query<MemberRow>(
          `select ${MEMBER_COLS} from profiles p
            where p.status = 'active' and ${f.sql}
              and not exists (select 1 from notify_once n where n.key = 'broadcast:' || $1 || ':' || p.id)
            order by p.id`,
          f.val === null ? [id] : [id, f.val],
        ),
      )
    ).rows;
    const email = b.channels.includes("email");
    const whatsapp = b.channels.includes("whatsapp");
    const vars = { title: b.title?.en || b.title?.ar || "", message: b.body?.en || b.body?.ar || "" };
    let queued = 0;
    let errors = 0;
    let done = true;
    for (const m of members) {
      if (Date.now() >= end || (o.max !== undefined && queued >= o.max)) {
        done = false;
        break;
      }
      const r = recipientOf(m);
      const res = await notify("broadcast", { ...r, email: email ? r.email : null, phone: whatsapp ? r.phone : null }, vars, {
        once: `broadcast:${id}:${m.id}`, batch: `broadcast:${id}`, ctaPath: b.link ?? "/app",
      });
      if (res === "queued") queued++;
      else if (res === "error") errors++; // no once key was written: the next pass retries this member
    }
    const finished = done;
    const row = (
      await withService((c) =>
        c.query<{ done: boolean; error_passes: number }>(
          `update broadcasts set enqueued = enqueued + $2, error_passes = error_passes + $4,
                  status = case when $3 and ($4 = 0 or error_passes + $4 >= $5) then 'enqueued' else status end,
                  enqueued_at = case when $3 and ($4 = 0 or error_passes + $4 >= $5) then coalesce(enqueued_at, now()) else enqueued_at end
            where id::text = $1
            returning status = 'enqueued' as done, error_passes`,
          [id, queued, done, errors ? 1 : 0, BULK_MAX_ERROR_PASSES],
        ),
      )
    ).rows[0];
    done = finished && (row?.done ?? false);
    if (errors && done) log("ERROR", "broadcast finalized with members left out", { id, errors, passes: row?.error_passes });
    log("INFO", "broadcast enqueue", { id, queued, errors, done });
    return { queued, done };
  } catch (e) {
    log("ERROR", "broadcast enqueue failed", { id, error: errMsg(e) });
    return { queued: 0, done: false };
  } finally {
    await releaseLease(lease, holder);
  }
}

/**
 * Continues an unfinished digest run (started in the last 24 h) under the "digest" lease, so it never runs beside
 * /api/cron/digest (review D4), and queued broadcasts (each under its own lease inside enqueueBroadcast).
 */
export async function resumeBulk(budgetMs = 15_000): Promise<{ digest: number; broadcasts: number }> {
  const end = Date.now() + Math.max(0, budgetMs);
  const out = { digest: 0, broadcasts: 0 };
  try {
    const runs = (
      await withService((c) =>
        c.query<{ started_at: Date }>("select started_at from digest_runs where finished_at is null and started_at > now() - interval '24 hours' order by week"),
      )
    ).rows;
    if (runs.length) {
      const holder = await claimLease("digest", Math.ceil(Math.max(0, budgetMs) / 1000) + 60);
      if (holder) {
        try {
          for (const r of runs) {
            if (Date.now() >= end) return out;
            out.digest += (await sendWeeklyDigest({ now: r.started_at, budgetMs: end - Date.now() })).queued;
          }
        } finally {
          await releaseLease("digest", holder);
        }
      }
    }
    const queued = (await withService((c) => c.query<{ id: string }>("select id from broadcasts where status = 'queued' order by created_at, id"))).rows;
    for (const b of queued) {
      if (Date.now() >= end) return out;
      out.broadcasts += (await enqueueBroadcast(b.id, end - Date.now())).queued;
    }
  } catch (e) {
    log("ERROR", "resumeBulk failed", { error: errMsg(e) });
  }
  return out;
}

/**
 * Whether a claimed bulk row may still go out (review D3): its member still exists (message_log.member_id is set null
 * when a member is deleted, and every digest or broadcast row has one), is active, keeps the email master switch on
 * and still wants the template's category by email (an unsubscribe link turns that off).
 */
async function stillWanted(row: PendingRow): Promise<boolean> {
  if (!row.member_id) return false;
  const p = (
    await withService((c) =>
      c.query<{ status: string; notify_email: boolean; notify_prefs: NotifyPrefs | null }>(
        "select status, notify_email, notify_prefs from profiles where id = $1", [row.member_id],
      ),
    )
  ).rows[0];
  if (!p || p.status !== "active" || p.notify_email === false) return false;
  const cat = TEMPLATE_CATEGORY[row.template as TemplateKey];
  return cat ? wants(p.notify_prefs, cat, "email") : true;
}

/** Bulk WhatsApp rows wait between these Asia/Jerusalem hours (docs/plans/M5.md decision 7; transactional rows never). */
export const WHATSAPP_NIGHT = { from: 22, to: 8 } as const;

/** True between 22:00 and 08:00 Asia/Jerusalem. */
export function inWhatsAppNight(now: Date): boolean {
  const hour = Number(toLocalInput(now.toISOString()).slice(11, 13));
  return hour >= WHATSAPP_NIGHT.from || hour < WHATSAPP_NIGHT.to;
}

const LANES = {
  email: { lease: "outbox-bulk", provider: "graph", perMinute: EMAIL_BULK_PER_MINUTE },
  whatsapp: { lease: "outbox-bulk-whatsapp", provider: "meta", perMinute: WHATSAPP_BULK_PER_MINUTE },
} as const;

/**
 * Sends due bulk rows of one channel, oldest first, under the lane's lease (holder token, lesson b): email
 * (docs/plans/M4.md decision 12, lease outbox-bulk) or WhatsApp (M5 decision 7, lease outbox-bulk-whatsapp). Budget:
 * perMinute minus the provider's real sends of the last 60 s (any row, so inline transactional sends keep headroom);
 * simulated and skipped rows do not count. Stops at the first throttle. No send starts with less than MIN_SEND_MS left
 * (lesson c); a WhatsApp send that has started still gets FINAL_SEND_TIMEOUT_MS (outbox.ts), so a run may end a few
 * seconds past its budget, inside the lane's lease. Email rows whose recipient is no longer eligible are skipped here (review D3); WhatsApp rows are
 * re-checked in deliverClaimed (decision 6) and must belong to a member, except phone-list campaign rows (batch
 * campaign:<id>, src/server/notify/campaign.ts). Bulk WhatsApp waits between 22:00 and 08:00
 * Asia/Jerusalem (held: true). SMS is never used for bulk.
 */
export async function sendBulk(
  o: { channel?: "email" | "whatsapp"; perMinute?: number; budgetMs?: number; now?: Date } = {},
): Promise<{ sent: number; failed: number; throttled: boolean; held?: boolean }> {
  const channel = o.channel ?? "email";
  if (channel !== "email" && channel !== "whatsapp") throw new Error(`unknown bulk channel ${String(channel)}`); // lesson k
  const lane = LANES[channel];
  const out: { sent: number; failed: number; throttled: boolean; held?: boolean } = { sent: 0, failed: 0, throttled: false };
  if (channel === "whatsapp") {
    out.held = inWhatsAppNight(o.now ?? new Date());
    if (out.held) return out;
  }
  const holder = await claimLease(lane.lease, 55);
  if (!holder) return out;
  try {
    const end = Date.now() + Math.max(0, o.budgetMs ?? 35_000);
    const recent = (
      await withService((c) =>
        c.query<{ n: number }>("select count(*)::int as n from message_log where provider = $1 and sent_at > now() - interval '60 seconds'", [lane.provider]),
      )
    ).rows[0].n;
    let real = Math.max(0, (o.perMinute ?? lane.perMinute) - recent);
    while (real > 0 && end - Date.now() >= MIN_SEND_MS) {
      const row = await claimNextBulk(channel);
      if (!row) break;
      if (channel === "email" ? !(await stillWanted(row)) : !row.member_id && !isCampaignBatch(row.batch)) {
        await skipClaimed(row, "recipient no longer eligible");
        continue;
      }
      const r = await deliverClaimed(row, Math.min(10_000, Math.max(MIN_SEND_MS, end - Date.now())));
      if (r !== "simulated" && r !== "skipped") real--; // every real provider call counts against the minute
      if (r === "sent" || r === "simulated") out.sent++;
      else if (r === "throttled") {
        out.throttled = true;
        break;
      } else if (r !== "skipped") out.failed++;
    }
  } catch (e) {
    log("ERROR", "sendBulk failed", { channel, error: errMsg(e) });
  } finally {
    await releaseLease(lane.lease, holder);
  }
  return out;
}

/** AI reservations older than this never settled (the longest call is 90 s): the instance died or the settle failed. */
export const AI_STALE_MIN = 15;

/** Outbox cron housekeeping (docs/plans/M5.md decisions 8, 9 and 11): phone_verifications one day after expiry,
 *  webhook_events after 30 days, and AI reservations still open after AI_STALE_MIN minutes closed as failed at their
 *  reserved amount (the month spend stays conservative; the member's daily count gets the call back). Security review
 *  11 Nov: rate_limits rows (keys carry emails and IP addresses) after 31 days, longer than the longest window (the
 *  30-day admin test-send nonce; keep windows at 30 days or less), and login_codes (with the IP) a day after expiry.
 *  Never throws. */
/** PLAN D120 (Mostafa, 9 Dec 2026, Fadi's review: "12 months, auto-delete"): rejected applications (from the decision),
 *  finished send-log rows with their open and click data, and WhatsApp inbox messages are deleted after this many
 *  months. The privacy policy states it; change both together. */
export const RETENTION_MONTHS = 12;

export async function cleanupM5(): Promise<{ verifications: number; webhookEvents: number; staleAi: number; rateLimits: number; loginCodes: number; privateText: number; rejected: number; sendLog: number; waInbox: number; preapproved: number }> {
  try {
    return await withService(async (c) => ({
      verifications: (await c.query("delete from phone_verifications where expires_at < now() - interval '1 day'")).rowCount ?? 0,
      webhookEvents: (await c.query("delete from webhook_events where received_at < now() - interval '30 days'")).rowCount ?? 0,
      staleAi: (await c.query(
        `update ai_calls set status = 'failed', cost_usd = reserved_usd, error = 'stale', finished_at = now()
          where status = 'reserved' and created_at < now() - make_interval(mins => $1)`,
        [AI_STALE_MIN],
      )).rowCount ?? 0,
      rateLimits: (await c.query("delete from rate_limits where window_start < now() - interval '31 days'")).rowCount ?? 0,
      loginCodes: (await c.query("delete from login_codes where expires_at < now() - interval '1 day'")).rowCount ?? 0,
      // SEC-05 (review 16 Nov 2026): what one member wrote to another stays in the send log for 7 days after the send
      // (delivery questions), then only channel, template, recipient and delivery remain. Admin never shows it.
      privateText: (await c.query(
        `update message_log set subject = null, body = null, html = null
          where template = any($1::text[]) and status <> 'pending' and body is not null and created_at < now() - interval '7 days'`,
        [PRIVATE_TEMPLATES],
      )).rowCount ?? 0,
      // Retention (PLAN D120): a pending row is still owed a send, so only finished rows go
      rejected: (await c.query(
        "delete from applications where status = 'rejected' and coalesce(reviewed_at, created_at) < now() - make_interval(months => $1)",
        [RETENTION_MONTHS],
      )).rowCount ?? 0,
      sendLog: (await c.query(
        "delete from message_log where status <> 'pending' and created_at < now() - make_interval(months => $1)",
        [RETENTION_MONTHS],
      )).rowCount ?? 0,
      waInbox: (await c.query("delete from wa_messages where created_at < now() - make_interval(months => $1)", [RETENTION_MONTHS])).rowCount ?? 0,
      // PLAN D123: the auto-accept list keeps an invited contact 30 days
      preapproved: (await c.query("delete from preapproved_contacts where expires_at < now()")).rowCount ?? 0,
    }));
  } catch (e) {
    log("ERROR", "cleanupM5 failed", { error: errMsg(e) });
    return { verifications: 0, webhookEvents: 0, staleAi: 0, rateLimits: 0, loginCodes: 0, privateText: 0, rejected: 0, sendLog: 0, waInbox: 0, preapproved: 0 };
  }
}
