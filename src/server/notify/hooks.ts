import "server-only";
import { isLocale, type L10n, type Locale } from "@/i18n/config";
import { count } from "@/i18n/count";
import type { ApplicationInput, ContactInput } from "@/lib/data/repo";
import { displayName, fmtDate } from "@/lib/format";
import type { Application, ApplicationStatus, ContactMessage } from "@/lib/types";
import { hit } from "@/server/auth/rate-limit";
import { withService } from "@/server/db";
import { greetingName, memberRecipient, notify, notifyAdmins, type Recipient, type Vars } from "./index";
import type { DigestData } from "./digest";
import type { TemplateKey } from "./templates";
import { notifyVars } from "./vars";

// Domain notification hooks (docs/plans/M2.md section 2; reference lib/notify/hooks.ts). Like notify(), none of them
// throws into a user flow. Applicants have no verified phone yet, so SMS stays off for them.

const localeOf = (l: string | null | undefined): Locale => (isLocale(l) ? l : "ar");

function applicant(a: { email: string; phone: string; full_name: string; locale?: string | null; whatsapp_opt_in?: boolean }): Recipient {
  return { email: a.email, phone: a.phone, name: greetingName(a.full_name), locale: localeOf(a.locale), whatsappOk: a.whatsapp_opt_in !== false, smsOk: false };
}

/** How often the admins hear of new applications (28 Nov 2026: one email per application was hundreds on a launch day). */
const ADMIN_APPLICATION_ALERT = { hits: 1, windowSec: 60 * 60 };

/** admin_new_application to admins, at most once an hour, with the number waiting and the latest applicant. */
async function alertAdminsOfApplication(a: ApplicationInput): Promise<void> {
  // A counter error must not silence the alert
  if (!(await hit("admin:new-application", ADMIN_APPLICATION_ALERT.hits, ADMIN_APPLICATION_ALERT.windowSec).catch(() => true))) return;
  const pending = (await withService((c) => c.query<{ n: number }>("select count(*)::int as n from applications where status = 'pending'")).catch(() => null))?.rows[0]?.n ?? 1;
  await notifyAdmins("admin_new_application", {
    pending, applicant: a.full_name, headline: a.headline, company: a.company || "-", years: a.years_experience, email: a.email, phone: a.phone,
  });
}

/** application_received to the applicant; admin_new_application to admins (at most once an hour). */
export async function onApplicationSubmitted(a: ApplicationInput): Promise<void> {
  await Promise.allSettled([notify("application_received", applicant(a)), alertAdminsOfApplication(a)]);
}

/** application_approved or application_rejected ({reason}). */
export async function onApplicationReviewed(app: Application, status: ApplicationStatus, reason: string | null): Promise<void> {
  if (!app || (status !== "approved" && status !== "rejected")) return;
  const to = applicant(app as Application & { whatsapp_opt_in?: boolean });
  if (status === "approved") await notify("application_approved", to);
  else await notify("application_rejected", to, { reason: reason ?? "" });
}

/** The key that makes a rejection notice go out once per decision: the application and the time its notice was due. */
const REJECT_KEY = "'reject:' || a.id || ':' || extract(epoch from a.reject_notify_at)::bigint::text";
/** A rejection whose notice may go out now: still rejected, due, not sent yet, not older than fourteen days, and the
 *  person has neither applied again since nor become a member (a welcome followed by an old rejection, review of D110). */
const REJECT_DUE = `a.status = 'rejected' and a.reject_notify_at <= $1::timestamptz and a.reject_notify_at > $1::timestamptz - interval '14 days'
            and not exists (select 1 from notify_once o where o.key = ${REJECT_KEY})
            and not exists (select 1 from applications b where lower(b.email) = lower(a.email) and b.id <> a.id and b.created_at > a.created_at)
            and not exists (select 1 from profiles p where lower(p.email) = lower(a.email) and p.status = 'active')`;

