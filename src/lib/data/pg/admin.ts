import "server-only";
import { seedContent } from "@/server/seed/content";
import { withService, withViewer } from "@/server/db";
import type { Application } from "@/lib/types";
import type { AdminStats, MemberHealth, Repo, ReviewApplicationResult } from "../repo";
import { audit } from "./audit";
import { OPTIONAL_OFF } from "@/lib/notify/prefs";
import { asViewer, sessionViewerId } from "./db";
import { nameKey } from "./content";
import { mapContactMessage, mapProfile, plain, type Row } from "./map";

// Admin reads and writes use the viewer: RLS gives admins every row; for anyone else the counts and lists come back
// limited and writes touch nothing (the audit insert then refuses, so a non-admin write fails loudly).
const mapApplication = (r: Row): Application => plain<Application>(r);

/**
 * When a rejection is told (PLAN D110, Mostafa 2 Dec 2026: "Rejection sent a day after"): 10:00 the next day in
 * Israel, and Sunday when the next day is a Friday or a Saturday, so the message never arrives at night or on the
 * weekend (review of D110: 24 hours after a 23:40 decision is 23:40).
 */
const REJECT_NOTICE_AT = `(select ((d + case extract(dow from d)::int when 5 then 2 when 6 then 1 else 0 end) + time '10:00') at time zone 'Asia/Jerusalem'
   from (select (now() at time zone 'Asia/Jerusalem')::date + 1 as d) next_day)`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const adminRepo: Pick<
  Repo,
  | "adminStats" | "memberHealth" | "listMessages" | "countUnrepliedMessages" | "getMessage" | "markMessageReplied" | "markMessageSpam" | "unmarkMessageSpam" | "deleteSpamMessages" | "seedDefaults" | "listApplications" | "getApplication" | "reviewApplication"
  | "listAllMembers" | "adminUpdateMember" | "addNotifications"
