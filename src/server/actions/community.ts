"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import type { CheckinResult } from "@/lib/data/repo";
import { CheckinSchema } from "@/lib/schemas/admin-ops";
import { ConnectionSchema, RespondConnectionSchema, TalkedSchema } from "@/lib/schemas/community";
import { formInput, uuid } from "@/lib/schemas/shared";
import { requireMember } from "@/lib/session";
import { onConnectionRequested, onConnectionResponded, onEventRegistered, onWaitlistPromoted } from "@/server/notify/hooks";
import { backPath, withFlags } from "./back";

// Chats, events and Activity (workstream A2, docs/plans/M3.md section 2 and decisions 3, 5, 8).
// Each action: zod parse, requireMember, repo call (a security definer function decides), hook after the commit, revalidate, redirect.

const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(String(f.get("locale") ?? ""));
const EventId = z.object({ event_id: uuid });

/** `back` hidden field: a path inside this locale's member area, else the fallback. */
const back = (f: FormData, locale: Locale, fallback: string) => backPath(f, locale, "app", fallback);

/** Hooks never throw by contract; this keeps a user flow alive even if one does (04-notifications: a failed send never breaks a flow). */
async function quietly(p: Promise<void>): Promise<void> {
  try {
    await p;
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "community notify hook failed", error: e instanceof Error ? e.message : "unknown" }));
  }
}

/** Request a 20-minute chat from a member's page (spec 7.6, decision 3). */
export async function requestConnection(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const raw = formInput(f);
  const to = uuid.safeParse(raw.to);
  const target = to.success ? `/${locale}/app/members/${to.data}` : `/${locale}/app/members`;
  const parsed = ConnectionSchema.safeParse(raw);
  if (!parsed.success) redirect(`${target}?error=invalid`);
  const { to: toId, message } = parsed.data;
  const result = await repo.requestConnection(v.id, toId, message);
  if (result === "ok") await quietly(onConnectionRequested(v.id, toId, message));
  revalidatePath("/", "layout");
  redirect(result === "ok" ? `${target}?sent=1` : `${target}?error=${result}`);
}

/** Accept or decline an incoming chat request (Activity, My network). */
export async function respondConnection(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const to = back(f, locale, `/${locale}/app/activity`);
  const parsed = RespondConnectionSchema.safeParse(formInput(f));
  if (!parsed.success) redirect(to);
  const { id, accept } = parsed.data;
  const ok = await repo.respondConnection(id, v.id, accept);
  if (ok) await quietly(onConnectionResponded(id, accept));
  revalidatePath("/", "layout");
  // After a yes the member lands on Activity, where the next step (the WhatsApp message) is one tap away (D101)
  redirect(ok && accept ? withFlags(`/${locale}/app/activity`, { accepted: id }) : to);
}

/** «تحدّثتما؟» on Home (D121): the asker of an accepted تشبيك answers «نعم» or «ليس بعد». Nothing is sent to anyone and
 *  the other member never sees it; «ليس بعد» keeps the WhatsApp button on Home for a week. */
export async function answerTalked(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const parsed = TalkedSchema.safeParse(formInput(f));
  if (!parsed.success) redirect(`/${locale}/app`);
  const { id, yes } = parsed.data;
  const ok = await repo.answerTalked(id, v.id, yes);
  revalidatePath(`/${locale}/app`);
  redirect(ok && yes ? `/${locale}/app?talked=yes` : `/${locale}/app`);
}

/** Register for an event or join its waitlist (spec 7.8, decision 5, Q24 A: members only). */
export async function registerEvent(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const parsed = EventId.safeParse(formInput(f));
  if (!parsed.success) redirect(`/${locale}/app/events`);
  const id = parsed.data.event_id;
  // R6: register_for_event is idempotent; the repo reports whether this call created the row, so a double submit
  // confirms once. Members promoted by this call (seats freed elsewhere, R3) get event_promoted.
  const { result, created, promoted } = await repo.registerForEvent(id, v.id);
  if (created && (result === "registered" || result === "waitlist")) await quietly(onEventRegistered(id, v.id, result));
  // PLAN D124: booking shows the member's name on "who's coming" (the note under the button says so); this also covers
  // a seat booked again on a registration made before D124, which started hidden
  if (created && (result === "registered" || result === "waitlist")) await quietly(repo.setMyGoing(id, true));
  if (promoted.length) await quietly(onWaitlistPromoted(id, promoted));
  revalidatePath("/", "layout");
  redirect(result === "not_found" ? `/${locale}/app/events` : `/${locale}/app/events/${id}?reg=${result}`);
}

/** PLAN D124: the member shows or hides their own name on the event's "who's coming" list. */
export async function setGoingVisible(f: FormData): Promise<void> {
  const locale = loc(f);
  await requireMember(locale);
  const parsed = EventId.safeParse(formInput(f));
  if (!parsed.success) redirect(`/${locale}/app/events`);
  const id = parsed.data.event_id;
  await repo.setMyGoing(id, f.get("show") === "1");
  revalidatePath("/", "layout");
  redirect(`/${locale}/app/events/${id}`);
}

