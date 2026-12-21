"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { DRAFT_MAX, DRAFT_MIN } from "@/lib/drafts";
import { isProfileSection } from "@/lib/profile-sections";
import { threeFields } from "@/lib/fields";
import { EXPERTISE_MAX, SECTION_SCHEMAS, WriterHeadline } from "@/lib/schemas/profile";
import { formInput } from "@/lib/schemas/shared";
import { requireMember } from "@/lib/session";
import { isJobField } from "@/lib/job-fields";
import { decodePrefs, isJobMode, isJobRegion, isJobType, prefsChange, prefsOf } from "@/lib/job-prefs";
import { chosen, ownWords } from "@/lib/profile-choices";
import { completeOnboarding } from "@/server/onboarding";
import { cvShareChange, cvShareFromShown } from "@/lib/cv-share";
import { withService } from "@/server/db";
import { JOB_SEARCH } from "@/lib/job-search";

// Profile editor (workstream A1, task A1.3), ported from the reference saveProfile (H/06-source-code/src/app/actions.ts).
// avatar_url and cv_file are set by the upload routes (decision 1); a phone change clears phone_verified_at in the
// database (protect_phone_verified, 0001), so the action never touches it.

const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(String(f.get("locale") ?? ""));

/** A company whose name, Arabic or Hebrew name, or alias equals the text (case-insensitive). Not exported: a "use server" export is callable from clients. */
async function matchCompany(viewerId: string, text: string) {
  const t = text.trim().toLowerCase();
  const list = await repo.listCompanies({ viewerId, q: text.trim() });
  return list.find((c) => c.name.toLowerCase() === t || c.aliases.includes(t) || c.name_ar?.toLowerCase() === t || c.name_he?.toLowerCase() === t) ?? null;
}

/**
 * Saves one part of the profile (PLAN D92, lib/profile-sections.ts): the form of a part holds only that part's fields,
 * so every other field stays as it is. A refused field returns to the part's page with the field named.
 */
export async function saveProfile(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const section = String(f.get("section") ?? "");
  const home = `/${locale}/app/profile`;
  if (!isProfileSection(section)) redirect(home);
  const back = (field: string) => redirect(`${home}/edit/${section}?error=${encodeURIComponent(field)}`);
  const pick = (name: string) => f.getAll(`${name}_opt`);
  let patch: Parameters<typeof repo.updateProfile>[1] = {};
  let challenges: string[] | null = null;
  let cvShare: boolean | null = null;
  let cvShareWas: boolean | null = null;

  if (section === "basics") {
    const r = SECTION_SCHEMAS.basics.safeParse(formInput(f));
    if (!r.success) return back(String(r.error.issues[0]?.path[0] ?? "form"));
    // The company field is free text with a datalist; a match links the profile to the company page (reference).
    const match = r.data.company ? await matchCompany(v.id, r.data.company) : null;
    // Three fields at most (PLAN D107, D125): a later field fills a gap before it, and the same field twice is one field
    const [sector, sector_2, sector_3] = threeFields(r.data.sector, r.data.sector_2, r.data.sector_3);
    patch = { ...r.data, sector, sector_2, sector_3, company: match?.name ?? r.data.company, company_id: match?.id ?? null };
  } else if (section === "about") {
    const r = SECTION_SCHEMAS.about.safeParse(formInput(f));
    if (!r.success) return back(String(r.error.issues[0]?.path[0] ?? "form"));
    // A headline is saved from here only when the profile writer applied one (the field is not on this part)
    const wh = WriterHeadline.safeParse(String(f.get("writer_headline") ?? ""));
    // Areas of expertise (PLAN D93): the member's own short tags, shown on the profile
    patch = { ...r.data, expertise: ownWords(f.get("expertise"), 60, v.expertise ?? []).slice(0, EXPERTISE_MAX), ...(wh.success && wh.data ? { headline: wh.data } : {}) };
  } else if (section === "help") {
    const r = SECTION_SCHEMAS.help.safeParse(formInput(f));
    if (!r.success) return back(String(r.error.issues[0]?.path[0] ?? "form"));
    const p = r.data;
    const shown = String(f.get("mentor_shown") ?? "");
    patch = {
      help_offers: chosen("help", locale, pick("help"), f.get("help_other"), 8, v.help_offers),
      // Mentoring (Mostafa, 13 Nov 2026): an approved mentor may turn it off; anyone else asks, and an admin decides.
      // Only the switch the form showed counts: an approval given while the form was open is not turned off by it.
      ...(v.open_to_mentoring && shown === "approved" && !p.open_to_mentoring ? { open_to_mentoring: false } : {}),
      ...(!v.open_to_mentoring && shown === "request" ? { mentor_requested_at: p.mentor_request ? (v.mentor_requested_at ?? new Date().toISOString()) : null } : {}),
    };
  } else if (section === "looking") {
    // What the member is looking for (PLAN D91, D93): private, read by Mashbakni and the suggestions before the CV.
    // Goals, challenges and interests are saved here too; members do not see them.
    const r = SECTION_SCHEMAS.looking.safeParse(formInput(f));
    patch = {
      career_goals: chosen("goals", locale, pick("goals"), f.get("goals_other"), 10, v.career_goals),
      interests: chosen("interests", locale, pick("interests"), f.get("interests_other"), 10, v.interests),
      job_fields: [...new Set(f.getAll("job_fields").map(String).filter(isJobField))].slice(0, 8),
      job_roles: ownWords(f.get("job_roles")).slice(0, 8),
      // Work preferences (PLAN D95): known values only; nothing ticked means anything suits
      job_regions: [...new Set(f.getAll("job_regions").map(String).filter(isJobRegion))],
      job_modes: [...new Set(f.getAll("job_modes").map(String).filter(isJobMode))],
      job_types: [...new Set(f.getAll("job_types").map(String).filter(isJobType))],
      job_manage: f.get("job_manage") === "yes" ? "yes" : f.get("job_manage") === "no" ? "no" : null,
      ...(r.success && r.data.job_search ? { job_search: r.data.job_search } : {}),
      // "I'm looking for a mentor" (PLAN D108): the day it was switched on is kept; off clears it
      ...(r.success ? { mentee_requested_at: r.data.mentee_request ? (v.mentee_requested_at ?? new Date().toISOString()) : null } : {}),
    };
    challenges = chosen("challenges", locale, pick("challenges"), f.get("challenges_other"), 7, v.current_interests);
  } else {
    const r = SECTION_SCHEMAS.contact.safeParse(formInput(f));
    if (!r.success) return back(String(r.error.issues[0]?.path[0] ?? "form"));
    patch = r.data;
    // The CV consent (PLAN D118): only when the form showed the switch, and only a change is recorded, with its time
    // Compared with what the form showed (cv_share_was), not with the database: a Yes given on Home in another tab
    // after this form opened is not turned into a No by saving a phone number here
    if (f.get("cv_share_shown") === "1") {
      cvShareWas = cvShareFromShown(f.get("cv_share_was"));
      cvShare = cvShareChange(cvShareWas, ["on", "true", "1"].includes(String(f.get("cv_share") ?? "")));
    }
  }

  try {
    if (Object.keys(patch).length) await repo.updateProfile(v.id, patch);
    // Challenges are not in the member's own patch (protected like the onboarding answers): the service pool writes them
    if (challenges) await completeOnboarding(v.id, challenges);
    // Server-only like the news answer: a member cannot set the time of their own consent
    // ... and only while the database still holds what the form showed (a newer answer is never overwritten)
    if (cvShare !== null) await withService((c) => c.query("update profiles set cv_share = $2, cv_share_at = now() where id = $1 and cv_share is not distinct from $3", [v.id, cvShare, cvShareWas]));
  } catch (e) {
    console.error(`[profile] ${section} not saved`, e);
    return back("form");
  }
  revalidatePath("/", "layout");
  redirect(`${home}?saved=${section}`);
}

