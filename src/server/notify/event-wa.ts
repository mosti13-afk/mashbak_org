import "server-only";
import type { L10n } from "@/i18n/config";
import { SITE_URL } from "@/lib/env";
import { fmtDate } from "@/lib/format";
import { samePhone } from "@/lib/phone";
import { withService } from "@/server/db";
import { eventVars, onWaitlistPromoted } from "./hooks";
import { greetingName } from "./index";
import { sendAutoText } from "./inbox";
import { enqueue, type OutboxRow, type WaPayload } from "./outbox";
import { whatsappMode } from "./providers/select";
import { ACK_AR, buttonPayload, effectOf, EVENT_WA_TEMPLATE, FLOW, shortParams, stepOpen, STEPS, suggestOverbooking, type ButtonAction, type EventStep } from "./event-wa-rules";
import { waParam } from "./whatsapp-templates";

// Event WhatsApp messages with buttons (Mostafa, 16 Nov 2026, PLAN D84: "100 people register, but only 50 or 60
// come"). Each step uses one approved Arabic Meta template; every button carries ev:<action>:<registration id>, so
// the answer lands on the registration (rsvp, feedback, reason for missing). A decline cancels the registration and
// offers the seat to the waitlist. Rows go to message_log (template wa_event, batch event:<id>:<step>) on the bulk
// lane: quiet hours, throttle, retries and delivery receipts as for every WhatsApp message. One message per step and
// registration (notify_once ev:<step>:<registration>).

const log = (severity: "INFO" | "ERROR", message: string, extra: Record<string, unknown> = {}) =>
  (severity === "ERROR" ? console.error : console.log)(JSON.stringify({ severity, message, ...extra }));

interface FlowEvent { id: string; title: L10n; location: L10n; is_online: boolean; online_url: string | null; starts_at: Date; ends_at: Date; cover_url: string | null; status: string }

/** Who gets each step. */
const AUDIENCE: Record<EventStep, string> = {
  confirm: "r.status = 'registered' and r.rsvp is null",
  tomorrow: "r.status = 'registered' and r.rsvp is distinct from 'declined'",
  seat_offer: "r.status = 'waitlist'",
  thanks: "(r.status = 'attended' or r.checked_in_at is not null)",
  missed: "r.status = 'registered' and r.checked_in_at is null and r.rsvp is distinct from 'declined'",
};

const firstName = (ar: string, en: string) => greetingName(ar || en);

/**
 * The thanks and the "we missed you" go by themselves only when the door checked in enough people to tell who came
 * (review 16 Nov 2026, MSG-09): at least this share of the seats held. Below it, both stay with the admin's buttons,
 * so members who came are not told "we missed you" because nobody scanned them.
 */
export const AUTO_AFTER_MIN_CHECKIN_SHARE = 0.4;
/** Whether the check-ins of an event are enough for the automatic thanks and "we missed you". Pure. */
export const enoughCheckins = (came: number, held: number) => came > 0 && came >= AUTO_AFTER_MIN_CHECKIN_SHARE * held;

/** The header image: the cover as JPEG (published events), otherwise the Mashbak share image. */
export function eventImage(e: Pick<FlowEvent, "id" | "cover_url" | "status">): string {
  return e.status === "published" && e.cover_url?.startsWith(`/api/media/event/${e.id}/`) ? `${SITE_URL}/api/media/event-wa/${e.id}.jpg` : `${SITE_URL}/og/ar.png`;
}

/** Directions for the day-before message: the online link, or a map search for the place. */
export function mapLink(e: Pick<FlowEvent, "is_online" | "online_url" | "location" | "id">): string {
  if (e.is_online) return e.online_url || `${SITE_URL}/ar/app/events/${e.id}`;
  const place = e.location?.ar || e.location?.en || "";
  return place ? `https://maps.google.com/?q=${encodeURIComponent(place)}` : `${SITE_URL}/ar/app/events/${e.id}`;
}

async function flowEvent(id: string): Promise<FlowEvent | null> {
  return (await withService((c) => c.query<FlowEvent>(
    "select id, title, location, is_online, online_url, starts_at, ends_at, cover_url, status::text as status from events where id = $1", [id],
  ))).rows[0] ?? null;
}