/** Cancel a registration or leave the waitlist; promoted members are told (decision 5). */
export async function cancelEvent(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const parsed = EventId.safeParse(formInput(f));
  if (!parsed.success) redirect(`/${locale}/app/events`);
  const id = parsed.data.event_id;
  const r = await repo.cancelRegistration(id, v.id);
  if (r.result === "cancelled" && r.promoted.length) await quietly(onWaitlistPromoted(id, r.promoted));
  revalidatePath("/", "layout");
  redirect(r.result === "not_registered" ? `/${locale}/app/events/${id}` : `/${locale}/app/events/${id}?reg=${r.result}`);
}

/** Check-in at the door (door helpers, 13 Nov 2026): by ticket code or by the row of the door list. The database
 *  decides who stands at the door (at_door); anyone else lands back on the event page. */
export async function doorCheckin(f: FormData): Promise<void> {
  const locale = loc(f);
  await requireMember(locale);
  const ev = EventId.safeParse({ event_id: f.get("event_id") });
  if (!ev.success) redirect(`/${locale}/app/events`);
  const id = ev.data.event_id;
  const b = `/${locale}/app/events/${id}/door`;
  const reg = uuid.safeParse(f.get("reg"));
  const code = CheckinSchema.safeParse({ event_id: id, code: f.get("code") });
  if (!reg.success && !code.success) redirect(`${b}?result=bad`);
  let res: CheckinResult;
  try {
    res = await repo.doorCheckin(id, reg.success ? { reg: reg.data } : { code: code.data!.code });
  } catch {
    redirect(`/${locale}/app/events/${id}`);
  }
  revalidatePath("/", "layout");
  const kind = res.ok ? (res.already ? "dup" : "ok") : res.reason === "waitlist" ? "waitlist" : "bad";
  // Only the result kind and the code travel in the URL; the page reads the name from the ticket again
  const done = reg.success ? reg.data : res.ok ? res.reg : undefined; // the row whose table the page shows (D127)
  redirect(reg.success ? `${b}?result=${kind}&done=${done}` : `${b}?result=${kind}${kind === "bad" ? "" : `&code=${encodeURIComponent(code.data!.code)}${done ? `&done=${done}` : ""}`}`);
}

/** Activity "Updates": opening one notification marks that one as read, so the count drops by one without "mark all
 *  as read" (Mostafa, 13 Nov 2026). The destination is the link stored with the notification, never one from the form. */
export async function openNotification(f: FormData): Promise<void> {
  const locale = loc(f);
  await requireMember(locale);
  const link = await repo.markRead(String(f.get("id") ?? "")).catch(() => null);
  revalidatePath("/", "layout");
  redirect(link && /^\/app(\/|$)/.test(link) && !link.includes("//") ? `/${locale}${link}` : `/${locale}/app/activity?tab=updates`);
}

/** Activity "Updates": mark every notification as read. */
export async function markNotificationsRead(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  await repo.markAllRead(v.id);
  revalidatePath("/", "layout");
  redirect(`/${locale}/app/activity?tab=updates`);
}

/** "What topic would you like for the next event?" on the Events tab (the home page until 13 Nov 2026) when no event is scheduled (UX review 13 Nov 2026,
 *  item 12). The topic is the option's index; one vote per member and topic. */
export async function voteEventTopic(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const topic = z.coerce.number().int().min(0).max(2).safeParse(f.get("topic"));
  if (topic.success) await repo.voteEventTopic(v.id, topic.data);
  revalidatePath(`/${locale}/app/events`);
  redirect(`/${locale}/app/events?topic=1#event-topics`);
}

/** Join or leave a group (UX review 13 Nov 2026, item 27). */
export async function setGroupMember(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const id = uuid.safeParse(f.get("program_id"));
  const slug = String(f.get("slug") ?? "").replace(/[^a-z0-9-]/g, "").slice(0, 80);
  // A closed group refuses the row (RLS, migration 0012): its members are added by an admin
  if (id.success) await repo.setGroupMember(v.id, id.data, f.get("on") === "1").catch(() => {});
  revalidatePath(`/${locale}/app/groups`);
  redirect(`/${locale}/app/groups${slug ? `/${slug}` : ""}`);
}

const SurveySchema = z.object({
  event_id: uuid,
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
  improve: z.string().trim().max(1000).optional(),
});

/** The short survey after an event (Mostafa, 13 Nov 2026): only a member who was registered or checked in, only after
 *  the event ended. The home card sends the rating alone and opens the event page for the two optional questions. */
export async function saveEventSurvey(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const r = SurveySchema.safeParse({
    event_id: f.get("event_id"), rating: f.get("rating"),
    comment: f.has("comment") ? String(f.get("comment") ?? "") : undefined,
    improve: f.has("improve") ? String(f.get("improve") ?? "") : undefined,
  });
  if (!r.success) redirect(`/${locale}/app/events`);
  const e = await repo.getEvent(r.data.event_id, v.id);
  const st = e?.my_registration?.status;
  const ended = !!e && Date.parse(e.ends_at) <= Date.now();
  if (!e || !ended || (st !== "registered" && st !== "attended")) redirect(`/${locale}/app/events/${r.data.event_id}`);
  await repo.saveSurvey(v.id, r.data.event_id, r.data);
  revalidatePath(`/${locale}/app`);
  redirect(`/${locale}/app/events/${r.data.event_id}?survey=${f.has("comment") ? "saved" : "1"}#survey`);
}
