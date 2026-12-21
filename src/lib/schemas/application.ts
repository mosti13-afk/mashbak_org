import { z } from "zod";
import { threeFields } from "@/lib/fields";
import { isLinkedInUrl, normalizeLinkedIn } from "@/lib/linkedin";

/** Today's calendar date in Asia/Jerusalem, YYYY-MM-DD. */
export const jerusalemToday = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(now);

/** Whole years between two YYYY-MM-DD dates. */
export function ageOn(dob: string, today: string): number {
  const [y, m, d] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

/** Digits with one leading +; a local Israeli 0XXXXXXXXX becomes +972XXXXXXXXX. */
export function normalizePhone(raw: string): string {
  const s = raw.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  return /^0\d{8,9}$/.test(s) ? `+972${s.slice(1)}` : s;
}

/** Years-of-experience dropdown keys (YEARS_OF_EXPERIENCE list and the reference's legacy keys) to a number. */
export const YEARS_TO_NUMBER: Record<string, number> = {
  "0-2": 1, "3-5": 4, "6-9": 7, "10-plus": 12,
  "من 0 إلى 2 سنوات": 1, "من 3 إلى 5 سنوات": 4, "من 6 إلى 9 سنوات": 7, "10 سنوات فأكثر": 12,
};

export { isLinkedInUrl } from "@/lib/linkedin";

const req = (max: number) => z.string().trim().min(1).max(max);
const checkbox = z.union([z.literal("on"), z.literal("true")]).optional().transform((v) => v !== undefined);
const yesNo = z.enum(["true", "false"]).transform((v) => v === "true");

export const ApplicationSchema = z
  .object({
    full_name: z.string().trim().min(2).max(50),
    email: z.email().max(80).transform((s) => s.toLowerCase()),
    phone: z.string().transform(normalizePhone).pipe(z.string().regex(/^\+?\d{9,15}$/)),
    city: req(80),
    date_of_birth: z.iso.date(),
    academic_title: req(80),
    gender: z.enum(["male", "female"]),
    headline: z.string().trim().min(2).max(60),
    company: req(120),
    years: z.string().refine((k) => Object.hasOwn(YEARS_TO_NUMBER, k) || /^\d{1,2}$/.test(k)), // hasOwn: "constructor" is not a choice (R16)
    sector: req(80),
    // Up to two more fields (PLAN D125), optional; repeats are dropped in toApplicationInput
    sector_2: z.string().trim().max(80).optional(),
    sector_3: z.string().trim().max(80).optional(),
    is_manager: yesNo,
    // no longer asked (product decision 11 Nov 2026); stored as null
    mentoring_participated: z.enum(["true", "false"]).optional().transform((v) => (v === undefined ? null : v === "true")),
    // required since 11 Nov 2026: the team checks each application against the LinkedIn profile
    // Whatever was pasted (the address, the address inside the app's share sentence, or the profile name) becomes one
    // clean address (15 Nov 2026, lib/linkedin.ts)
    linkedin_url: z.string().trim().min(1).max(600)
      .transform((v) => normalizeLinkedIn(v) ?? "")
      .pipe(z.url().refine(isLinkedInUrl)),
    motivation: z.string().trim().max(3000).default(""),
    referral_source: z.string().trim().max(40).optional().transform((v) => v || null),
    whatsapp_opt_in: checkbox,
    sms_opt_in: checkbox,
    privacy: z.literal("on"),
    // PLAN D120 (Fadi's review, 9 Dec 2026): optional; joining no longer depends on consent to news and summaries
    channels_consent: checkbox,
    // PLAN D122: the application came from the conference card (/application?for=conference); anything else is null
    came_for: z.string().optional().transform((v) => (v === "conference" ? ("conference" as const) : null)),
  })
  .superRefine((a, ctx) => {
    if (ageOn(a.date_of_birth, jerusalemToday()) < 18) ctx.addIssue({ code: "custom", path: ["date_of_birth"], message: "under_18" });
  });
export type ApplicationForm = z.output<typeof ApplicationSchema>;

/** FormData to schema input (every field as a string, absent checkboxes undefined). */
export function applicationFromForm(f: FormData): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const k of Object.keys(ApplicationSchema.shape)) {
    const v = f.get(k);
    out[k] = typeof v === "string" ? v : undefined;
  }
  return out;
}

/** Schema output to the repo input (decision 9). */
export function toApplicationInput(a: ApplicationForm, locale: "ar" | "en" | "he") {
  const [sector, sector_2, sector_3] = threeFields(a.sector, a.sector_2, a.sector_3);
  return {
    full_name: a.full_name, email: a.email, phone: a.phone, city: a.city, headline: a.headline, company: a.company,
    sector: sector ?? a.sector, sector_2, sector_3, years_experience: Object.hasOwn(YEARS_TO_NUMBER, a.years) ? YEARS_TO_NUMBER[a.years] : Number.parseInt(a.years, 10),
    linkedin_url: a.linkedin_url, motivation: a.motivation, referral_source: a.referral_source, age_confirmed: true,
    date_of_birth: a.date_of_birth, gender: a.gender, academic_title: a.academic_title, is_manager: a.is_manager,
    mentoring_participated: a.mentoring_participated, locale, whatsapp_opt_in: a.whatsapp_opt_in, sms_opt_in: a.sms_opt_in,
    news_consent: a.channels_consent,
    came_for: a.came_for,
  };
}
