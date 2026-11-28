import { z } from "zod";

/* Field helpers shared by the M3 form schemas (docs/plans/M3.md section 2). Every form value arrives as a string. */

/** Present ("on", "true" or "1") = true, absent = false. */
export const checkbox = z.enum(["on", "true", "1"]).optional().transform((v) => v !== undefined);
/** Trimmed text up to max characters; empty = null. */
export const optional = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);
/** "1" | "0" to boolean (accept and open buttons). */
export const flag = z.enum(["1", "0"]).transform((v) => v === "1");
export const uuid = z.uuid();
/** A uuid or empty; empty = null. */
export const optUuid = z.union([z.literal(""), z.uuid()]).optional().transform((v) => v || null);

/** Comma (also the Arabic comma) or new-line separated values: trimmed, empties dropped, de-duplicated; at most max values of at most each characters. */
export const list = (max: number, each: number) =>
  z.string().optional()
    .transform((v) => [...new Set((v ?? "").split(/[,،\n]/).map((s) => s.trim()).filter(Boolean))])
    .pipe(z.array(z.string().max(each)).max(max));

/** The application's LinkedIn rule: empty = null, https:// added when no scheme is given, then a URL of at most max characters. */
export const url = (max: number) =>
  z.string().trim().max(max).optional()
    .transform((v) => (!v ? null : /^https?:\/\//i.test(v) ? v : `https://${v}`))
    .pipe(z.url({ protocol: /^https?$/ }).nullable());
/** Same as url(), and the result must be https://. */
export const httpsUrl = (max: number) =>
  z.string().trim().max(max).optional()
    .transform((v) => (!v ? null : /^[a-z][a-z0-9+.-]*:\/\//i.test(v) ? v : `https://${v}`))
    .pipe(z.url({ protocol: /^https$/ }).nullable());

/** Whole number from a form field; empty is rejected. */
export const int = (min: number, max: number) =>
  z.string().trim().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));
/** Whole number from a form field; empty = null. */
export const optInt = (min: number, max: number) =>
  z.string().trim().optional().transform((v) => (v ? v : null)).pipe(z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max)).nullable());

/** FormData to schema input: every string value by name (files and absent fields left out). */
export function formInput(f: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (typeof v === "string") out[k] = v;
  return out;
}