export interface StepCandidate { registration_id: string; member_id: string; phone: string; full_name_ar: string; full_name_en: string }

/** The members a step would go to now: active, with a phone and WhatsApp on, not sent this step yet. */
export async function stepCandidates(eventId: string, step: EventStep, limit = 2000): Promise<StepCandidate[]> {
  return (await withService((c) => c.query<StepCandidate>(
    `select r.id as registration_id, p.id as member_id, p.phone, p.full_name_ar, p.full_name_en
       from registrations r join profiles p on p.id = r.member_id
      where r.event_id = $1 and ${AUDIENCE[step]} and p.status = 'active' and p.phone is not null and p.notify_whatsapp
        and not exists (select 1 from notify_once o where o.key = 'ev:' || $2 || ':' || r.id)
      order by r.created_at, r.id limit $3`,
    [eventId, step, Math.max(1, Math.min(2000, limit))],
  ))).rows;
}

export interface StepResult { queued: number; simulated: number }

/**
 * Queues one step of an event for its audience (seat_offer: the first `limit` on the waitlist; deadlineHours: how long
 * the seat is held, shown in the message). actorId null: the automatic flow. Audit event.whatsapp.
 */
export async function enqueueEventStep(eventId: string, step: EventStep, actorId: string | null, o: { limit?: number; deadlineHours?: number; now?: Date } = {}): Promise<StepResult> {
  const e = await flowEvent(eventId);
  const now = o.now ?? new Date();
  if (!e || e.status !== "published" || !stepOpen(step, new Date(e.starts_at), new Date(e.ends_at), now)) return { queued: 0, simulated: 0 };
  const spec = STEPS[step];
  const v = eventVars(e, "ar");
  const extra = spec.extra === "map" ? mapLink(e)
    : spec.extra === "deadline"
      ? fmtDate(new Date(now.getTime() + (o.deadlineHours ?? 24) * 3_600_000).toISOString(), "ar", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false })
      : null;
  const image = spec.image ? eventImage(e) : undefined;
  const batch = `event:${e.id}:${step}`;
  const people = await stepCandidates(e.id, step, step === "seat_offer" ? o.limit ?? 1 : o.limit);
  return withService(async (c) => {
    const rows: OutboxRow[] = [];
    for (const p of people) {
      const fresh = await c.query("insert into notify_once (key) values ($1) on conflict do nothing returning key", [`ev:${step}:${p.registration_id}`]);
      if (!fresh.rowCount) continue;
      const name = firstName(p.full_name_ar, p.full_name_en);
      const params = shortParams(step) ? [name, v.event] : [name, v.event, v.when, v.where, ...(extra ? [extra] : [])];
      const payload: WaPayload = {
        name: spec.meta, lang: "ar", params: params.map(waParam), ...(image ? { image } : {}),
        buttons: spec.buttons.map((b) => buttonPayload(b, p.registration_id)),
      };
      const real = whatsappMode(p.phone) === "real";
      rows.push({
        channel: "whatsapp", provider: real ? "meta" : "simulated", template: EVENT_WA_TEMPLATE, recipient: p.phone, member_id: p.member_id,
        status: real ? "pending" : "simulated", body: `${spec.meta}: ${String(v.event)}`, locale: "ar", batch, payload,
      });
    }
    if (rows.length) await enqueue(c, rows);
    const simulated = rows.filter((r) => r.status === "simulated").length;
    if (rows.length || actorId) {
      await c.query("insert into audit_log (actor, action, detail) values ($1, 'event.whatsapp', $2::jsonb)", [
        actorId, JSON.stringify({ event: e.id, step, recipients: rows.length, simulated, auto: actorId === null }),
      ]);
    }
    if (rows.length) log("INFO", "event whatsapp queued", { event: e.id, step, recipients: rows.length, simulated });
    return { queued: rows.length - simulated, simulated };
  });
}

export type ButtonOutcome = "applied" | "not_found" | "wrong_phone" | "closed";

