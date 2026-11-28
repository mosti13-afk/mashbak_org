import "server-only";
import { wants } from "@/lib/notify/prefs";
import { toE164 } from "@/lib/phone";
import { withService } from "@/server/db";
import { surveyDue, twoHourReminderHeld } from "./event-timing";
import { eventRow, eventVars } from "./hooks";
import { prepareNotification, RECIPIENT_COLUMNS, recipientFromRow, writeNotification, type Recipient, type RecipientRow } from "./index";
import { templateOverrides } from "./overrides";
import { whatsappMode } from "./providers/select";
import { LOOKAHEAD_MS, reminderDue, type ReminderState } from "./reminder-window";
import { notifyVars } from "./vars";

// Event reminders (docs/plans/M3.md decision 7, Q33 A): /api/cron/reminders runs this every 15 minutes. Each due
// reminder is claimed atomically (reminded_*_at set only while still null), so overlapping runs never send twice.
// Every registered active member gets event_reminder in their language. Review R4: the claim, the recipients and the
// enqueued rows are one transaction, so a failure rolls the claim back and the next run tries again (a reminder is
// never marked done without its messages); each event is isolated, so one failing event does not stop the others.
// The rows are enqueued only; the route flushes some and the outbox cron sends the rest (Exchange limit, PLAN D17).

const logError = (message: string, e: unknown, extra: Record<string, unknown> = {}) =>
  console.error(JSON.stringify({ severity: "ERROR", message, error: e instanceof Error ? e.message : String(e), ...extra }));

const H = 3_600_000;
/** The automatic flow's day-before WhatsApp goes 18 to 26 hours before the start (event-wa-rules FLOW.tomorrow). */
const TOMORROW_UNTIL_MS = 18 * H;

type ReminderMember = RecipientRow & { tomorrow_sent: boolean };

/**
 * The recipient of one 24 h or 2 h reminder. With the automatic flow on, the day-before WhatsApp message (with the
 * map and the buttons, PLAN D84) is that member's reminder: the 24 h reminder is never sent on WhatsApp then, and a
 * member who gets (or already got) that WhatsApp message for real gets only the in-app item, not the same reminder
 * by email too (review 16 Nov 2026, MSG-03, one channel per message D56). Who gets the WhatsApp step is the
 * event-wa.ts audience (a phone, WhatsApp on, the step already queued or still to come) that the outbox lets through
 * (the events category on WhatsApp).
 */
export function reminderRecipient(m: ReminderMember, o: { autoFlow: boolean; kind: "24h" | "2h"; startsAt: Date; now: Date }): Recipient {
  const to = recipientFromRow(m);
  if (!o.autoFlow || o.kind !== "24h") return to;
  const phone = m.phone ? toE164(m.phone) : null;
  // The outbox checks the events category on WhatsApp before it sends the step (outbox.ts ineligible), so it counts here
  const getsTomorrow = !!phone && m.notify_whatsapp !== false && wants(m.notify_prefs, "events", "whatsapp") && whatsappMode(phone) === "real"
    && (m.tomorrow_sent || o.startsAt.getTime() - o.now.getTime() > TOMORROW_UNTIL_MS);
  return { ...to, whatsappOk: false, ...(getsTomorrow ? { emailOk: false, smsOk: false } : {}) };
}

