"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { JOB_GOAL, MENTORING_OPTION, NONE_OPTION, replaceOptions, withoutNone } from "@/lib/onboarding-answers";
import { BIO_MAX } from "@/lib/schemas/profile";
import { requireMember } from "@/lib/session";
import { completeOnboarding } from "@/server/onboarding";

// Onboarding (product decision 11 Nov 2026; three questions since 13 Nov 2026): questions after joining, so Mashbakni knows the member's goals,
// challenges, target companies and what they can offer. Choices arrive as option indexes and are stored as the label
// in the member's language (the profile fields are free text): goals -> career_goals, challenges ->
// current_interests, the career goal in the member's own words -> first in career_goals, help -> help_offers. The page
// shows the saved options as ticked chips, so the ticked chips replace them (lib/onboarding-answers.ts); the member's
// own goals and help offers, written in the profile, stay. Since PLAN D92 (17 Nov 2026) the answers are changed later in
// the profile's parts (actions/profile.ts); the welcome page is gone, and only the pop-up posts here.

const LocaleField = z.enum(locales).catch(defaultLocale);
const line = (f: FormData, name: string) => String(f.get(name) ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
const uniq = (a: string[], max: number) => [...new Set(a.map((s) => s.trim()).filter(Boolean))].slice(0, max);
const ticked = (f: FormData, name: string) => f.getAll(name).map(Number);

export async function saveOnboarding(f: FormData): Promise<void> {
  const locale: Locale = LocaleField.parse(String(f.get("locale") ?? ""));
  const v = await requireMember(locale);
  const b = `/${locale}/app`;
  // The pop-up (12 Nov 2026) cannot be skipped: it is finished only when every question has an answer. The welcome
  // page, which members use later to change their answers, saves whatever is ticked.
  const wizard = !!f.get("wizard");
  const other = String(f.get("challenge_other") ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  const goals = uniq([line(f, "goal"), ...replaceOptions("goals", locale, v.career_goals, ticked(f, "goals"))], 10);
  // "Career mentoring" (help option 4) is a request to be a mentor, which an admin approves (Mostafa, 13 Nov 2026):
  // it is not saved as an offer, so the profile does not show it before the approval
  const mentorAsked = ticked(f, "help").includes(MENTORING_OPTION);
  const help = uniq(replaceOptions("help", locale, v.help_offers, withoutNone("help", ticked(f, "help")).filter((i) => i !== MENTORING_OPTION)), 8);
  const helpNone = ticked(f, "help").includes(NONE_OPTION.help!);
  const challenges = uniq([...replaceOptions("challenges", locale, [], withoutNone("challenges", ticked(f, "challenges"))), other], 7);
  const challengeNone = ticked(f, "challenges").includes(NONE_OPTION.challenges!);
  // "One sentence about you" is the profile's bio, which other members read; an empty answer keeps the current one.
  // The field shows the current bio, so it takes the profile editor's limit (BIO_MAX): a shorter one cut longer bios.
  // Browsers send textarea line breaks as CRLF; counted as two characters they would push a full bio past the limit.
  const bio = String(f.get("bio") ?? "").replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").trim().slice(0, BIO_MAX);
  // "Are you open to job offers?" left the questions (PLAN D92, Mostafa 17 Nov 2026): the goal "A new job" answers it
  // with yes; everyone else is asked once on the Jobs page. An answer already given stays.
  const wantsJob = ticked(f, "goals").includes(JOB_GOAL) && !v.job_search;
  if (wizard && !(goals.length && (challenges.length || challengeNone) && (help.length || helpNone || mentorAsked))) redirect(`${b}?onboarding=incomplete`);
  try {
    await repo.updateProfile(v.id, { career_goals: goals, help_offers: help, ...(bio ? { bio } : {}), ...(wantsJob ? { job_search: "yes" as const } : {}),
      ...(mentorAsked && !v.open_to_mentoring && !v.mentor_requested_at ? { mentor_requested_at: new Date().toISOString() } : {}) });
    await completeOnboarding(v.id, challenges);
  } catch {
    redirect(`${b}?onboarding=failed`);
  }
  revalidatePath("/", "layout");
  redirect(`${b}?welcome=1`);
}
