"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { isBlockedCompany } from "@/lib/blocked-companies";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { undoCheckin } from "@/lib/data/pg/admin-attention";
import { formObject } from "@/lib/schemas/admin";
import { CheckinSchema, CompanySchema, EventSchema, JobModerationSchema } from "@/lib/schemas/admin-ops";
import { requireAdmin } from "@/lib/session";
import type { EventItem } from "@/lib/types";
import { eventSnapshot, onEventSaved } from "@/server/notify/event-changes";
import { onWaitlistPromoted } from "@/server/notify/hooks";
import { deleteObject, deletePrefix, putObject } from "@/server/storage";
import { toCover } from "@/server/storage/images";
import { setEventCover } from "@/server/storage/profile-files";
import { backPath, withFlags } from "./back";

// Admin events, check-in, jobs, companies and account deletion (docs/plans/M3.md tasks A3.2 to A3.4), ported from
// H/06-source-code/src/app/actions.ts lines 351 to 379 and 479 to 513. Each one: requireAdmin, zod parse of the FormData,
// repo call (the repo writes the audit row), hook after the commit, revalidate, redirect with query flags.

const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(String(f.get("locale") ?? ""));
const Uuid = z.uuid();
const done = () => revalidatePath("/", "layout");

/** `back` hidden field: a path inside this locale's admin area (keeps list filters), else the fallback. */
const back = (f: FormData, locale: Locale, fallback: string) => backPath(f, locale, "admin", fallback);
/** Hooks never throw by contract; the catch keeps a broken hook from turning a saved change into an error page. */
const quietly = (p: Promise<void>) => p.catch(() => undefined);

// ---------- events (D4, decisions 5 and 6) ----------
export async function saveEvent(f: FormData) {
  const locale = loc(f);
  const admin = await requireAdmin(locale);
  const raw = formObject(f);
  // The form has one field for the name, the description and the place (12 Nov 2026): the text is saved for all three
  // languages, so every member reads what the admin wrote.
  for (const base of ["title", "description", "location"] as const) {
    if (typeof raw[base] === "string") for (const l of ["ar", "en", "he"]) raw[`${base}_${l}`] = raw[base];
  }
  const editing = Uuid.safeParse(raw.id).success;
  const formPath = editing ? `/${locale}/admin/events/${raw.id}?tab=details` : `/${locale}/admin/events/new`;
  const r = EventSchema.safeParse(raw);
  if (!r.success) {
    const issue = r.error.issues[0];
    const code = issue?.message === "before_start" || issue?.message === "after_start" ? issue.message
      : issue?.path[0] === "online_url" ? "online" : "1";
    redirect(withFlags(formPath, { error: code }));
  }
  const d = r.data;
  const e: EventItem = {
    id: d.id ?? "",
    title: { ar: d.title_ar, en: d.title_en, he: d.title_he },
    description: { ar: d.description_ar, en: d.description_en, he: d.description_he },
    location: { ar: d.location_ar, en: d.location_en, he: d.location_he },
    cover_url: d.cover_url, is_online: d.is_online, online_url: d.online_url,
    starts_at: d.starts_at, ends_at: d.ends_at, capacity: d.capacity, status: d.status, members_only: d.members_only, created_at: "",
    registration_ends_at: d.registration_ends_at, waitlist_enabled: d.waitlist_enabled,
    cancellation_deadline_hours: d.cancellation_deadline_hours, send_24h_reminder: d.send_24h_reminder, send_2h_reminder: d.send_2h_reminder, snake_game: d.snake_game,
    program_id: d.program_id, recap: d.recap,
  };
  // Cancelled, or a new time or place: registered and waitlisted members are told once (BUG-05, ADM-08). The form may
  // send notify_change=0 when the admin chose not to tell them about a change; a cancellation is always told.
  const before = editing ? await eventSnapshot(String(raw.id)) : null;
  const { id, promoted } = await repo.upsertEvent(e);
  if (promoted.length) await quietly(onWaitlistPromoted(id, promoted));
  if (before) await onEventSaved(before, { tellChange: f.get("notify_change") !== "0" });
  // A photo chosen on the new-event form (12 Nov 2026) is stored like the cover upload: whole, WebP. A photo that
  // cannot be read does not stop the event from being saved; the admin can upload another one on the event page.
  const photo = f.get("cover");
  if (photo instanceof File && photo.size > 0 && photo.size <= 4 * 1024 * 1024) {
    await quietly((async () => {
      const webp = await toCover(Buffer.from(await photo.arrayBuffer()));
      const object = `events/${id}/${randomUUID()}.webp`;
      await putObject(object, webp, "image/webp");
      const prev = await setEventCover(id, object, admin.id);
      if (prev) await deleteObject(prev).catch(() => undefined);
    })());
  }
  done();
  redirect(`/${locale}/admin/events/${id}?tab=details&saved=1${promoted.length ? `&promoted=${promoted.length}` : ""}`);
}

