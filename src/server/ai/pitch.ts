import "server-only";
import type { Locale } from "@/i18n/config";
import { count } from "@/i18n/count";
import { assistantDict, fmt } from "@/i18n/member";
import { repo } from "@/lib/data";
import { fieldsOf } from "@/lib/fields";
import { ANTHROPIC_MODEL } from "@/lib/env";
import type { Profile } from "@/lib/types";
import { aiOnce, textOf } from "./once";

// Referral request draft (docs/plans/M5.md decision 16), ported from H/06-source-code/src/app/api/mashbakni/pitch/route.ts.
// The template (pitch.fallback, moved verbatim) when AI is off, at the cap or the daily limit, on timeout (20 s), error
// or refusal. The job and the insider are read as the viewer (RLS): a job the viewer cannot see gives an empty text.

const LANG = { ar: "Arabic", en: "English", he: "Hebrew" } as const;
const nameOf = (p: { full_name_ar?: string | null; full_name_en?: string | null }, l: Locale) =>
  ((l === "en" ? p.full_name_en || p.full_name_ar : p.full_name_ar || p.full_name_en) ?? "").trim();
const clip = (s: string | null | undefined, n: number) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** Gender-inclusive wording in Arabic and Hebrew (review 16 Nov 2026, AI-12), shared with the profile writer. */
export const GENDER_RULES = `In Arabic, address the reader without gender: a noun or a verbal noun in place of a command or a gendered adjective ("يسعدني الحصول على نصيحة", not "أرسل" or "أرسلي"), never a slash form ("عزيزي/تي"). In Hebrew, use the plural or an infinitive ("אשמח לשמוע", "אפשר לשלוח") and never a slash form ("את/ה").`;

export async function draftPitch(viewer: Profile, jobId: string, insiderId: string, locale: Locale, requestId: string): Promise<{ text: string; ai: boolean }> {
  const v = viewer;
  const [job, insider] = await Promise.all([repo.getJob(jobId, v.id), repo.getMember(insiderId, v.id).catch(() => null)]);
  if (!job) return { text: "", ai: false };
  const P = assistantDict[locale].pitch;
  const fallback = fmt(P.fallback, {
    first: insider ? nameOf(insider, locale).split(" ")[0] : "", name: nameOf(v, locale), headline: v.headline ?? "",
    atCompany: v.company ? fmt(P.atCompany, { company: v.company }) : "", job: job.title, company: job.company, years: v.years_experience ?? "",
    // The number with its noun in the right form ("12 سنة", not "12 سنوات"); the Arabic template uses it (D68)
    yearsText: v.years_experience != null ? count(locale, "year", v.years_experience) : "",
  });

  const r = await aiOnce({
    kind: "pitch", memberId: v.id, requestId,
    fake: () => fallback,
    read: (m) => (m.stop_reason === "max_tokens" && !textOf(m) ? null : textOf(m).slice(0, 1500) || null),
    params: () => ({
      model: ANTHROPIC_MODEL, max_tokens: 1000, output_config: { effort: "low" },
      system: `You write short referral requests between members of Mashbak, a community of Arab professionals. Write in ${LANG[locale]}. 4 to 6 short lines, warm and specific, no flattery, no long dashes, no emojis. Mention one concrete reason the member fits the role. End by asking for a referral or a quick tip. Never invent facts that are not in the input. ${GENDER_RULES} The recipient's gender is not known. Output only the message.`,
      messages: [{ role: "user", content: `Insider (recipient): ${insider ? `${nameOf(insider, locale)}, ${clip(insider.headline, 120)} at ${clip(insider.company ?? job.company, 80)}` : "a member at the company"}
Member (sender): ${nameOf(v, locale)}; title: ${clip(v.headline, 120)}; company: ${clip(v.company, 80)}; sector: ${clip(fieldsOf(v).join(", "), 120)}; years: ${v.years_experience ?? ""}; goals: ${clip((v.career_goals ?? []).join(", "), 300)}; bio: ${clip(v.bio, 400)}
Job: ${clip(job.title, 120)} at ${clip(job.company, 80)}; location: ${clip(job.location ?? job.city, 60)}; managerial: ${job.is_managerial ? "yes" : "no"}; description: ${clip(job.description, 1200)}` }],
    }),
  });
  return r ? { text: r.value, ai: true } : { text: fallback, ai: false };
}