/**
 * A button answer from the webhook: checks that the registration belongs to the member whose phone wrote, applies it,
 * and answers with one short line in the open conversation. Never throws.
 */
export async function applyEventButton(b: { action: ButtonAction; registrationId: string }, phone: string): Promise<ButtonOutcome> {
  try {
    const effect = effectOf(b.action);
    const res = await withService(async (c) => {
      const r = (await c.query<{ id: string; event_id: string; member_id: string; status: string; phone: string | null; starts_at: Date; ends_at: Date }>(
        `select r.id, r.event_id, r.member_id, r.status::text as status, p.phone, e.starts_at, e.ends_at
           from registrations r join profiles p on p.id = r.member_id join events e on e.id = r.event_id
          where r.id = $1 for update of r`, [b.registrationId],
      )).rows[0];
      if (!r) return { out: "not_found" as const, promoted: [] as string[], eventId: null };
      if (!samePhone(r.phone, phone)) return { out: "wrong_phone" as const, promoted: [], eventId: r.event_id };
      const before = new Date() < new Date(r.starts_at);
      let promoted: string[] = [];
      if (effect.rsvp) {
        // Answers about coming count only before the start, and never for a cancelled registration
        if (!before || r.status === "cancelled" || r.status === "attended") return { out: "closed" as const, promoted, eventId: r.event_id };
        if (b.action === "accept") {
          if (r.status !== "waitlist" && r.status !== "registered") return { out: "closed" as const, promoted, eventId: r.event_id };
          // The admin offered this seat (seat_offer), possibly past the capacity, knowing some will not come
          await c.query("update registrations set status = 'registered', rsvp = 'confirmed', rsvp_at = now(), rsvp_via = 'whatsapp' where id = $1", [r.id]);
        } else if (effect.cancel) {
          await c.query("update registrations set status = 'cancelled', rsvp = 'declined', rsvp_at = now(), rsvp_via = 'whatsapp' where id = $1", [r.id]);
          if (r.status === "registered") promoted = (await c.query<{ p: string[] }>("select public.promote_waitlist_internal($1) as p", [r.event_id])).rows[0].p ?? [];
        } else {
          if (r.status !== "registered") return { out: "closed" as const, promoted, eventId: r.event_id };
          await c.query("update registrations set rsvp = 'confirmed', rsvp_at = now(), rsvp_via = 'whatsapp' where id = $1", [r.id]);
        }
      } else if (effect.feedback) {
        await c.query("update registrations set feedback = $2 where id = $1", [r.id, effect.feedback]);
      } else if (effect.absence) {
        await c.query("update registrations set absence_reason = $2 where id = $1", [r.id, effect.absence]);
      }
      await c.query("insert into audit_log (actor, action, detail) values ($1, 'event.answer', $2::jsonb)", [
        r.member_id, JSON.stringify({ event: r.event_id, registration: r.id, action: b.action }),
      ]);
      return { out: "applied" as const, promoted, eventId: r.event_id };
    });
    if (res.out === "applied") {
      await sendAutoText(phone, ACK_AR[b.action]);
      if (res.promoted.length && res.eventId) await onWaitlistPromoted(res.eventId, res.promoted);
    }
    return res.out;
  } catch (e) {
    log("ERROR", "event button failed", { error: e instanceof Error ? e.message : String(e) });
    return "closed";
  }
}

export interface AttendanceStats {
  registered: number; confirmed: number; declined: number; noAnswer: number; waitlist: number; came: number;
  showRate: number | null; pastShowRate: number | null; overbook: number | null; capacity: number | null; autoFlow: boolean; ended: boolean;
  /** The event ended with some check-ins, too few for the automatic thanks and "we missed you" (MSG-09): the admin
   *  sends them with the buttons, or not at all. */
  fewCheckins: boolean;
  /** Which steps can be sent now (stepOpen). */
  open: Record<EventStep, boolean>;
  feedback: { great: number; ok: number; improve: number }; absence: { emergency: number; timing: number; forgot: number };
  sent: Record<EventStep, { total: number; delivered: number; read: number }>;
  pending: Record<EventStep, number>;
  repeatNoShows: { id: string; full_name_ar: string; full_name_en: string; missed: number }[];
}