/**
 * The rejection notices that are due (PLAN D110, Mostafa 2 Dec 2026: "Rejection sent a day after"). Once per decision:
 * the key carries the due time, so an application rejected, reopened and rejected again is told again, and a second
 * run of the job is not. Each row is read again right before its message, so a decision the admin changed while the
 * job was working through the list is respected.
 */
export async function sendDueRejections(now: Date = new Date()): Promise<{ sent: number }> {
  const ids = (await withService((db) => db.query<{ id: string }>(`select a.id from applications a where ${REJECT_DUE} order by a.reject_notify_at limit 100`, [now]))).rows;
  let sent = 0;
  for (const { id } of ids) {
    try {
      const a = (
        await withService((db) => db.query<Application & { once: string }>(`select a.*, ${REJECT_KEY} as once from applications a where a.id = $2 and ${REJECT_DUE}`, [now, id]))
      ).rows[0];
      if (!a) continue;
      const res = await notify("application_rejected", applicant(a as Application & { whatsapp_opt_in?: boolean }), { reason: a.reject_reason ?? "" }, { once: a.once });
      if (res === "queued") sent++;
    } catch (e) {
      logHookError("sendDueRejections", e);
    }
  }
  return { sent };
}

/** Whether the notice of this rejection went out (the admin page says "went out on" only then). */
export async function rejectionNoticeSent(id: string): Promise<boolean> {
  return !!(await withService((db) => db.query(`select 1 from applications a join notify_once o on o.key = ${REJECT_KEY} where a.id = $1`, [id]))).rowCount;
}

/**
 * account_opened_by_phone (PLAN D115, security review of D114): the account was opened for the first time with the
 * code sent to the phone number, so the email on it was never proven to be this person's. A short notice goes to that
 * address, by email only (never to the phone, which is the thing in question), once per account, and to members with
 * email switched off too. Only the last four digits of the number are named.
 */
export async function onAccountOpenedByPhone(memberId: string, e164: string): Promise<void> {
  try {
    const to = await memberRecipient(memberId);
    if (!to) return;
    // Queued, not sent inline: the sign-in does not wait for the mail provider (the outbox job sends it within minutes)
    await notify("account_opened_by_phone", to, { digits: e164.slice(-4) }, { once: `openphone:${memberId}`, defer: true });
  } catch (e) {
    logHookError("onAccountOpenedByPhone", e);
  }
}

/**
 * account_deletion_requested: a member asked to delete the account (PLAN D97; audit 22 Nov 2026, U2: the page said so and
 * nothing reached the inbox, so a request made from someone's open session went unseen). Email only, never capped; the
 * date is the day the settings page shows, 30 days after the request, in the member's language.
 */
export async function onAccountDeletionRequested(memberId: string): Promise<void> {
  try {
    const to = await memberRecipient(memberId);
    if (!to) return;
    // The request's own time: the date matches the settings page, and the once key holds two presses at once to one email
    const at = (await withService((c) => c.query<{ at: Date | null }>("select deletion_requested_at as at from profiles where id = $1", [memberId]))).rows[0]?.at;
    if (!at) return;
    await notify("account_deletion_requested", to, { date: fmtDate(new Date(at.getTime() + 30 * 86_400_000).toISOString(), to.locale) }, { once: `deletion:${memberId}:${at.toISOString()}` });
  } catch (e) {
    logHookError("onAccountDeletionRequested", e);
  }
}

/** contact_received to the sender (unless autoReply is false: rate-limited, review R12); admin_new_contact to admins
 *  (unless adminAlert is false: past the overall day cap, security review 11 Nov). */
export async function onContact(m: ContactInput, opts: { autoReply?: boolean; adminAlert?: boolean } = {}): Promise<void> {
  await Promise.allSettled([
    opts.autoReply === false ? Promise.resolve() : notify("contact_received", { email: m.email, name: greetingName(m.name), locale: localeOf(m.locale) }),
    opts.adminAlert === false
      ? Promise.resolve()
      : notifyAdmins("admin_new_contact", { from: m.name, email: m.email, phone: m.phone || "-", subject: m.subject || "-", message: m.message }, { replyTo: m.email }),
  ]);
}

