import "server-only";
import type { AttendeeRow, CancelResult, CheckinPreview, EventItem, EventWithStats, RegisterOutcome, RegisterResult, Registration } from "@/lib/types";
import { withViewer, type Db } from "@/server/db";
import type { CheckinResult, DoorRow, Repo } from "../repo";
import { audit } from "./audit";
import { asViewer, sessionViewerId } from "./db";
import { MINI_COLS, plain, UUID, type Row } from "./map";

// Events as the session viewer (docs/plans/M2.md decision 14, M3 decision 5): RLS shows published events to everyone,
// drafts to admins. viewerId only picks whose registration is shown (RLS limits it to the viewer's own rows, or any for
// admins). online_url is blanked unless the viewer holds a "registered" or "attended" registration or is an admin.
// Registration, cancellation and promotion go through security definer functions that lock the event row.

async function withStats(c: Db, rows: Row[], viewerId: string | null | undefined): Promise<EventWithStats[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id as string);
  const counts = new Map(
    (await c.query<{ event_id: string; n: number }>("select event_id, n from event_counts($1::uuid[])", [ids])).rows.map((r) => [r.event_id, r.n]),
  );
  const mine = viewerId
    ? (await c.query("select * from registrations where event_id = any($1::uuid[]) and member_id = $2 and status <> 'cancelled'", [ids, viewerId])).rows.map(
        (r) => plain<Registration>(r),
      )
    : [];
  const admin = (await c.query<{ a: boolean }>("select public.is_admin() as a")).rows[0].a;
  // Waitlist sizes for the admin list (review R25: one query, not one attendee list per event).
  const waiting = admin
    ? new Map(
        (await c.query<{ event_id: string; n: number }>("select event_id, n from event_waitlist_counts($1::uuid[])", [ids])).rows.map((r) => [r.event_id, r.n]),
      )
    : new Map<string, number>();
  return rows.map((r) => {
    const e = plain<EventWithStats>(r);
    const my = mine.find((x) => x.event_id === e.id) ?? null;
    const seesLink = e.status !== "cancelled" && (admin || my?.status === "registered" || my?.status === "attended");
    return {
      ...e, online_url: seesLink ? e.online_url : null, registered_count: counts.get(e.id) ?? 0, waitlist_count: waiting.get(e.id) ?? 0,
      my_registration: my,
    };
  });
}

/** Columns an admin writes through upsertEvent (EventItem keys). */
const EVENT_KEYS = [
  "title", "description", "cover_url", "location", "is_online", "online_url", "starts_at", "ends_at", "capacity", "status",
  "members_only", "registration_ends_at", "waitlist_enabled", "cancellation_deadline_hours", "send_24h_reminder",
  "send_2h_reminder", "program_id", "recap", "snake_game",
] as const satisfies readonly (keyof EventItem)[];
const JSONB = new Set(["title", "description", "location"]);

const REGISTER_RESULTS: readonly RegisterResult[] = ["registered", "waitlist", "full", "closed", "not_found"];

export const eventsRepo: Pick<
  Repo,
  | "listEvents" | "getEvent" | "registerForEvent" | "cancelRegistration" | "upsertEvent" | "deleteEvent" | "listAttendees" | "checkin"
  | "checkinPreview" | "promoteWaitlist" | "voteEventTopic" | "myEventTopicVotes" | "eventTopicCounts"
  | "mySurvey" | "saveSurvey" | "pendingSurvey" | "surveyResults"
  | "atDoor" | "doorList" | "doorPreview" | "doorCheckin" | "listEventHelpers" | "setEventHelper"