/**
 * Saves an About me that Mashbakni suggested in the chat (PLAN D95), when the member presses "Save to my profile"
 * under the answer. The text comes from the page, so it is checked like the About part of the form: the member's own
 * bio only, trimmed, of a suggestion's length. Nothing else on the profile changes.
 */
export async function saveAbout(text: string, localeIn: string): Promise<{ ok: boolean }> {
  const locale = LocaleField.parse(String(localeIn ?? ""));
  const v = await requireMember(locale);
  const r = SECTION_SCHEMAS.about.safeParse({ bio: typeof text === "string" ? text.replace(/\s+/g, " ") : "" });
  const bio = r.success ? r.data.bio : null;
  if (!bio || bio.length < DRAFT_MIN || bio.length > DRAFT_MAX) return { ok: false };
  try {
    await repo.updateProfile(v.id, { bio });
  } catch (e) {
    console.error("[profile] suggested about not saved", e);
    return { ok: false };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * "Undo" on the note under a Mashbakni answer (PLAN D95): puts the work preferences Mashbakni just saved back to what
 * they were. `code`: what was saved and, after "|", what those kinds held before, as the chat page got them
 * (lib/job-prefs decodePrefs reads only known kinds and values); only the member's own four preference fields can
 * change. Refused when the profile no longer holds what was saved (the member changed it since, on the profile or in
 * another tab): an old note never overwrites a newer choice.
 */
export async function undoPrefs(code: string, localeIn: string): Promise<{ ok: boolean }> {
  const locale = LocaleField.parse(String(localeIn ?? ""));
  const v = await requireMember(locale);
  const [savedCode, beforeCode] = (typeof code === "string" ? code : "").split("|");
  const saved = decodePrefs(savedCode);
  const before = decodePrefs(beforeCode);
  if (!saved || !before || prefsChange(prefsOf(v), saved)) return { ok: false };
  // only the kinds that save touched
  for (const k of Object.keys(before) as (keyof typeof before)[]) if (!(k in saved)) delete before[k];
  if (!Object.keys(before).length) return { ok: false };
  try {
    await repo.updateProfile(v.id, before);
  } catch (e) {
    console.error("[profile] work preferences not put back", e);
    return { ok: false };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

/** "Are you open to job offers?", yes or no, from the card on the Jobs page (Mostafa, 15 Nov 2026; before: the home
 *  page card of the UX review of 13 Nov, item 26). Private to the member. `back=jobs` returns to the Jobs page. */
export async function setJobSearch(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const answer = z.enum(JOB_SEARCH).safeParse(f.get("job_search"));
  if (answer.success) await repo.updateProfile(v.id, { job_search: answer.data });
  revalidatePath(`/${locale}/app`, "layout");
  redirect(f.get("back") === "jobs" ? `/${locale}/app/jobs` : `/${locale}/app`);
}