export async function deleteEvent(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const id = Uuid.safeParse(f.get("id"));
  if (!id.success) redirect(`/${locale}/admin/events?error=1`);
  await repo.deleteEvent(id.data);
  await deletePrefix(`events/${id.data}/`).catch(() => 0);
  done();
  redirect(`/${locale}/admin/events?deleted=1`);
}

/** POST only (decision 6): the QR link opens the check-in tab with the code filled in; the admin confirms here. */
export async function checkinTicket(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const eventId = Uuid.safeParse(f.get("event_id"));
  if (!eventId.success) redirect(`/${locale}/admin/events?error=1`);
  const b = `/${locale}/admin/events/${eventId.data}?tab=checkin`;
  const r = CheckinSchema.safeParse(formObject(f));
  if (!r.success) redirect(`${b}&result=bad`);
  const res = await repo.checkin(r.data.event_id, r.data.code);
  done();
  // From the registrations list ("mark by name"): stay on the list, the row now shows the time
  if (f.get("list") === "1" && res.ok) redirect(`/${locale}/admin/events/${eventId.data}?tab=registrations`);
  // R27: only the result kind and the code travel in the URL; the page re-reads the name and status server side
  const code = encodeURIComponent(r.data.code);
  // R8: a waitlisted ticket is not checked in; the page says so with the name read from the ticket
  redirect(res.ok ? `${b}&result=${res.already ? "dup" : "ok"}&code=${code}` : res.reason === "waitlist" ? `${b}&result=waitlist&code=${code}` : `${b}&result=bad`);
}

/** Undo a check-in tapped by mistake on the registrations list (ADM-10, 16 Nov 2026): two minutes, audited. */
export async function undoCheckinAction(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const eventId = Uuid.safeParse(f.get("event_id"));
  const regId = Uuid.safeParse(f.get("registration_id"));
  if (!eventId.success) redirect(`/${locale}/admin/events?error=1`);
  const ok = regId.success ? await undoCheckin(eventId.data, regId.data) : false;
  done();
  redirect(`/${locale}/admin/events/${eventId.data}?tab=registrations&undo=${ok ? "ok" : "late"}`);
}

/** Door helpers of an event (13 Nov 2026): add a member by email, or remove one. */
export async function setEventHelper(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const id = Uuid.safeParse(f.get("event_id"));
  if (!id.success) redirect(`/${locale}/admin/events?error=1`);
  const on = f.get("on") === "1";
  const email = z.string().trim().email().max(254).safeParse(f.get("email"));
  const memberId = Uuid.safeParse(f.get("member_id"));
  const who = memberId.success ? { memberId: memberId.data } : email.success ? { email: email.data } : null;
  const res = who ? await repo.setEventHelper(id.data, who, on) : "not_found";
  done();
  redirect(`/${locale}/admin/events/${id.data}?tab=checkin&helper=${res === "ok" ? (on ? "added" : "removed") : "error"}`);
}

/** After a capacity change: the earliest waitlisted members get the free seats and event_promoted. */
export async function promoteWaitlist(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const id = Uuid.safeParse(f.get("id"));
  if (!id.success) redirect(`/${locale}/admin/events?error=1`);
  const promoted = await repo.promoteWaitlist(id.data);
  if (promoted.length) await quietly(onWaitlistPromoted(id.data, promoted));
  done();
  redirect(`/${locale}/admin/events/${id.data}?tab=registrations&promoted=${promoted.length}`);
}