export async function sendEventReminders(now: Date = new Date()): Promise<{ events: number; sent: number }> {
  const due = (
    await withService((c) =>
      c.query<ReminderState & { id: string; auto_flow: boolean }>(
        `select id, auto_flow, starts_at, send_24h_reminder, send_2h_reminder, reminded_24h_at, reminded_2h_at
           from events
          where status = 'published' and starts_at > $1 and starts_at <= $2
            and ((send_24h_reminder and reminded_24h_at is null) or (send_2h_reminder and reminded_2h_at is null))
          order by starts_at, id`,
        [now, new Date(now.getTime() + LOOKAHEAD_MS)],
      ),
    )
  ).rows;
  let events = 0;
  let sent = 0;
  for (const e of due) {
    const kind = reminderDue(e, now);
    if (!kind) continue;
    // Never at night (MSG-25): the 2 h reminder waits until 08:00, or is left out for an event before 08:30
    if (kind === "2h" && twoHourReminderHeld(e.starts_at, now)) continue;
    const col = kind === "2h" ? "reminded_2h_at" : "reminded_24h_at";
    try {
      // Read before the transaction: both use the service pool themselves.
      const [ev, overrides] = await Promise.all([eventRow(e.id), templateOverrides()]);
      if (!ev) continue;
      const n = await withService(async (c) => {
        const claimed = await c.query(`update events set ${col} = $2 where id = $1 and ${col} is null returning id`, [e.id, now]);
        if (!claimed.rowCount) return null;
        const members = (
          await c.query<ReminderMember>(
            `select ${RECIPIENT_COLUMNS}, exists (select 1 from notify_once o where o.key = 'ev:tomorrow:' || r.id) as tomorrow_sent
               from registrations r join profiles p on p.id = r.member_id
              where r.event_id = $1 and r.status = 'registered' and p.status = 'active' order by r.created_at`,
            [e.id],
          )
        ).rows;
        let count = 0;
        for (const m of members) {
          const to = reminderRecipient(m, { autoFlow: e.auto_flow, kind, startsAt: new Date(e.starts_at), now });
          const soon = notifyVars[to.locale].soon[kind === "2h" ? "h2" : "h24"];
          const p = prepareNotification("event_reminder", to, { ...eventVars(ev, to.locale, { joinLink: true }), soon }, overrides);
          if (!p) continue;
          await writeNotification(c, p);
          count++;
        }
        return count;
      });
      if (n === null) continue;
      events++;
      sent += n;
    } catch (err) {
      logError("event reminders failed", err, { event: e.id, kind });
    }
  }
  return { events, sent };
}

/**
 * The short survey after an event (Mostafa, 13 Nov 2026): once per event, at 10:00 in Israel on the day after it ends
 * (MSG-25; never at night) and within two days of the end, by email and in the app (it is not one of the WhatsApp
 * templates approved on Meta's side). Who gets it (review 16 Nov 2026, MSG-02): when the door checked anyone in, only
 * the members who were checked in, so nobody who stayed away is thanked "for joining"; without any check-in, every
 * member who held a seat. A member already asked by the WhatsApp thanks (with its feedback buttons, queued or sent for
 * real; a simulated one does not count) is not asked twice, nor a member who already answered. The claim (survey_sent_at) and the rows are one transaction, as
 * for reminders.
 */
export async function sendEventSurveys(now: Date = new Date()): Promise<{ events: number; sent: number }> {
  const due = (
    await withService((c) =>
      c.query<{ id: string; ends_at: Date }>(
        `select id, ends_at from events
          where status = 'published' and survey_sent_at is null
            and ends_at <= $1::timestamptz - interval '1 hour' and ends_at > $1::timestamptz - interval '2 days'
          order by ends_at, id`,
        [now],
      ),
    )
  ).rows.filter((e) => surveyDue(e.ends_at, now));
  let events = 0;
  let sent = 0;
  for (const e of due) {
    try {
      const [ev, overrides] = await Promise.all([eventRow(e.id), templateOverrides()]);
      if (!ev) continue;
      const n = await withService(async (c) => {
        const claimed = await c.query("update events set survey_sent_at = $2 where id = $1 and survey_sent_at is null returning id", [e.id, now]);
        if (!claimed.rowCount) return null;
        const members = (
          await c.query<RecipientRow>(
            `select ${RECIPIENT_COLUMNS} from registrations r join profiles p on p.id = r.member_id
              where r.event_id = $1 and r.status in ('registered', 'attended') and p.status = 'active'
                and (r.status = 'attended' or r.checked_in_at is not null
                     or not exists (select 1 from registrations x where x.event_id = r.event_id and (x.status = 'attended' or x.checked_in_at is not null)))
                and not exists (select 1 from event_reviews v where v.event_id = r.event_id and v.member_id = r.member_id)
                and not exists (select 1 from message_log l where l.batch = 'event:' || r.event_id || ':thanks' and l.member_id = r.member_id
                                  and l.status in ('pending', 'sent'))
              order by r.created_at`,
            [e.id],
          )
        ).rows;
        let count = 0;
        for (const m of members) {
          const to = recipientFromRow(m);
          const p = prepareNotification("event_survey", to, eventVars(ev, to.locale), overrides);
          if (!p) continue;
          await writeNotification(c, p);
          count++;
        }
        return count;
      });
      if (n === null) continue;
      events++;
      sent += n;
    } catch (err) {
      logError("event surveys failed", err, { event: e.id });
    }
  }
  return { events, sent };
}