/** The attendance picture of one event, for the admin event page. */
export async function attendanceStats(eventId: string): Promise<AttendanceStats | null> {
  return withService(async (c) => {
    const e = (await c.query<{ capacity: number | null; auto_flow: boolean; ended: boolean; starts_at: Date; ends_at: Date }>(
      "select capacity, auto_flow, ends_at < now() as ended, starts_at, ends_at from events where id = $1", [eventId])).rows[0];
    if (!e) return null;
    const n = (await c.query<Record<string, number>>(
      `select count(*) filter (where status in ('registered', 'attended'))::int as registered,
              count(*) filter (where status in ('registered', 'attended') and rsvp = 'confirmed')::int as confirmed,
              count(*) filter (where status = 'cancelled' and rsvp = 'declined')::int as declined,
              count(*) filter (where status = 'registered' and rsvp is null)::int as no_answer,
              count(*) filter (where status = 'waitlist')::int as waitlist,
              count(*) filter (where status = 'attended' or checked_in_at is not null)::int as came,
              count(*) filter (where feedback = 'great')::int as f_great, count(*) filter (where feedback = 'ok')::int as f_ok,
              count(*) filter (where feedback = 'improve')::int as f_improve,
              count(*) filter (where absence_reason = 'emergency')::int as a_emergency, count(*) filter (where absence_reason = 'timing')::int as a_timing,
              count(*) filter (where absence_reason = 'forgot')::int as a_forgot
         from registrations where event_id = $1`, [eventId])).rows[0];
    // Past events with check-ins (otherwise nobody was counted at the door) and at least five seats taken
    const past = (await c.query<{ rate: number | null }>(
      `select sum(came)::float / nullif(sum(held), 0) as rate from (
         select count(*) filter (where r.status = 'attended' or r.checked_in_at is not null) as came,
                count(*) filter (where r.status in ('registered', 'attended')) as held
           from events e join registrations r on r.event_id = e.id
          where e.ends_at < now() and e.id <> $1 and e.status = 'published'
          group by e.id
         having count(*) filter (where r.checked_in_at is not null) > 0 and count(*) filter (where r.status in ('registered', 'attended')) >= 5) t`,
      [eventId])).rows[0]?.rate ?? null;
    const sentRows = (await c.query<{ step: EventStep; total: number; delivered: number; read: number }>(
      `select split_part(batch, ':', 3) as step, count(*)::int as total,
              count(*) filter (where delivery_status in ('delivered', 'read'))::int as delivered, count(*) filter (where delivery_status = 'read')::int as read
         from message_log where template = $2 and batch like 'event:' || $1 || ':%' group by 1`, [eventId, EVENT_WA_TEMPLATE])).rows;
    const repeat = (await c.query<{ id: string; full_name_ar: string; full_name_en: string; missed: number }>(
      `select p.id, p.full_name_ar, p.full_name_en, count(*)::int as missed
         from registrations mine join profiles p on p.id = mine.member_id
         join registrations old on old.member_id = mine.member_id and old.event_id <> mine.event_id
         join events oe on oe.id = old.event_id
        where mine.event_id = $1 and mine.status in ('registered', 'waitlist')
          and oe.ends_at < now() and old.status = 'registered' and old.checked_in_at is null
          and exists (select 1 from registrations x where x.event_id = oe.id and x.checked_in_at is not null)
        group by p.id, p.full_name_ar, p.full_name_en having count(*) >= 2 order by count(*) desc limit 20`, [eventId])).rows;
    const steps = Object.keys(STEPS) as EventStep[];
    const sent = Object.fromEntries(steps.map((s) => {
      const r = sentRows.find((x) => x.step === s);
      return [s, { total: r?.total ?? 0, delivered: r?.delivered ?? 0, read: r?.read ?? 0 }];
    })) as AttendanceStats["sent"];
    // One client runs one query at a time
    const pending = {} as AttendanceStats["pending"];
    for (const s of steps) {
      pending[s] = (await c.query<{ n: number }>(
        `select count(*)::int as n from registrations r join profiles p on p.id = r.member_id
          where r.event_id = $1 and ${AUDIENCE[s]} and p.status = 'active' and p.phone is not null and p.notify_whatsapp
            and not exists (select 1 from notify_once o where o.key = 'ev:' || $2 || ':' || r.id)`, [eventId, s])).rows[0].n;
    }
    const pastShowRate = past === null ? null : Number(past);
    return {
      registered: n.registered, confirmed: n.confirmed, declined: n.declined, noAnswer: n.no_answer, waitlist: n.waitlist, came: n.came,
      showRate: e.ended && n.registered ? n.came / n.registered : null, pastShowRate, overbook: suggestOverbooking(e.capacity, pastShowRate),
      capacity: e.capacity, autoFlow: e.auto_flow, ended: e.ended, fewCheckins: e.ended && n.came > 0 && !enoughCheckins(n.came, n.registered),
      feedback: { great: n.f_great, ok: n.f_ok, improve: n.f_improve }, absence: { emergency: n.a_emergency, timing: n.a_timing, forgot: n.a_forgot },
      sent, pending, repeatNoShows: repeat,
      open: Object.fromEntries(steps.map((s) => [s, stepOpen(s, new Date(e.starts_at), new Date(e.ends_at))])) as AttendanceStats["open"],
    };
  });
}

