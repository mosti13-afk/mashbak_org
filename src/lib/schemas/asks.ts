import { z } from "zod";
import { uuid } from "./shared";

/* Asks and offers (spec 7.7, M6; docs/plans/M4.md decision 1). */

/** Browsers submit a textarea's line breaks as CRLF while maxLength counts each as one character: count them as one. */
const lf = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n") : v);

/** Tags split on commas, the Arabic comma and new lines; trimmed, empties dropped, each cut to 40, de-duplicated, the
 *  first 6 kept. Normalised rather than refused so a long tag never costs the member the post (review A4). */
const tags = z.string().optional()
  .transform((v) => [...new Set((v ?? "").split(/[,،\n]/).map((s) => s.trim().slice(0, 40).trim()).filter(Boolean))].slice(0, 6));

/** New post: kind, title 5 to 140, body up to 3000, up to 6 tags of up to 40 characters. */
export const AskSchema = z.object({
  kind: z.enum(["ask", "offer"]),
  title: z.string().trim().min(5).max(140),
  body: z.preprocess(lf, z.string().trim().max(3000).optional()).transform((v) => v ?? ""),
  tags,
});
export type AskForm = z.output<typeof AskSchema>;

/** createAsk's useActionState state: the error and the submitted text to put back in the form; n counts failed submits
 *  (the form is keyed by it so it remounts with the returned values). */
export type AskFormState = {
  error: "title" | "rate" | "invalid" | null;
  values: { kind: "ask" | "offer"; title: string; body: string; tags: string } | null;
  n: number;
};

/** Private reply to a post. */
export const AskReplySchema = z.object({ ask_id: uuid, message: z.preprocess(lf, z.string().trim().min(2).max(1500)) });

/** The author closes or reopens a post. */
export const AskStatusSchema = z.object({ id: uuid, status: z.enum(["open", "closed"]) });
