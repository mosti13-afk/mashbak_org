import { toE164 } from "@/lib/phone";

// Auto-accept list (PLAN D123, Mostafa 14 Dec 2026): admins paste the emails and phones of people they invite
// personally; an application from one of them is accepted at once (migration 0054, auto_approve_listed). This file only
// turns the pasted text into clean entries: one email or phone per line, or separated by commas or semicolons.

export type PreapprovedKind = "email" | "phone";
export interface PreapprovedEntry { kind: PreapprovedKind; value: string }

/** At most this many entries in one paste (a long paste is cut, and the rest counted as invalid). */
export const PREAPPROVED_MAX = 500;
const EMAIL = /^[^\s@,;<>()]{1,64}@[^\s@,;<>()]{1,100}\.[a-z]{2,24}$/i;

/** One pasted item to an entry: a lowercased email, or a phone in E.164 (lib/phone.ts), else null. */
export function toPreapproved(raw: string): PreapprovedEntry | null {
  const s = raw.trim().replace(/^mailto:/i, "");
  if (!s) return null;
  if (s.includes("@")) return EMAIL.test(s) && s.length <= 120 ? { kind: "email", value: s.toLowerCase() } : null;
  const phone = toE164(s);
  return phone ? { kind: "phone", value: phone } : null;
}

/** The pasted text to unique entries, and how many non-empty items could not be read. */
export function parsePreapproved(text: string): { entries: PreapprovedEntry[]; invalid: number } {
  const items = text.split(/[\n\r,;]+/).map((x) => x.trim()).filter(Boolean);
  const seen = new Set<string>();
  const entries: PreapprovedEntry[] = [];
  let invalid = 0;
  for (const item of items) {
    const e = toPreapproved(item);
    if (!e || entries.length >= PREAPPROVED_MAX) { invalid++; continue; }
    const key = `${e.kind}:${e.value}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push(e);
  }
  return { entries, invalid };
}