/** Admin: turns the automatic flow of an event on or off (audit event.autoflow). */
export async function setAutoFlow(eventId: string, on: boolean, actorId: string): Promise<void> {
  await withService(async (c) => {
    await c.query("update events set auto_flow = $2 where id = $1", [eventId, on]);
    await c.query("insert into audit_log (actor, action, detail) values ($1, 'event.autoflow', $2::jsonb)", [actorId, JSON.stringify({ event: eventId, on })]);
  });
}

/**
 * The automatic flow (the reminders cron, every 15 minutes), for published events with auto_flow on: the confirmation
 * request 60 to 72 hours before the start, the reminder 18 to 26 hours before, and 2 to 26 hours after the end the
 * thanks (to who came) and the "we missed you" (to who did not), the latter two only when the door checked in at least
 * AUTO_AFTER_MIN_CHECKIN_SHARE of the seats held (MSG-09).
 */
export async function runEventFlow(now: Date = new Date()): Promise<{ events: number; queued: number }> {
  const t = now.getTime();
  const at = (ms: number) => new Date(t + ms);
  const due = (await withService((c) => c.query<{ id: string; step: EventStep }>(
    `select id, 'confirm' as step from events where status = 'published' and auto_flow and starts_at > $1 and starts_at <= $2
     union all select id, 'tomorrow' from events where status = 'published' and auto_flow and starts_at > $3 and starts_at <= $4
     union all select e.id, s.step from events e cross join (values ('thanks'), ('missed')) s(step)
      where e.status = 'published' and e.auto_flow and e.ends_at <= $5 and e.ends_at > $6
        and (select count(*) filter (where r.status = 'attended' or r.checked_in_at is not null) from registrations r where r.event_id = e.id) > 0
        and (select count(*) filter (where r.status = 'attended' or r.checked_in_at is not null) from registrations r where r.event_id = e.id)
            >= $7::float8 * (select count(*) filter (where r.status in ('registered', 'attended')) from registrations r where r.event_id = e.id)`,
    [at(FLOW.confirm.from), at(FLOW.confirm.to), at(FLOW.tomorrow.from), at(FLOW.tomorrow.to), at(-FLOW.after.from), at(-FLOW.after.to), AUTO_AFTER_MIN_CHECKIN_SHARE],
  ))).rows;
  let queued = 0;
  const events = new Set<string>();
  for (const d of due) {
    try {
      const r = await enqueueEventStep(d.id, d.step, null, { now });
      if (r.queued + r.simulated) events.add(d.id);
      queued += r.queued + r.simulated;
    } catch (e) {
      log("ERROR", "event flow failed", { event: d.id, step: d.step, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return { events: events.size, queued };
}