/** contact_reply: the admin's answer in the chosen language. */
export async function sendContactReply(m: ContactMessage, body: string, locale: Locale): Promise<void> {
  await notify("contact_reply", { email: m.email, name: greetingName(m.name), locale: localeOf(locale) }, { message: body });
}

/** Sample vars as in the reference sendTestEmail (admin "send a test"). Email only: no phone, no member. */
export async function sendTestNotification(key: TemplateKey, to: string, locale: Locale, name: string): Promise<void> {
  await notify(key, { email: to, name, locale: localeOf(locale) }, {
    reason: "Example reason", from: "Lina Mansour", message: "Example message", job: "Product Manager", event: "Mashbak meetup",
    when: "Thursday 18:00", where: "Haifa", soon: "tomorrow", title: "Example", applicant: "Example applicant", headline: "Engineer",
    company: "Example", years: 5, email: to, phone: "+972500000000", subject: "Example", status: "Example status", digest: "Example digest",
    jobId: "example", eventId: "example", askId: "example", fromId: "example", seat: "Example seat line", date: "22 December 2026",
  }, key === "weekly_digest" ? { digest: SAMPLE_DIGEST } : {});
}
/** The summary email's test shows its sections (and an edited template around them), with example content. */
const SAMPLE_DIGEST: DigestData = {
  waiting: 1,
  people: [{ id: "", name: "Lina Mansour", sub: "Product Manager · Example", why: "Example reason" }],
  event: { title: "Mashbak meetup", when: "Thursday 18:00", where: "Haifa", about: "Example description of the event.", state: "none" },
  fitJobs: [{ title: "Product Manager", company: "Example", why: "Example reason" }], jobs: [],
  post: { title: "Example question from the community" },
};

// Member hooks (docs/plans/M3.md section 2, decisions 7 and 8; reference lib/notify/hooks.ts). Server actions call
// them after the repo write commits. They read the rows through the service pool by id (the viewer's transaction is
// over, and the recipient's own profile is not readable by the sender), resolve each recipient with memberRecipient
// (locale, channels, preferences) and send through notify(). Like every hook they never throw.

const logHookError = (hook: string, e: unknown) =>
  console.error(JSON.stringify({ severity: "ERROR", message: `${hook} failed`, error: e instanceof Error ? e.message : String(e) }));

type Names = { full_name_ar: string; full_name_en: string };
async function namesOf(id: string | null): Promise<Names | null> {
  if (!id) return null;
  return (await withService((c) => c.query<Names>("select full_name_ar, full_name_en from profiles where id = $1", [id]))).rows[0] ?? null;
}
const nameIn = (p: Names | null, l: Locale) => (p ? displayName(p, l) : "");

export interface EventRow { id: string; title: L10n; location: L10n; is_online: boolean; online_url?: string | null; starts_at: Date }
export async function eventRow(id: string): Promise<EventRow | null> {
  return (
    await withService((c) => c.query<EventRow>("select id, title, location, is_online, online_url, starts_at from events where id = $1", [id]))
  ).rows[0] ?? null;
}
/**
 * {event, when, where, eventId} in the recipient's language: Asia/Jerusalem date with weekday and time. joinLink: for
 * members who hold a seat (reminders, a changed event), an online event's place carries its link (MSG-24); the link is
 * never in messages to anyone else.
 */
export function eventVars(e: EventRow, l: Locale, o: { joinLink?: boolean } = {}): Vars {
  const iso = new Date(e.starts_at).toISOString();
  const online = o.joinLink && e.online_url ? `${notifyVars[l].online}${l === "ar" ? "،" : ","} ${e.online_url}` : notifyVars[l].online;
  return {
    event: e.title?.[l] || e.title?.ar || "",
    when: fmtDate(iso, l, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false }),
    where: e.is_online ? online : e.location?.[l] || e.location?.ar || "",
    eventId: e.id,
  };
}

