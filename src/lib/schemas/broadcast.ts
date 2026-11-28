import { z } from "zod";
import type { BroadcastAudience } from "@/lib/types";
import { checkbox } from "./shared";

/* Admin broadcast (D3 broadcast part, D8; docs/plans/M4.md decision 11). */

const LINK = /^\/app(\/[A-Za-z0-9\-._~/?=&%]*)?$/;
/** Browsers submit a textarea's line breaks as CRLF while maxLength counts each as one character: count them as one. */
const lf = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n") : v);

export const BroadcastSchema = z.object({
  title: z.string().trim().min(2).max(140),
  message: z.preprocess(lf, z.string().trim().min(2).max(3000)),
  /** all | mentors | sector:<1 to 80 characters>. */
  audience: z.union([z.enum(["all", "mentors"]), z.string().regex(/^sector:.{1,80}$/s)]).transform((v) => v as BroadcastAudience),
  /** Internal link: empty = null, else /app or /app/..., at most 200 characters, no "//". */
  link: z.string().trim().max(200).optional()
    .transform((v) => v || null)
    .pipe(z.string().regex(LINK).refine((v) => !v.includes("//")).nullable()),
  email: checkbox,
  whatsapp: checkbox,
  /** One per form mount (review A3, D7): a second submit of the same form finds the first broadcast instead of sending twice. */
  nonce: z.uuid(),
});
export type BroadcastForm = z.output<typeof BroadcastSchema>;
