import { z } from "zod";
import { JOB_SEARCH } from "@/lib/job-search";
import { toE164 } from "@/lib/phone";
import { checkbox, httpsUrl, list, optional, url } from "./shared";

/** The bio's length limit: the profile editor and the welcome page's "one sentence about you" (which shows the bio). */
export const BIO_MAX = 1500;

/** Profile editor (A13; docs/plans/M3.md section 2). avatar_url and cv_file are set by the upload routes only (decision 1). */
export const ProfileFields = z
  .object({
    full_name_ar: z.string().trim().max(120).default(""),
    full_name_en: z.string().trim().max(120).default(""),
    headline: optional(80),
    company: optional(120),
    sector: optional(80),
    sector_2: optional(80),
    sector_3: optional(80),
    city: optional(80),
    years_experience: z.string().trim().optional().transform((v) => (v ? v : null))
      .pipe(z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0).max(60)).nullable()),
    linkedin_url: url(300),
    cv_url: httpsUrl(600),
    // E.164 through toE164, the same normaliser the outbox, verification and webhook use (one stored format).
    phone: z.string().optional().transform((v) => (v?.trim() ? (toE164(v.trim()) ?? "") : null)).pipe(z.string().regex(/^\+\d{8,15}$/).nullable()),
    bio: optional(BIO_MAX),
    role_insight: optional(300),
    career_goals: list(10, 80),
    interests: list(10, 80),
    help_offers: list(8, 80),
    open_to_mentoring: checkbox,
    ai_opt_out: checkbox,
    // the private job-offers answer (UX review 13 Nov 2026, item 26)
    job_search: z.enum(JOB_SEARCH).optional().catch(undefined),
    mentor_request: checkbox,
    mentee_request: checkbox,
  });
const named = (p: { full_name_ar: string; full_name_en: string }, ctx: z.RefinementCtx) => {
  if (p.full_name_ar.length < 2 && p.full_name_en.length < 2) ctx.addIssue({ code: "custom", path: ["full_name_ar"], message: "name" });
};
export const ProfileSchema = ProfileFields.superRefine(named);
export type ProfileForm = z.output<typeof ProfileSchema>;

/** The fields each part of the profile saves (PLAN D92 and D93, lib/profile-sections.ts): a part's form holds only
 *  these, and saving it leaves every other field as it is. Chosen answers (goals, help, interests, challenges, job
 *  fields and roles) and the areas of expertise are read from the form by the action, not here. Since D93 nobody is
 *  asked about referrals or about sharing the phone after an accepted chat: both are on for every member. */
export const SECTION_SCHEMAS = {
  basics: ProfileFields.pick({ full_name_ar: true, full_name_en: true, headline: true, company: true, sector: true, sector_2: true, sector_3: true, city: true, years_experience: true, linkedin_url: true }).superRefine(named),
  // "From my experience" is no longer asked (Mostafa, 22 Nov): saving this part leaves an older answer as it is
  about: ProfileFields.pick({ bio: true }),
  help: ProfileFields.pick({ open_to_mentoring: true, mentor_request: true }),
  looking: ProfileFields.pick({ job_search: true, mentee_request: true }),
  contact: ProfileFields.pick({ phone: true, ai_opt_out: true }),
} as const;
/** A headline the profile writer applied on the About part (M5 decision 16): saved with it, only when present */
export const WriterHeadline = optional(80);
export type SavedSection = keyof typeof SECTION_SCHEMAS;
/** Areas of expertise (PLAN D93): at most this many short tags in the member's own words. */
export const EXPERTISE_MAX = 8;