/** connection_request to toId. */
export async function onConnectionRequested(fromId: string, toId: string, message: string): Promise<void> {
  try {
    const to = await memberRecipient(toId);
    if (!to) return;
    const from = await namesOf(fromId);
    await notify("connection_request", to, { from: nameIn(from, to.locale), message, fromId });
  } catch (e) {
    logHookError("onConnectionRequested", e);
  }
}

/**
 * Two messages about a request nobody answered (the reminders cron calls this every 15 minutes): after three days one
 * reminder to the member who was asked, after seven days one note to the member who asked.
 * One reminder for a chat or referral request that has waited three days for an answer (member experience review,
 * 13 Nov 2026: a returning member did not notice two requests). Once per request (notify_once), only while it is
 * still pending, and never for a request older than ten days, so the first run after a deploy does not write to
 * members about last month's requests. The rows are deferred: the outbox cron sends them (Exchange limit, PLAN D17).
 */
export async function remindWaitingRequests(now: Date = new Date()): Promise<{ sent: number; told: number }> {
  const due = (
    await withService((db) =>
      db.query<{ kind: "c" | "r"; id: string; to_id: string; from_id: string }>(
        `select 'c' as kind, c.id, c.recipient_id as to_id, c.requester_id as from_id from connections c
          where c.status = 'pending' and c.created_at <= $1::timestamptz - interval '3 days' and c.created_at > $1::timestamptz - interval '10 days'
            and not exists (select 1 from notify_once o where o.key = 'waiting:c:' || c.id)
         union all
         select 'r', r.id, r.insider_id, r.requester_id from referral_requests r
          where r.status = 'pending' and r.insider_id is not null
            and r.created_at <= $1::timestamptz - interval '3 days' and r.created_at > $1::timestamptz - interval '10 days'
            and not exists (select 1 from notify_once o where o.key = 'waiting:r:' || r.id)
         limit 200`,
        [now],
      ),
    )
  ).rows;
  let sent = 0;
  for (const d of due) {
    try {
      const to = await memberRecipient(d.to_id);
      if (!to) continue;
      const res = await notify("request_waiting", to, { from: nameIn(await namesOf(d.from_id), to.locale), fromId: d.from_id }, { once: `waiting:${d.kind}:${d.id}`, defer: true });
      if (res === "queued") sent++;
    } catch (e) {
      logHookError("remindWaitingRequests", e);
    }
  }
  // After a week without an answer the member who asked hears about it once, with a way forward: other members who
  // are open to a chat. Requests between 7 and 14 days old, still pending.
  const stale = (
    await withService((db) =>
      db.query<{ kind: "c" | "r"; id: string; to_id: string; from_id: string }>(
        `select 'c' as kind, c.id, c.recipient_id as to_id, c.requester_id as from_id from connections c
          where c.status = 'pending' and c.created_at <= $1::timestamptz - interval '7 days' and c.created_at > $1::timestamptz - interval '14 days'
            and not exists (select 1 from notify_once o where o.key = 'noanswer:c:' || c.id)
         union all
         select 'r', r.id, r.insider_id, r.requester_id from referral_requests r
          where r.status = 'pending' and r.insider_id is not null
            and r.created_at <= $1::timestamptz - interval '7 days' and r.created_at > $1::timestamptz - interval '14 days'
            and not exists (select 1 from notify_once o where o.key = 'noanswer:r:' || r.id)
         limit 200`,
        [now],
      ),
    )
  ).rows;
  let told = 0;
  for (const d of stale) {
    try {
      const to = await memberRecipient(d.from_id);
      if (!to) continue;
      const res = await notify("request_no_answer", to, { from: nameIn(await namesOf(d.to_id), to.locale), fromId: d.to_id }, { once: `noanswer:${d.kind}:${d.id}`, defer: true });
      if (res === "queued") told++;
    } catch (e) {
      logHookError("remindWaitingRequests", e);
    }
  }
  return { sent, told };
}

/**
 * The monthly note to members who helped (Mostafa, 13 Nov 2026): on the first three days of a month, from 10:00 in
 * Israel, every active member who helped at least one other member in the month before gets one thank-you with
 * what they did: chats accepted, referrals accepted, replies to other members' posts. Once per member and month
 * (notify_once), deferred to the outbox cron, and counted in the weekly cap like every optional message.
 */
