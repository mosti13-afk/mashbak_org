// Pure row-to-type mappers for the pg repo. Imports nothing from @/server/db or @/lib/session (no import cycle).
// node-postgres returns timestamptz and date columns as Date and bigint as string; the reference got JSON from
// Supabase (strings and numbers), so rows are normalised to that shape. Counts are cast to int in SQL.
import type { ContactMessage, DropdownOption, Faq, MemberReview, Notification, Profile, Program } from "@/lib/types";

export type Row = Record<string, unknown>;

/** Columns of type date. node-postgres builds a local-midnight Date for them, so the local calendar day is the value. */
const DATE_ONLY = new Set(["date_of_birth", "day", "month", "week"]);
const pad = (n: number) => String(n).padStart(2, "0");

/** Dates become ISO strings (date columns YYYY-MM-DD); every other value is kept. */
export function plain<T>(row: Row): T {
  const out: Row = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = v instanceof Date ? (DATE_ONLY.has(k) ? `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}` : v.toISOString()) : v;
  }
  return out as T;
}

/** A profiles row (getViewer adds users.session_version, which is not part of the profile). */
export function mapProfile(row: Row): Profile {
  const { session_version, ...profile } = row;
  void session_version;
  return plain<Profile>(profile);
}

export const mapProgram = (row: Row): Program => plain<Program>(row);
export const mapFaq = (row: Row): Faq => plain<Faq>(row);
export const mapReview = (row: Row): MemberReview => plain<MemberReview>(row);
export const mapNotification = (row: Row): Notification => plain<Notification>(row);
export const mapContactMessage = (row: Row): ContactMessage => plain<ContactMessage>(row);
export const mapDropdown = (row: Row): DropdownOption => plain<DropdownOption>({ ...row, id: Number(row.id) });

// ---------- M3 (docs/plans/M3.md decision 1): other members come only from the view member_profiles ----------
/** MiniProfile columns, selected from member_profiles. */
export const MINI_COLS = "id, full_name_ar, full_name_en, avatar_url, headline, company";
/** SQL expression: the MiniProfile of member idExpr as jsonb (null when not an active member, or the viewer is not one). */
export const miniOf = (idExpr: string, extra = "") =>
  `(select to_jsonb(m_) from (select ${MINI_COLS}${extra} from member_profiles where id = ${idExpr}) m_)`;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** ILIKE pattern that matches q literally anywhere (backslash is the default escape character). */
export const likeAny = (q: string) => `%${q.trim().replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
/** Postgres error code of a thrown driver error. */
export const pgCode = (e: unknown) => (e as { code?: string } | null)?.code;

// ---------- M4 (docs/plans/M4.md decision 11) ----------
/** SQL condition on profiles alias p for a broadcast audience (all, mentors, sector:<name>), with its parameter (null
 *  when none). Throws on anything else, so an unknown audience never reaches every member (review D8). */
export function audienceFilter(audience: string, param: number): { sql: string; val: string | null } {
  if (audience === "all") return { sql: "true", val: null };
  if (audience === "mentors") return { sql: "p.open_to_mentoring", val: null };
  if (audience.startsWith("sector:") && audience.length > "sector:".length) return { sql: `(p.sector = $${param} or p.sector_2 = $${param} or p.sector_3 = $${param})`, val: audience.slice("sector:".length) };
  throw new Error(`unknown broadcast audience ${JSON.stringify(audience.slice(0, 40))}`);
}