> = {
  // Door helpers (migration 0012): the database decides who stands at the door (at_door) and returns names only.
  async atDoor(eventId) {
    if (!UUID.test(eventId)) return false;
    return asViewer(async (c) => (await c.query<{ ok: boolean }>("select public.at_door($1) as ok", [eventId])).rows[0].ok === true);
  },

  async doorList(eventId) {
    if (!UUID.test(eventId)) return [];
    return asViewer(async (c) =>
      (await c.query("select id, name_ar, name_en, checked_in_at from public.door_list($1)", [eventId])).rows.map((r) => plain<DoorRow>(r)));
  },

  async doorPreview(eventId, code) {
    if (!UUID.test(eventId)) return null;
    return asViewer(async (c) => {
      const r = (await c.query<{ p: CheckinPreview | null }>("select public.door_preview($1, $2) as p", [eventId, code ?? ""])).rows[0]?.p;
      return r ?? null; // jsonb: checked_in_at is already an ISO string
    });
  },

  // A helper's check-in is audited inside checkin() (audit_log takes inserts from admins only); an admin's here.
  async doorCheckin(eventId, by) {
    if (!UUID.test(eventId) || (by.reg !== undefined && !UUID.test(by.reg))) return { ok: false, reason: "not_found" };
    return asViewer(async (c) => {
      const r = by.reg
        ? (await c.query<{ r: CheckinResult }>("select public.checkin_reg($1, $2) as r", [eventId, by.reg])).rows[0].r
        : (await c.query<{ r: CheckinResult }>("select public.checkin($1, $2) as r", [eventId, by.code ?? ""])).rows[0].r;
      if (r.ok && !r.already && (await c.query<{ a: boolean }>("select public.is_admin() as a")).rows[0].a) {
        await audit(c, "event.checkin", { event: eventId, registration: by.reg ?? null, door: true });
      }
      return r;
    });
  },

  async listEventHelpers(eventId) {
    if (!UUID.test(eventId)) return [];
    return asViewer(async (c) =>
      (await c.query<{ id: string; name_ar: string | null; name_en: string | null; email: string | null }>(
        `select p.id, p.full_name_ar as name_ar, p.full_name_en as name_en, p.email
           from event_helpers h join profiles p on p.id = h.member_id
          where h.event_id = $1 and public.is_admin() order by h.created_at, p.id`, [eventId])).rows);
  },

  async setEventHelper(eventId, who, on) {
    if (!UUID.test(eventId) || (who.memberId && !UUID.test(who.memberId))) return "not_found";
    return asViewer(async (c) => {
      const id = who.memberId ?? (await c.query<{ id: string }>("select id from profiles where lower(email) = lower($1) and status = 'active'", [who.email ?? ""])).rows[0]?.id;
      if (!id) return "not_found";
      if (on) await c.query("insert into event_helpers (event_id, member_id, added_by) values ($1, $2, auth.uid()) on conflict do nothing", [eventId, id]);
      else await c.query("delete from event_helpers where event_id = $1 and member_id = $2", [eventId, id]);
      return "ok";
    });
  },

  async mySurvey(viewerId, eventId) {
    if (!UUID.test(eventId)) return null;
    return asViewer(async (c) => {
      const r = (await c.query<{ rating: number; comment: string | null; improve: string | null }>(
        "select rating, comment, improve from event_reviews where event_id = $1 and member_id = $2", [eventId, viewerId])).rows[0];
      return r ? { rating: r.rating, comment: r.comment ?? "", improve: r.improve ?? "" } : null;
    });
  },

  async saveSurvey(viewerId, eventId, s) {
    if (!UUID.test(eventId)) return;
    await asViewer((c) => c.query(
      `insert into event_reviews (event_id, member_id, rating, comment, improve) values ($1, $2, $3, $4, $5)
       on conflict (event_id, member_id) do update set rating = excluded.rating,
         comment = coalesce($4, event_reviews.comment), improve = coalesce($5, event_reviews.improve), updated_at = now()`,
      [eventId, viewerId, s.rating, s.comment ?? null, s.improve ?? null]));
  },

  async pendingSurvey(viewerId) {
    return asViewer(async (c) => {
      const r = (await c.query<{ id: string; title: Record<string, string> }>(
        `select e.id, e.title from events e join registrations r on r.event_id = e.id and r.member_id = $1
          where r.status in ('registered', 'attended') and e.status = 'published'
            and e.ends_at <= now() and e.ends_at > now() - interval '14 days'
            and not exists (select 1 from event_reviews v where v.event_id = e.id and v.member_id = $1)
          order by e.ends_at desc limit 1`, [viewerId])).rows[0];
      return r ? { id: r.id, title: { ar: r.title?.ar ?? "", en: r.title?.en ?? "", he: r.title?.he ?? "" } } : null;
    });
  },

  async surveyResults(eventId) {
    const empty = { count: 0, average: null, byRating: [0, 0, 0, 0, 0], answers: [] };
    if (!UUID.test(eventId)) return empty;
    return asViewer(async (c) => {
      const rows = (await c.query<{ rating: number; comment: string | null; improve: string | null; created_at: Date }>(
        "select rating, comment, improve, created_at from event_reviews where event_id = $1 order by created_at desc", [eventId])).rows;
      if (!rows.length) return empty;
      const byRating = [1, 2, 3, 4, 5].map((n) => rows.filter((r) => r.rating === n).length);
      return {
        count: rows.length,
        average: Math.round((rows.reduce((a, r) => a + r.rating, 0) / rows.length) * 10) / 10,
        byRating,
        answers: rows.filter((r) => r.comment?.trim() || r.improve?.trim())
          .map((r) => ({ comment: r.comment ?? "", improve: r.improve ?? "", at: new Date(r.created_at).toISOString() })),
      };
    });
  },

  async voteEventTopic(viewerId, topic) {
    if (!Number.isInteger(topic) || topic < 0 || topic > 9) return;
    await asViewer((c) => c.query("insert into event_topic_votes (member_id, topic) values ($1, $2) on conflict do nothing", [viewerId, topic]));
  },

  async myEventTopicVotes(viewerId) {
    return asViewer(async (c) =>
      (await c.query<{ topic: number }>("select topic from event_topic_votes where member_id = $1", [viewerId])).rows.map((r) => r.topic));
  },

  async eventTopicCounts() {
    return asViewer(async (c) =>
      (await c.query<{ topic: number; votes: number }>("select topic, count(*)::int as votes from event_topic_votes group by topic order by topic")).rows);
  },

  async listEvents({ when, viewerId, includeDrafts, publicOnly }) {
    const where = [includeDrafts ? "true" : "status = 'published'", publicOnly ? "not members_only" : "true"];
    if (when === "upcoming") where.push("ends_at >= now()");
    if (when === "past") where.push("ends_at < now()");
    const order = when === "upcoming" ? "starts_at asc, id" : "starts_at desc, id";
    return withViewer(await sessionViewerId(), async (c) =>
      withStats(c, (await c.query(`select * from events where ${where.join(" and ")} order by ${order}`)).rows, viewerId),
    );
  },

  async getEvent(id, viewerId) {
    if (!UUID.test(id)) return null;
    return withViewer(await sessionViewerId(), async (c) => {
      // RLS shows published events (drafts and cancelled ones to admins); a member who holds a registration for a
      // cancelled event still gets it, read-only, so the page can say it was cancelled (review R24).
      const row =
        (await c.query("select * from events where id = $1", [id])).rows[0] ??
        (await c.query("select * from public.my_cancelled_event($1)", [id])).rows[0];
      return row ? (await withStats(c, [row], viewerId))[0] : null;
    });
  },

  async registerForEvent(eventId): Promise<RegisterOutcome> {
    if (!UUID.test(eventId)) return { result: "not_found", created: false, promoted: [] };
    const r = await asViewer(async (c) => {
      // register_for_event runs with the owner's rights and does not know about groups: an event the viewer cannot
      // read (a closed group's event, migration 0014) is "not found" here, before the function is called.
      if (!(await c.query("select 1 from events where id = $1", [eventId])).rowCount) return { result: "not_found", created: false, promoted: null };
      return (await c.query<{ r: { result: string; created: boolean; promoted: string[] | null } }>("select public.register_for_event($1) as r", [eventId])).rows[0].r;
    });
    const result = (REGISTER_RESULTS as readonly string[]).includes(r.result) ? (r.result as RegisterResult) : "not_found";
    return { result, created: r.created === true, promoted: r.promoted ?? [] };
  },

  async cancelRegistration(eventId) {
    if (!UUID.test(eventId)) return { result: "not_registered", promoted: [] };
    const r = await asViewer(
      async (c) => (await c.query<{ r: { result: string; promoted: string[] } }>("select public.cancel_registration($1) as r", [eventId])).rows[0].r,
    );
    if (r.result === "cancelled") return { result: "cancelled", promoted: r.promoted ?? [] };
    return { result: r.result === "deadline" ? "deadline" : "not_registered", promoted: [] } as CancelResult;
  },

  // Admin. Update writes only the keys present; a moved start time re-arms the reminders. After every update the
  // waitlist is promoted in order while seats are free (a capacity that grew or was cleared, a draft or cancelled
  // event published again, seats freed meanwhile; review R3); promote_waitlist does nothing when nothing is free.
  async upsertEvent(e) {
    return asViewer(async (c) => {
      const keys = EVENT_KEYS.filter((k) => e[k] !== undefined);
      const val = (k: (typeof EVENT_KEYS)[number]) => (JSONB.has(k) ? JSON.stringify(e[k] ?? {}) : e[k]);
      const cast = (k: string, n: number) => `$${n}${JSONB.has(k) ? "::jsonb" : ""}`;
      let id: string;
      let promoted: string[] = [];
      if (e.id) {
        const old = (await c.query<{ id: string }>("select id from events where id = $1 for update", [e.id])).rows[0];
        if (!old) throw new Error("not_found");
        const vals: unknown[] = [e.id];
        const sets = keys.map((k) => {
          vals.push(val(k));
          return `${k} = ${cast(k, vals.length)}`;
        });
        if (e.starts_at !== undefined) {
          vals.push(e.starts_at);
          const n = vals.length;
          sets.push(`reminded_24h_at = case when starts_at = $${n}::timestamptz then reminded_24h_at end`);
          sets.push(`reminded_2h_at = case when starts_at = $${n}::timestamptz then reminded_2h_at end`);
        }
        if (sets.length) await c.query(`update events set ${sets.join(", ")} where id = $1`, vals);
        id = e.id;
        promoted = (await c.query<{ p: string[] }>("select public.promote_waitlist($1) as p", [id])).rows[0].p ?? [];
      } else {
        const vals = keys.map(val);
        id = (
          await c.query<{ id: string }>(
            `insert into events (${[...keys, "created_by"].join(", ")}) values (${[...keys.map((k, i) => cast(k, i + 1)), "auth.uid()"].join(", ")}) returning id`,
            vals,
          )
        ).rows[0].id;
      }
      await audit(c, "event.save", { id });
      return { id, promoted };
    });
  },

  async deleteEvent(id) {
    if (!UUID.test(id)) return;
    await asViewer(async (c) => {
      if ((await c.query("delete from events where id = $1", [id])).rowCount) await audit(c, "event.delete", { id });
    });
  },

  // Admin: attendees in registration order with their email (CSV download).
  async listAttendees(eventId) {
    if (!UUID.test(eventId)) return [];
    return asViewer(async (c) =>
      (
        await c.query(
          `select r.*, (select to_jsonb(m) from (select ${MINI_COLS}, email from profiles where id = r.member_id) m) as member
             from registrations r
            where r.event_id = $1 and public.is_admin()
            order by r.created_at, r.id`,
          [eventId],
        )
      ).rows
        .map((r) => plain<AttendeeRow>(r))
        .filter((r) => r.member),
    );
  },

  // Admin; audited once per real check-in (not for "already"). Waitlisted tickets are refused (review R8).
  async checkin(eventId, code) {
    if (!UUID.test(eventId)) return { ok: false, reason: "not_found" };
    return asViewer(async (c) => {
      const r = (await c.query<{ r: CheckinResult }>("select public.checkin($1, $2) as r", [eventId, code])).rows[0].r;
      if (r.ok && !r.already) {
        const reg = (
          await c.query<{ id: string }>("select id from registrations where event_id = $1 and checkin_code = lower(btrim($2))", [eventId, code])
        ).rows[0];
        await audit(c, "event.checkin", { event: eventId, registration: reg?.id ?? null });
      }
      return r;
    });
  },

  async checkinPreview(eventId, code) {
    if (!UUID.test(eventId)) return null;
    return asViewer(async (c) => {
      const row = (
        await c.query(
          `select coalesce(nullif(p.full_name_ar, ''), nullif(p.full_name_en, ''), split_part(p.email, '@', 1)) as name, r.status, r.checked_in_at
             from registrations r join profiles p on p.id = r.member_id
            where r.event_id = $1 and r.checkin_code = lower(btrim($2)) and public.is_admin()`,
          [eventId, code ?? ""],
        )
      ).rows[0];
      return row ? plain<CheckinPreview>(row) : null;
    });
  },

  async promoteWaitlist(eventId) {
    if (!UUID.test(eventId)) return [];
    return asViewer(async (c) => {
      const promoted = (await c.query<{ p: string[] }>("select public.promote_waitlist($1) as p", [eventId])).rows[0].p ?? [];
      await audit(c, "event.promote", { id: eventId, promoted: promoted.length });
      return promoted;
    });
  },
};
