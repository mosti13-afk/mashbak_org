import { z } from "zod";

/** Emails pasted into a group's add box (ADM-20, 16 Nov 2026): one per line, or separated by commas, semicolons or
 *  spaces; lower-cased, valid ones only, no repeats, at most 50. */
export function groupEmails(raw: string): string[] {
  const valid = raw.split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter((s) => s && z.email().max(254).safeParse(s).success);
  return [...new Set(valid)].slice(0, 50);
}

/** The registrations search at the door (ADM-10, 16 Nov 2026): a name in any of its spellings, an email, or a phone
 *  typed the local way (054...) or the international way (+972 54...). Phone digits match from the third digit. */
export function matchesRegistration(query: string, p: { names: (string | null | undefined)[]; email?: string | null; phone?: string | null }): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (p.names.some((n) => n?.toLowerCase().includes(q)) || p.email?.toLowerCase().includes(q)) return true;
  const digits = q.replace(/\D/g, "").replace(/^972/, "").replace(/^0/, "");
  if (digits.length < 3 || !p.phone) return false;
  return p.phone.replace(/\D/g, "").replace(/^972/, "").replace(/^0/, "").includes(digits);
}