export async function sendMonthlyThanks(now: Date = new Date()): Promise<{ sent: number }> {
  const il = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false })
    .formatToParts(now).reduce<Record<string, string>>((a, p) => ((a[p.type] = p.value), a), {});
  if (Number(il.day) > 3 || Number(il.hour) % 24 < 10) return { sent: 0 };
  const rows = (
    await withService((db) =>
      db.query<{ helper: string; people: number; chats: number; referrals: number; replies: number; mid: Date; ym: string }>(
        `with r as (
           select (date_trunc('month', $1::timestamptz at time zone 'Asia/Jerusalem') - interval '1 month') at time zone 'Asia/Jerusalem' as a,
                  date_trunc('month', $1::timestamptz at time zone 'Asia/Jerusalem') at time zone 'Asia/Jerusalem' as z),
         h as (
           select c.recipient_id as helper, c.requester_id as helped, 'c' as kind from connections c, r
            where c.status = 'accepted' and c.responded_at >= r.a and c.responded_at < r.z
           union all
           select q.insider_id, q.requester_id, 'r' from referral_requests q, r
            where q.status = 'accepted' and q.insider_id is not null and q.responded_at >= r.a and q.responded_at < r.z
           union all
           select ar.member_id, a.member_id, 'a' from ask_replies ar join asks a on a.id = ar.ask_id, r
            where ar.created_at >= r.a and ar.created_at < r.z and a.member_id <> ar.member_id)
         select h.helper, count(distinct h.helped)::int as people, (count(*) filter (where h.kind = 'c'))::int as chats,
                (count(*) filter (where h.kind = 'r'))::int as referrals, (count(*) filter (where h.kind = 'a'))::int as replies,
                (select a + interval '14 days' from r) as mid, (select to_char(a at time zone 'Asia/Jerusalem', 'YYYY-MM') from r) as ym
           from h join profiles p on p.id = h.helper and p.status = 'active'
          where not exists (select 1 from notify_once o where o.key = 'thanks:' || (select to_char(a at time zone 'Asia/Jerusalem', 'YYYY-MM') from r) || ':' || h.helper)
          group by h.helper
          limit 300`,
        [now],
      ),
    )
  ).rows;
  let sent = 0;
  for (const m of rows) {
    try {
      const to = await memberRecipient(m.helper);
      if (!to) continue;
      const L = notifyVars[to.locale].monthly;
      const lines = [
        m.chats ? L.chats.replace("{n}", String(m.chats)) : "",
        m.referrals ? L.referrals.replace("{n}", String(m.referrals)) : "",
        m.replies ? L.replies.replace("{n}", String(m.replies)) : "",
      ].filter(Boolean).join("\n");
      const res = await notify("monthly_thanks", { ...to, phone: null }, {
        month: fmtDate(new Date(m.mid).toISOString(), to.locale, { month: "long" }), people: count(to.locale, "member", m.people), lines,
      }, { once: `thanks:${m.ym}:${m.helper}`, defer: true });
      if (res === "queued") sent++;
    } catch (e) {
      logHookError("sendMonthlyThanks", e);
    }
  }
  return { sent };
}

/** connection_accepted to the requester (accept only). */
export async function onConnectionResponded(connectionId: string, accept: boolean): Promise<void> {
  if (!accept) return;
  try {
    const c = (
      await withService((db) =>
        db.query<{ requester_id: string; recipient_id: string }>(
          "select requester_id, recipient_id from connections where id = $1 and status = 'accepted'",
          [connectionId],
        ),
      )
    ).rows[0];
    if (!c) return;
    const to = await memberRecipient(c.requester_id);
    if (!to) return;
    await notify("connection_accepted", to, { from: nameIn(await namesOf(c.recipient_id), to.locale), fromId: c.recipient_id });
  } catch (e) {
    logHookError("onConnectionResponded", e);
  }
}

