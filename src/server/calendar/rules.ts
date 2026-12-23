import { createHash } from "node:crypto";

// Shared calendar invites (PLAN D85): the Google Calendar event built from a Mashbak event. Pure, no I/O.

export interface CalendarSource {
  id: string;
  title: Record<string, string | undefined> | null;
  description: Record<string, string | undefined> | null;
  location: Record<string, string | undefined> | null;
  is_online: boolean;
  online_url: string | null;
  starts_at: Date | string;
  ends_at: Date | string;
}

/** The text of the invite (Arabic, like the event messages). */
export const CALENDAR_TEXT = {
  details: "التذكرة ورمز الدخول في صفحة الفعالية على مشبك:",
  online: "أونلاين",
  cancelNote: "لإلغاء التسجيل، من صفحة الفعالية على مشبك، فيتاح المقعد لمن ينتظر.",
} as const;

const pick = (o: CalendarSource["title"]) => (o?.ar || o?.en || o?.he || "").trim();

/** The event details as Google takes them (no guests). */
export function calendarDetails(e: CalendarSource, siteUrl: string) {
  const link = `${siteUrl.replace(/\/$/, "")}/ar/app/events/${e.id}`;
  const about = pick(e.description).slice(0, 1500);
  return {
    summary: pick(e.title).slice(0, 300) || "Mashbak",
    description: [about, `${CALENDAR_TEXT.details}\n${link}`, CALENDAR_TEXT.cancelNote].filter(Boolean).join("\n\n"),
    location: e.is_online ? e.online_url || CALENDAR_TEXT.online : pick(e.location).slice(0, 300),
    start: { dateTime: new Date(e.starts_at).toISOString(), timeZone: "Asia/Jerusalem" },
    end: { dateTime: new Date(e.ends_at).toISOString(), timeZone: "Asia/Jerusalem" },
    source: { title: "Mashbak", url: link },
    // Every guest sees only the organiser and themselves
    guestsCanSeeOtherGuests: false,
    guestsCanInviteOthers: false,
    guestsCanModify: false,
    reminders: { useDefault: true },
  };
}

/** md5 of the details, to tell a change of details from a change of guests only. */
export const detailsHash = (d: ReturnType<typeof calendarDetails>) => createHash("md5").update(JSON.stringify(d)).digest("hex");

/** Guests: lower-cased, unique, sorted, valid-looking addresses only. */
export function guestList(emails: (string | null | undefined)[]): { email: string }[] {
  const seen = new Set<string>();
  for (const raw of emails) {
    const e = String(raw ?? "").trim().toLowerCase();
    if (e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) seen.add(e);
  }
  return [...seen].sort().map((email) => ({ email }));
}

/** A guest as Google returns it; responseStatus is their answer, and the other fields go back as they came. */
export interface CalendarAttendee { email?: string; responseStatus?: string; [field: string]: unknown }

// Gmail ignores dots and googlemail.com is gmail.com, so Google may return the address in its own form
const mailbox = (email: string) => {
  const [name, domain] = email.trim().toLowerCase().split("@");
  return domain === "gmail.com" || domain === "googlemail.com" ? `${name.replaceAll(".", "")}@gmail.com` : `${name}@${domain}`;
};

/**
 * The attendees to send. Google replaces the whole list, and a guest sent without an answer counts as not answered and
 * is invited again, so guests already on the event go back exactly as Google has them. `changed` is false when nobody
 * joins or leaves: then the list is not sent at all.
 */
export function mergeAttendees(guests: { email: string }[], current: CalendarAttendee[]): { attendees: CalendarAttendee[]; changed: boolean } {
  const known = new Map(current.filter((a) => a.email).map((a) => [mailbox(a.email!), a]));
  const wanted = new Map(guests.map((g) => [mailbox(g.email), g]));
  return {
    attendees: [...wanted].map(([box, g]) => known.get(box) ?? g),
    changed: wanted.size !== current.length || [...wanted.keys()].some((box) => !known.has(box)),
  };
}

export type CalendarAction = "none" | "create" | "update" | "guests" | "delete";

/** What the sync does: nothing, create, update details and guests, guests only, or delete the calendar event. */
export function calendarAction(o: { published: boolean; ended: boolean; guests: number; hasCalendarEvent: boolean; detailsChanged: boolean }): CalendarAction {
  if (o.ended) return "none"; // past events stay as they are
  if (!o.published || o.guests === 0) return o.hasCalendarEvent ? "delete" : "none";
  if (!o.hasCalendarEvent) return "create";
  return o.detailsChanged ? "update" : "guests";
}
