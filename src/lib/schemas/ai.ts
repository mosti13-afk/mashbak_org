import { z } from "zod";
import { uuid } from "./shared";

/* Mashbakni requests (docs/plans/M5.md section 2, decisions 10, 15 and 16). JSON bodies of the three /api/mashbakni
   routes. Every string is CRLF-normalised, then trimmed, then counted (lesson g). */

const lf = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n") : v);
const text = (min: number, max: number) => z.preprocess(lf, z.string().trim().min(min).max(max));
const locale = z.enum(["ar", "en", "he"]);

/** Chat: 1 to 12 messages of 1 to 2000 characters, the first and the last from the member. */
export const ChatRequestSchema = z.object({
  requestId: uuid,
  locale,
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: text(1, 2000) }))
    .min(1).max(12)
    .refine((m) => m[0]?.role === "user" && m[m.length - 1]?.role === "user", { message: "first and last message must be the member's" }),
  /** The newest message came from a question the app filled in (a job page, the home page): it may hold text other
   *  people wrote, so no work preference is saved from it (PLAN D95). */
  prefilled: z.boolean().optional(),
});
export type ChatRequest = z.output<typeof ChatRequestSchema>;

/** Referral request draft for a job and a chosen insider. */
export const PitchRequestSchema = z.object({ requestId: uuid, locale, jobId: uuid, insiderId: uuid });
export type PitchRequest = z.output<typeof PitchRequestSchema>;

/** Profile writer: the member's notes and the current form values. */
export const ProfileRequestSchema = z.object({
  requestId: uuid,
  locale,
  notes: text(0, 2500),
  headline: text(0, 120),
  company: text(0, 120),
  sector: text(0, 80),
  years: z.string().trim().regex(/^\d{0,2}$/),
});
export type ProfileRequest = z.output<typeof ProfileRequestSchema>;