interface ReferralRow {
  id: string; requester_id: string; target: string | null; message: string; status: string; insider_note: string | null;
  job_id: string; title: string; company: string;
}
async function referralRow(id: string): Promise<ReferralRow | null> {
  return (
    await withService((c) =>
      c.query<ReferralRow>(
        `select r.id, r.requester_id, case when r.to_poster then j.posted_by else r.insider_id end as target, r.message, r.status, r.insider_note,
                j.id as job_id, j.title, j.company
           from referral_requests r join jobs j on j.id = r.job_id where r.id = $1`,
        [id],
      ),
    )
  ).rows[0] ?? null;
}

/** job_application to the insider (or the poster when no insider was chosen). */
export async function onReferralRequested(referralId: string): Promise<void> {
  try {
    const r = await referralRow(referralId);
    if (!r?.target) return;
    const to = await memberRecipient(r.target);
    if (!to) return;
    await notify("job_application", to, {
      from: nameIn(await namesOf(r.requester_id), to.locale), job: `${r.title} · ${r.company}`, jobId: r.job_id, message: r.message,
    });
  } catch (e) {
    logHookError("onReferralRequested", e);
  }
}

/** job_application_update to the requester, with the status sentence and the insider's note. */
export async function onReferralResponded(referralId: string): Promise<void> {
  try {
    const r = await referralRow(referralId);
    if (!r || (r.status !== "accepted" && r.status !== "declined")) return;
    const to = await memberRecipient(r.requester_id);
    if (!to) return;
    const note = r.insider_note?.trim();
    // Arabic and Hebrew quote with « », English with “ ” (MSG-29)
    const status = notifyVars[to.locale].referral[r.status] + (note ? (to.locale === "en" ? `\n\n“${note}”` : `\n\n«${note}»`) : "");
    await notify("job_application_update", to, { job: `${r.title} · ${r.company}`, jobId: r.job_id, status });
  } catch (e) {
    logHookError("onReferralResponded", e);
  }
}

/** event_registered or event_waitlisted to the member. */
export async function onEventRegistered(eventId: string, memberId: string, status: "registered" | "waitlist"): Promise<void> {
  try {
    const [e, to] = await Promise.all([eventRow(eventId), memberRecipient(memberId)]);
    if (!e || !to) return;
    await notify(status === "waitlist" ? "event_waitlisted" : "event_registered", to, eventVars(e, to.locale));
  } catch (err) {
    logHookError("onEventRegistered", err);
  }
}

/** event_promoted to each promoted member. */
export async function onWaitlistPromoted(eventId: string, memberIds: string[]): Promise<void> {
  if (!memberIds.length) return;
  try {
    const e = await eventRow(eventId);
    if (!e) return;
    for (const id of memberIds) {
      const to = await memberRecipient(id);
      if (to) await notify("event_promoted", to, eventVars(e, to.locale));
    }
  } catch (err) {
    logHookError("onWaitlistPromoted", err);
  }
}

/** ask_reply to the post's author (docs/plans/M4.md decision 2; replaces the SQL trigger dropped in 0003): the
 *  replier's name in the author's language, the post title, the reply (up to 1500 characters). Only for a stored reply
 *  by that member to someone else's post. Never throws. */
export async function onAskReply(askId: string, replierId: string, message: string): Promise<void> {
  try {
    const a = (
      await withService((c) =>
        c.query<{ id: string; member_id: string | null; title: string }>(
          `select a.id, a.member_id, a.title from asks a
            where a.id::text = $1 and exists (select 1 from ask_replies r where r.ask_id = a.id and r.member_id::text = $2)`,
          [askId, replierId],
        ),
      )
    ).rows[0];
    if (!a?.member_id || a.member_id === replierId) return;
    const to = await memberRecipient(a.member_id);
    if (!to) return;
    await notify("ask_reply", to, { from: nameIn(await namesOf(replierId), to.locale), title: a.title, message: message.slice(0, 1500), askId: a.id });
  } catch (e) {
    logHookError("onAskReply", e);
  }
}
