import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/db", () => ({ withService: vi.fn(), withViewer: vi.fn() }));

import { fromLocalInput } from "@/lib/format";
import { CAPPED_PER_WEEK, CAPPED_TEMPLATES, capped, greetingName, inAppBody, prepareNotification, recipientFromRow, type RecipientRow } from "@/server/notify";
import { changeOnceKey, changeWindow, eventChangeKind, timeOrPlaceChanged, type EventSnapshot } from "@/server/notify/event-change-rules";
import { surveyDue, twoHourReminderHeld } from "@/server/notify/event-timing";
import { enoughCheckins } from "@/server/notify/event-wa";
import { ACK_AR } from "@/server/notify/event-wa-rules";
import { eventVars } from "@/server/notify/hooks";
import { reminderRecipient } from "@/server/notify/reminders";
import { WEEKLY_CAP } from "@/server/notify/templates";

// Review 16 Nov 2026, package A (messages and events): the pure rules behind MSG-02 to MSG-25, BUG-05 and ADM-08.
const IL = (local: string) => new Date(fromLocalInput(local)); // "YYYY-MM-DDTHH:mm" in Asia/Jerusalem
const H = 3_600_000;

const CRED_KEYS = ["WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID", "SEND_ALLOWLIST", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_MESSAGING_SERVICE_SID"];
const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of CRED_KEYS) saved[k] = process.env[k];
  for (const k of CRED_KEYS) delete process.env[k];
  process.env.SESSION_SECRET ??= "unit-session-secret-0123456789abcdef";
});
afterEach(() => {
  for (const k of CRED_KEYS) if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k];
});
const PHONE = "+972500000001";
const realWhatsApp = () => Object.assign(process.env, { WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1", SEND_ALLOWLIST: PHONE });
const realSms = () => Object.assign(process.env, { TWILIO_ACCOUNT_SID: "AC", TWILIO_AUTH_TOKEN: "t", TWILIO_MESSAGING_SERVICE_SID: "MG" });
const row = (o: Partial<RecipientRow> = {}): RecipientRow => ({
  id: "00000000-0000-4000-8000-000000000001", email: "m@mashbak.test", phone: PHONE, locale: "ar", full_name_ar: "رنا خوري", full_name_en: "Rana Khoury",
  notify_email: true, notify_whatsapp: true, notify_sms: false, phone_verified_at: new Date(), phone_verified_via: "twilio", notify_prefs: null, ...o,
});

describe("MSG-15: members are greeted by the first name", () => {
  it("first word, compound first names kept whole", () => {
    expect(greetingName("رنا خوري")).toBe("رنا");
    expect(greetingName("  Yousef   Nassar ")).toBe("Yousef");
    expect(greetingName("عبد الله منصور")).toBe("عبد الله");
    expect(greetingName("Abed Elrahman Zoabi")).toBe("Abed Elrahman");
    expect(greetingName("Huda")).toBe("Huda");
    expect(greetingName("")).toBe("");
    expect(greetingName(null)).toBe("");
  });

  it("recipientFromRow greets in the member's language by the first name", () => {
    expect(recipientFromRow(row()).name).toBe("رنا");
    expect(recipientFromRow(row({ locale: "en" })).name).toBe("Rana");
  });
});

describe("MSG-06: in-app items without the email greeting", () => {
  it("drops a short greeting paragraph and joins the rest", () => {
    expect(inAppBody("أهلًا رنا،\n\nوصلك طلب دردشة.\n\nالموافقة من صفحة «النشاط».")).toBe("وصلك طلب دردشة. الموافقة من صفحة «النشاط».");
    expect(inAppBody("Hi Rana,\n\nYou are registered for X.\n\nWhen: Thu\nWhere: Haifa\n\nSee you there!")).toBe("You are registered for X. When: Thu · Where: Haifa · See you there!");
    expect(inAppBody("מזל טוב רנה!\n\nהבקשה אושרה.")).toBe("הבקשה אושרה.");
  });

  it("keeps a body that does not open with a greeting", () => {
    expect(inAppBody("A new application is waiting for review.\n\nName: X")).toBe("A new application is waiting for review.\n\nName: X");
    expect(inAppBody("One paragraph only,")).toBe("One paragraph only,");
  });

  it("prepareNotification writes the in-app item without the greeting, the email keeps it", () => {
    const p = prepareNotification("event_registered", recipientFromRow(row()), { event: "لقاء", when: "الخميس", where: "حيفا", eventId: "e1" }, new Map())!;
    expect(p.inApp?.body.ar?.startsWith("حجزنا مقعدك")).toBe(true);
    expect(p.inApp?.body.en?.startsWith("You are registered")).toBe(true);
    expect(p.rows.find((r) => r.channel === "email")?.body?.startsWith("أهلًا رنا،")).toBe(true);
  });
});

describe("MSG-04: the weekly email keeps its own slot under the cap", () => {
  it("the digest is never capped; the other optional messages share the rest", () => {
    expect(capped("weekly_digest")).toBe(false);
    expect(CAPPED_TEMPLATES).toEqual(["request_waiting", "request_no_answer", "monthly_thanks"]);
    expect(CAPPED_PER_WEEK).toBe(WEEKLY_CAP - 1);
    expect(capped("connection_request")).toBe(false);
    expect(capped("event_cancelled")).toBe(false);
  });
});

describe("MSG-21: no SMS copy of a message that goes on WhatsApp for real", () => {
  it("SMS only without a real WhatsApp row", () => {
    realSms();
    const to = { ...recipientFromRow(row({ notify_sms: true, notify_prefs: { requests: { sms: true } } })), smsOk: true };
    const vars = { from: "L", fromId: "u", message: "m" };
    expect(prepareNotification("connection_request", to, vars, new Map())!.rows.map((r) => r.channel).sort()).toEqual(["email", "sms", "whatsapp"]); // simulated WhatsApp
    realWhatsApp();
    expect(prepareNotification("connection_request", to, vars, new Map())!.rows.map((r) => r.channel)).toEqual(["whatsapp"]);
  });
});

describe("MSG-03: an automatic-flow event sends the 24 h reminder once", () => {
  const m = (o: Partial<RecipientRow> = {}, tomorrowSent = true) => ({ ...row(o), tomorrow_sent: tomorrowSent });
  const now = new Date("2031-01-05T08:00:00Z");
  const start = new Date(now.getTime() + 20 * H);

  it("a member who gets the day-before WhatsApp for real gets only the in-app item", () => {
    realWhatsApp();
    const to = reminderRecipient(m(), { autoFlow: true, kind: "24h", startsAt: start, now });
    expect(to).toMatchObject({ whatsappOk: false, emailOk: false });
    expect(prepareNotification("event_reminder", to, { event: "E", when: "W", where: "P", soon: "غدًا", eventId: "e" }, new Map())!.rows).toEqual([]);
  });

  it("everyone else keeps the email: no Meta access, WhatsApp off, no phone, or the day-before step will not come", () => {
    expect(reminderRecipient(m(), { autoFlow: true, kind: "24h", startsAt: start, now }).emailOk).not.toBe(false); // simulated
    realWhatsApp();
    expect(reminderRecipient(m({ notify_whatsapp: false }), { autoFlow: true, kind: "24h", startsAt: start, now }).emailOk).not.toBe(false);
    expect(reminderRecipient(m({ phone: null }), { autoFlow: true, kind: "24h", startsAt: start, now }).emailOk).not.toBe(false);
    // PLAN D91: an old "events: no WhatsApp" choice no longer counts (WhatsApp always carries event messages)
    expect(reminderRecipient(m({ notify_prefs: { events: { whatsapp: false } } }), { autoFlow: true, kind: "24h", startsAt: start, now }).emailOk).toBe(reminderRecipient(m(), { autoFlow: true, kind: "24h", startsAt: start, now }).emailOk);
    expect(reminderRecipient(m({}, false), { autoFlow: true, kind: "24h", startsAt: new Date(now.getTime() + 10 * H), now }).emailOk).not.toBe(false); // too late for it
    expect(reminderRecipient(m({}, false), { autoFlow: true, kind: "24h", startsAt: new Date(now.getTime() + 24 * H), now }).emailOk).toBe(false);
  });

  it("without the automatic flow, or for the 2 h reminder, nothing changes", () => {
    realWhatsApp();
    expect(reminderRecipient(m(), { autoFlow: false, kind: "24h", startsAt: start, now })).toEqual(recipientFromRow(row()));
    expect(reminderRecipient(m(), { autoFlow: true, kind: "2h", startsAt: start, now })).toEqual(recipientFromRow(row()));
  });
});

describe("MSG-25: event messages wait for the morning", () => {
  it("the 2 h reminder never goes at night; an event before 08:30 does not get it", () => {
    expect(twoHourReminderHeld(IL("2031-01-06T09:00"), IL("2031-01-06T06:45"))).toBe(true);
    expect(twoHourReminderHeld(IL("2031-01-06T09:00"), IL("2031-01-06T08:00"))).toBe(false);
    expect(twoHourReminderHeld(IL("2031-01-06T08:20"), IL("2031-01-06T08:00"))).toBe(true);
    expect(twoHourReminderHeld(IL("2031-01-06T08:30"), IL("2031-01-06T08:00"))).toBe(false);
    expect(twoHourReminderHeld(IL("2031-01-06T12:00"), IL("2031-01-06T10:00"))).toBe(false);
    expect(twoHourReminderHeld(IL("2031-01-07T00:30"), IL("2031-01-06T22:15"))).toBe(true);
  });

  it("the survey goes at 10:00 on the day after the end", () => {
    const end = IL("2031-01-06T21:00");
    expect(surveyDue(end, IL("2031-01-06T22:00"))).toBe(false);
    expect(surveyDue(end, IL("2031-01-07T09:45"))).toBe(false);
    expect(surveyDue(end, IL("2031-01-07T10:00"))).toBe(true);
    expect(surveyDue(end, IL("2031-01-07T16:00"))).toBe(true);
    expect(surveyDue(end, IL("2031-01-07T23:00"))).toBe(false); // night
    expect(surveyDue(IL("2031-01-07T00:30"), IL("2031-01-07T10:00"))).toBe(false); // ended after midnight: the next day
  });
});

describe("MSG-09: the automatic thanks and 'we missed you' need enough check-ins", () => {
  it("at least 40% of the seats held, and at least one", () => {
    expect(enoughCheckins(0, 0)).toBe(false);
    expect(enoughCheckins(10, 60)).toBe(false);
    expect(enoughCheckins(24, 60)).toBe(true);
    expect(enoughCheckins(1, 2)).toBe(true);
  });
});

describe("MSG-17: the 'forgot' answer promises nothing that is not sent", () => {
  it("no promise of a reminder", () => {
    expect(ACK_AR.forgot).not.toContain("تذكير");
  });
});

describe("MSG-24: an online event's reminder carries the join link", () => {
  const ev = { id: "e1", title: { ar: "لقاء", en: "Meetup", he: "מפגש" }, location: { ar: "", en: "", he: "" }, is_online: true, online_url: "https://zoom.us/j/1", starts_at: new Date("2031-01-06T16:00:00Z") };
  it("only with joinLink", () => {
    expect(eventVars(ev, "ar", { joinLink: true }).where).toBe("أونلاين، https://zoom.us/j/1");
    expect(eventVars(ev, "en", { joinLink: true }).where).toBe("Online, https://zoom.us/j/1");
    expect(eventVars(ev, "ar").where).toBe("أونلاين");
    expect(eventVars({ ...ev, online_url: null }, "en", { joinLink: true }).where).toBe("Online");
  });
});

describe("BUG-05, ADM-08: which notice an admin's save calls for", () => {
  const now = new Date("2031-01-05T08:00:00Z");
  const base: EventSnapshot = { id: "e1", status: "published", starts_at: new Date("2031-01-08T16:00:00Z"), location: { ar: "حيفا", en: "حيفا", he: "حيفا" }, is_online: false, online_url: null };

  it("published to cancelled before the start: cancelled", () => {
    expect(eventChangeKind(base, { ...base, status: "cancelled" }, now)).toBe("cancelled");
    expect(eventChangeKind({ ...base, starts_at: new Date("2031-01-04T16:00:00Z") }, { ...base, status: "cancelled" }, now)).toBeNull(); // over
    expect(eventChangeKind({ ...base, status: "draft" }, { ...base, status: "cancelled" }, now)).toBeNull(); // nobody held a seat
  });

  it("a new start or place: changed; the description or capacity alone: nothing", () => {
    expect(eventChangeKind(base, { ...base, starts_at: new Date("2031-01-08T17:00:00Z") }, now)).toBe("changed");
    expect(eventChangeKind(base, { ...base, location: { ar: "الناصرة", en: "الناصرة", he: "الناصرة" } }, now)).toBe("changed");
    expect(eventChangeKind(base, { ...base, is_online: true, online_url: "https://zoom.us/j/1" }, now)).toBe("changed");
    expect(eventChangeKind(base, { ...base, location: { ar: " حيفا ", en: "حيفا", he: "حيفا" } }, now)).toBeNull();
    expect(eventChangeKind(base, { ...base, starts_at: new Date("2031-01-08T16:00:20Z") }, now)).toBeNull();
    expect(eventChangeKind(base, { ...base }, now)).toBeNull();
    expect(eventChangeKind(null, base, now)).toBeNull();
    expect(eventChangeKind(base, { ...base, status: "draft", starts_at: new Date("2031-01-09T16:00:00Z") }, now)).toBeNull();
  });

  it("an online event: a new link is a change, a stale place field is not", () => {
    const online = { ...base, is_online: true, online_url: "https://zoom.us/j/1" };
    expect(timeOrPlaceChanged(online, { ...online, online_url: "https://zoom.us/j/2" })).toBe(true);
    expect(timeOrPlaceChanged(online, { ...online, location: { ar: "x", en: "x", he: "x" } })).toBe(false);
  });

  it("the once key is one per member per new time or place within 10 minutes", () => {
    const k = changeOnceKey("changed", base, "m1", "s1");
    expect(k).toMatch(/^ev:changed:e1:[0-9a-f]{16}:m1$/);
    expect(changeOnceKey("changed", { ...base }, "m1", "s1")).toBe(k);
    expect(changeOnceKey("changed", { ...base }, "m1", "s2")).not.toBe(k); // a later move back to the same time is told again
    expect(changeWindow(new Date("2031-01-01T10:01:00Z"))).toBe(changeWindow(new Date("2031-01-01T10:09:00Z")));
    expect(changeWindow(new Date("2031-01-01T10:01:00Z"))).not.toBe(changeWindow(new Date("2031-01-01T10:21:00Z")));
    expect(changeOnceKey("changed", { ...base, starts_at: new Date("2031-01-08T17:00:00Z") }, "m1", "s1")).not.toBe(k);
    expect(changeOnceKey("cancelled", base, "m1", "s1")).not.toBe(k);
  });
});