> = {
  async adminStats() {
    return asViewer(async (c) =>
      (
        await c.query<AdminStats>(
          `select (select count(*) from profiles where status = 'active')::int as members,
                  (select count(*) from applications where status = 'pending')::int as pending,
                  (select count(*) from events where status = 'published' and starts_at > now())::int as events,
                  (select count(*) from jobs where is_open)::int as jobs,
                  (select count(*) from connections where status = 'accepted')::int as connections,
                  (select count(*) from referral_requests)::int as referrals`,
        )
      ).rows[0],
    );
  },

  /** How members use the app, last 30 days (admin overview). Requests and posts count only once they are old enough
   *  to have been answered, so a request sent an hour ago does not read as unanswered. */
  async memberHealth() {
    return asViewer(async (c) => {
      const n = (
        await c.query<Omit<MemberHealth, "event">>(
          `with new as (select id, created_at from profiles where status = 'active' and created_at > now() - interval '30 days'),
                req as (select created_at, responded_at from connections where created_at > now() - interval '30 days' and created_at <= now() - interval '3 days'
                        union all
                        select created_at, responded_at from referral_requests where created_at > now() - interval '30 days' and created_at <= now() - interval '3 days'),
                posts as (select a.id, a.created_at, (select min(r.created_at) from ask_replies r where r.ask_id = a.id) as first_reply
                            from asks a where a.created_at > now() - interval '30 days' and a.created_at <= now() - interval '48 hours'),
                mail as (select opened_at, clicked_at from message_log where track is not null and status = 'sent' and sent_at > now() - interval '30 days')
           select (select count(*) from new)::int as joined,
                  (select count(*) from new n where
                     exists (select 1 from connections x where x.requester_id = n.id and x.created_at <= n.created_at + interval '7 days')
                     or exists (select 1 from referral_requests x where x.requester_id = n.id and x.created_at <= n.created_at + interval '7 days')
                     or exists (select 1 from registrations x where x.member_id = n.id and x.created_at <= n.created_at + interval '7 days')
                     or exists (select 1 from asks x where x.member_id = n.id and x.created_at <= n.created_at + interval '7 days'))::int as activated,
                  (select count(*) from profiles where status = 'active')::int as active,
                  (select count(*) from profiles where status = 'active' and last_seen_at > now() - interval '7 days')::int as seen7,
                  (select count(*) from req)::int as requests,
                  (select count(*) from req where responded_at is not null and responded_at <= created_at + interval '3 days')::int as answered3,
                  (select count(*) from posts)::int as asks,
                  (select count(*) from posts where first_reply is not null and first_reply <= created_at + interval '48 hours')::int as replied2,
                  (select count(*) from mail)::int as emails,
                  (select count(*) from mail where opened_at is not null)::int as opened,
                  (select count(*) from mail where clicked_at is not null)::int as clicked`,
        )
      ).rows[0];
      const e = (
        await c.query<{ title: Record<string, string>; registered: number; attended: number; answers: number; average: number | null }>(
          `select e.title,
                  (select count(*) from registrations r where r.event_id = e.id and r.status in ('registered', 'attended'))::int as registered,
                  (select count(*) from registrations r where r.event_id = e.id and r.status = 'attended')::int as attended,
                  (select count(*) from event_reviews v where v.event_id = e.id)::int as answers,
                  (select round(avg(v.rating), 1)::float from event_reviews v where v.event_id = e.id) as average
             from events e where e.status = 'published' and e.ends_at < now() order by e.ends_at desc limit 1`,
        )
      ).rows[0];
      return { ...n, event: e ?? null };
    });
  },

  async listMessages() {
    return asViewer(async (c) => (await c.query("select * from contact_messages order by created_at desc, id")).rows.map(mapContactMessage));
  },

  async countUnrepliedMessages() {
    return asViewer(async (c) => (await c.query<{ n: number }>("select count(*)::int as n from contact_messages where replied_at is null and spam_at is null")).rows[0].n);
  },

  async getMessage(id) {
    if (!UUID.test(id)) return null;
    return asViewer(async (c) => {
      const row = (await c.query("select * from contact_messages where id = $1", [id])).rows[0];
      return row ? mapContactMessage(row) : null;
    });
  },

  async markMessageReplied(id) {
    if (!UUID.test(id)) return;
    await asViewer(async (c) => {
      if ((await c.query("update contact_messages set replied_at = now() where id = $1", [id])).rowCount) await audit(c, "message.replied", { id });
    });
  },

  // Spam (D63). Marking never touches a message that was answered.
  async markMessageSpam(id, sameName) {
    if (!UUID.test(id)) return 0;
    return asViewer(async (c) => {
      const n = (
        await c.query(
          sameName
            ? `update contact_messages set spam_at = now(), spam_auto = false
                where spam_at is null and (id = $1 or (replied_at is null and ${nameKey("name")} = (select ${nameKey("name")} from contact_messages where id = $1)))`
            : "update contact_messages set spam_at = now(), spam_auto = false where id = $1 and spam_at is null",
          [id],
        )
      ).rowCount ?? 0;
      if (n) await audit(c, "message.spam", { id, count: n });
      return n;
    });
  },

  async unmarkMessageSpam(id) {
    if (!UUID.test(id)) return;
    await asViewer(async (c) => {
      if ((await c.query("update contact_messages set spam_at = null, spam_auto = false where id = $1 and spam_at is not null", [id])).rowCount) {
        await audit(c, "message.not_spam", { id });
      }
    });
  },

  async deleteSpamMessages() {
    return asViewer(async (c) => {
      const n = (await c.query("delete from contact_messages where spam_at is not null")).rowCount ?? 0;
      if (n) await audit(c, "message.spam_deleted", { count: n });
      return n;
    });
  },

  // Content seed through the owner (insert-if-missing), allowed for admins only; audited as the admin.
  async seedDefaults() {
    const viewer = await sessionViewerId();
    const admin = await withViewer(viewer, async (c) => (await c.query<{ a: boolean }>("select public.is_admin() as a")).rows[0].a);
    if (!admin) throw new Error("forbidden");
    const counts = await withService((c) => seedContent(c));
    const rows = Object.values(counts).reduce((a, b) => a + b, 0);
    await withViewer(viewer, (c) => audit(c, "content.seed", { rows }));
    return rows;
  },

  async listApplications(status) {
    return asViewer(async (c) =>
      (await c.query("select * from applications where ($1::application_status is null or status = $1) order by created_at desc, id", [status ?? null])).rows.map(
        mapApplication,
      ),
    );
  },

  async getApplication(id) {
    if (!UUID.test(id)) return null;
    return asViewer(async (c) => {
      const row = (await c.query("select * from applications where id = $1", [id])).rows[0];
      return row ? mapApplication(row) : null;
    });
  },

  // Decision 15: approval activates an existing pending profile with that email; a suspended one stays suspended.
  // Review R17: the old status is read under the row lock, so a double click reports changed = false the second time
  // (the action notifies only on a change); the note is still saved. Moving an application back to pending while the
  // email has another pending one hits applications_one_pending_idx and comes back as "duplicate".
  // PLAN D110: a rejection sets the time its notice is due (REJECT_NOTICE_AT; rejectNotice false: none). Saving a
  // rejected application again keeps the time, or with "don't notify" cancels a notice not yet sent (review: the dialog
  // says nothing is sent then). Any other status clears it.
  async reviewApplication(id, status, note, rejectReason, rejectNotice = true): Promise<ReviewApplicationResult> {
    if (!UUID.test(id)) return { result: "not_found", app: null };
    try {
      return await asViewer(async (c) => {
        const old = (await c.query<{ status: string }>("select status from applications where id = $1 for update", [id])).rows[0];
        if (!old) return { result: "not_found", app: null };
        const changed = old.status !== status;
        const row = (
          await c.query(
            `update applications set status = $2, review_note = $3, reject_reason = $4,
                    reviewed_at = case when $5 then now() else reviewed_at end,
                    reviewed_by = case when $5 then auth.uid() else reviewed_by end,
                    reject_notify_at = case when $7 then null
                                            when $5 then (case when $6 then ${REJECT_NOTICE_AT} end)
                                            when not $6 and reject_notify_at > now() then null
                                            else reject_notify_at end
              where id = $1 returning *`,
            [id, status, note, status === "rejected" ? (rejectReason ?? null) : null, changed, rejectNotice, status !== "rejected"],
          )
        ).rows[0];
        if (!row) return { result: "not_found", app: null };
        if (status === "approved") {
          // PLAN D120: a profile made before the approval takes the application's news choice with it
          await c.query(
            `update profiles set status = 'active',
                    notify_prefs = case when $2 is false then notify_prefs || $3::jsonb else notify_prefs end,
                    news_consent_at = case when $2 is not false then coalesce(news_consent_at, $4) else news_consent_at end
              where lower(email) = lower($1) and status = 'pending'`,
            [row.email, row.news_consent, JSON.stringify(OPTIONAL_OFF), row.created_at],
          );
        }
        await audit(c, "application.review", { id, status, email: row.email, changed });
        return { result: "ok", app: mapApplication(row), changed };
      });
    } catch (e) {
      const err = e as { code?: string; constraint?: string };
      if (err.code === "23505" && err.constraint === "applications_one_pending_idx") return { result: "duplicate", app: null };
      throw e;
    }
  },

  async listAllMembers() {
    return asViewer(async (c) => (await c.query("select * from profiles order by created_at desc, id")).rows.map(mapProfile));
  },

  // Admins cannot change their own role or status (decision 16; the database refuses too).
  async adminUpdateMember(id, patch) {
    const viewer = await sessionViewerId();
    if (viewer && id === viewer) throw new Error("self");
    const sets: string[] = [];
    const vals: unknown[] = [id];
    if (patch.role) {
      vals.push(patch.role);
      sets.push(`role = $${vals.length}`);
    }
    if (patch.status) {
      vals.push(patch.status);
      sets.push(`status = $${vals.length}`);
    }
    if (patch.open_to_mentoring !== undefined) {
      vals.push(patch.open_to_mentoring);
      sets.push(`open_to_mentoring = $${vals.length}`);
    }
    if (patch.clearMentorRequest) sets.push("mentor_requested_at = null");
    if (!sets.length) return;
    await withViewer(viewer, async (c) => {
      if ((await c.query(`update profiles set ${sets.join(", ")}, updated_at = now() where id = $1`, vals)).rowCount) {
        await audit(c, "member.update", { id, ...(patch.role ? { role: patch.role } : {}), ...(patch.status ? { status: patch.status } : {}),
          ...(patch.open_to_mentoring !== undefined ? { mentor: patch.open_to_mentoring } : {}), ...(patch.clearMentorRequest ? { mentorRequest: "closed" } : {}) });
      }
    });
  },

  async addNotifications(memberIds, kind, title, body, link) {
    if (!memberIds.length) return;
    await asViewer(async (c) => {
      for (let i = 0; i < memberIds.length; i += 500) {
        await c.query(
          "insert into notifications (member_id, kind, title, body, link) select m, $2, $3::jsonb, $4::jsonb, $5 from unnest($1::uuid[]) as m",
          [memberIds.slice(i, i + 500), kind, JSON.stringify(title), JSON.stringify(body ?? {}), link],
        );
      }
    });
  },
};