// ---------- jobs (D5, Q27: member jobs publish immediately, admins moderate afterwards) ----------
export async function adminToggleJob(f: FormData) {
  const locale = loc(f);
  const v = await requireAdmin(locale);
  const to = back(f, locale, `/${locale}/admin/jobs`);
  const r = JobModerationSchema.safeParse(formObject(f));
  if (!r.success) redirect(withFlags(to, { error: "1" }));
  await repo.setJobOpen(r.data.id, v.id, r.data.open, true);
  done();
  redirect(withFlags(to, { saved: "1" }));
}

export async function adminDeleteJob(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const to = back(f, locale, `/${locale}/admin/jobs`);
  const id = Uuid.safeParse(f.get("id"));
  if (!id.success) redirect(withFlags(to, { error: "1" }));
  await repo.deleteJob(id.data);
  done();
  redirect(withFlags(to, { deleted: "1" }));
}

// ---------- companies (D6 manual part; Sync now arrives in M4) ----------
export async function saveCompany(f: FormData) {
  const locale = loc(f);
  const v = await requireAdmin(locale);
  const b = `/${locale}/admin/companies`;
  const r = CompanySchema.safeParse(formObject(f));
  if (!r.success) redirect(`${b}?error=${r.error.issues[0]?.path[0] === "slug" ? "slug" : "1"}`);
  const c = r.data;
  if (isBlockedCompany({ names: [c.name, c.name_ar, c.name_he, ...c.aliases], urls: [c.website, c.careers_url] })) redirect(`${b}?error=blocked`);
  // As the reference: the names themselves count as spellings, so a profile company typed in any language matches.
  const aliases = [...new Set([c.name, c.name_ar, c.name_he, ...c.aliases].filter((s): s is string => !!s).map((s) => s.toLowerCase()))];
  let ok = true;
  try {
    await repo.upsertCompany({
      id: c.id ?? undefined, slug: c.slug, name: c.name, name_ar: c.name_ar, name_he: c.name_he, aliases, logo_url: c.logo_url,
      website: c.website, sector: c.sector, careers_url: c.careers_url, location_filter: c.location_filter, sync_enabled: c.sync_enabled, is_partner: c.is_partner,
    }, v.id);
  } catch (e) {
    if ((e as { code?: string }).code !== "23505") throw e;
    ok = false; // slug already taken
  }
  if (!ok) redirect(`${b}?error=slug`);
  done();
  redirect(`${b}?saved=1&at=${encodeURIComponent(c.slug)}#${c.slug}`); // at: the list opens on this company's page
}

export async function deleteCompany(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const id = Uuid.safeParse(f.get("id"));
  if (!id.success) redirect(`/${locale}/admin/companies?error=1`);
  await repo.deleteCompany(id.data);
  done();
  redirect(`/${locale}/admin/companies?deleted=1`);
}

// ---------- account deletion (Q31, decision 12) ----------
export async function adminDeleteMember(f: FormData) {
  const locale = loc(f);
  const v = await requireAdmin(locale);
  const to = back(f, locale, `/${locale}/admin/members`);
  const id = Uuid.safeParse(f.get("id"));
  if (!id.success) redirect(withFlags(to, { error: "1" }));
  if (id.data === v.id) redirect(withFlags(to, { error: "self" }));
  // R28: a double submit finds the account already gone (not_found): a notice instead of an error page
  let prefixes: string[];
  let promoted: { eventId: string; memberIds: string[] }[];
  try {
    ({ prefixes, promoted } = await repo.deleteMemberAccount(id.data));
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "account deletion failed", error: e instanceof Error ? e.message : "unknown" }));
    redirect(withFlags(to, { error: "1" }));
  }
  // R3: seats the member held went to the waitlist inside the deletion; tell the promoted members
  for (const p of promoted) if (p.memberIds.length) await quietly(onWaitlistPromoted(p.eventId, p.memberIds));
  for (const p of prefixes) {
    await deletePrefix(p).catch((e) =>
      console.error(JSON.stringify({ severity: "ERROR", message: "account deletion: storage prefix not deleted", error: e instanceof Error ? e.message : "unknown" })),
    );
  }
  done();
  redirect(withFlags(to, { deleted: "1" }));
}
