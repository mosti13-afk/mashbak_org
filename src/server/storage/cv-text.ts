import "server-only";
import { withService } from "@/server/db";
import { readObject } from "@/server/storage";

// The text of a member's CV (PLAN D81): read once from the PDF on upload, or the first time it is needed for a CV
// uploaded before D81; stored in profile_cv_text (migration 0027), which only the member and admins can read.
// Used for the member's own job recommendations and Mashbakni, never shown to anyone else.

const MAX = 20_000;
const TIME_MS = 8_000;

/** Plain text of a PDF, whitespace collapsed, at most 20,000 characters; "" when it has none or cannot be read in time. */
export async function extractCvText(bytes: Uint8Array): Promise<string> {
  const work = (async () => {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text } = await extractText(pdf, { mergePages: true });
    return (Array.isArray(text) ? text.join("\n") : text).replace(/[ \t\f\v ]+/g, " ").replace(/\s*\n\s*/g, "\n").trim().slice(0, MAX);
  })();
  const timeout = new Promise<string>((resolve) => setTimeout(() => resolve(""), TIME_MS));
  return Promise.race([work, timeout]).catch(() => "");
}

/**
 * A CV excerpt as the model gets it (PLAN D95, review 22 Nov 2026): a CV opens with the member's contact details, and
 * text the model reads can end up in a suggested bio that members see. Email addresses, links, phone and ID numbers
 * (9 or more digits on one line with their separators, or 5 or more in a row) and dates with a day are taken out; years
 * and short numbers stay. A street address may remain: the rules tell the model never to copy contact details. Only the
 * start of the text is read (a few times `max`), so a long CV costs nothing on every message. Pure.
 */
export function cvForModel(text: string | null | undefined, max: number): string {
  return (text ?? "").slice(0, Math.max(max * 3, 4000)).replace(/\S+@\S+/g, " ").replace(/\bhttps?:\/\/\S+|\bwww\.\S+|\b[\w-]+\.(?:com|org|net|io|co\.il)\/\S*/gi, " ")
    .replace(/\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/g, " ")
    .replace(/\+?\d[\d \t().-]{6,}\d/g, (m) => (m.replace(/\D/g, "").length >= 9 ? " " : m)).replace(/\d{5,}/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Stores the text read from `cvFile`, or removes it (null) when the CV is removed. */
export async function saveCvText(memberId: string, cvFile: string | null, body: string | null): Promise<void> {
  await withService((c) => body === null
    ? c.query("delete from profile_cv_text where member_id = $1", [memberId])
    : c.query(`insert into profile_cv_text (member_id, body, cv_file) values ($1, $2, $3)
               on conflict (member_id) do update set body = excluded.body, cv_file = excluded.cv_file, extracted_at = now()`,
      [memberId, body.slice(0, MAX), cvFile]));
}

/** The member's CV text: the stored one when it was read from the current file, else read now (once) and stored. */
export async function cvTextFor(memberId: string): Promise<string> {
  try {
    const row = await withService(async (c) => (await c.query<{ cv_file: string | null; body: string | null; read_from: string | null }>(
      `select p.cv_file, t.body, t.cv_file as read_from from profiles p left join profile_cv_text t on t.member_id = p.id where p.id = $1`, [memberId])).rows[0]);
    if (!row?.cv_file) return "";
    if (row.body !== null && row.read_from === row.cv_file) return row.body;
    const obj = await readObject(row.cv_file);
    const body = obj ? await extractCvText(obj.body) : "";
    await saveCvText(memberId, row.cv_file, body);
    return body;
  } catch {
    return "";
  }
}
