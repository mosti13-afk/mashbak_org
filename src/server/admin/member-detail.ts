import "server-only";
import { withService, withViewer } from "@/server/db";
import type { NotifyPrefs } from "@/lib/notify/prefs";

// Admin > Members > one member (PLAN D90, review 16 Nov 2026 ADM-09; Mostafa 17 Nov: "build it next"): what the team
// needs to fix a member's contact details and see them in one place. Reads run as the admin (RLS: is_admin), the edit
// runs as the owner because it also moves the sign-in identity (users.email, user_identities), which only auth code
// writes.

export interface MemberDetail {
  id: string; email: string; full_name_ar: string; full_name_en: string; phone: string | null;
  phone_verified_at: string | null; /** The sign-in email was proven by a code or a provider (false after a first sign-in by phone, PLAN D115) */ email_verified: boolean; notify_email: boolean; notify_whatsapp: boolean; notify_sms: boolean; notify_prefs: NotifyPrefs | null;
  status: string; role: string; avatar_url: string | null; gender: string | null; created_at: string;
  headline: string | null; company: string | null;
  /** PLAN D118: a CV on file, and the member's one-time consent to pass it on (null: not answered) with its time */
  has_cv: boolean; cv_share: boolean | null; cv_share_at: string | null;
  groups: { id: string; title: Record<string, string> }[];
  events: { id: string; title: Record<string, string>; starts_at: string; status: string }[];
  messages: { id: string; channel: string; template: string | null; status: string; error: string | null; created_at: string }[];
}

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d == null ? null : String(d));

export async function memberDetail(adminId: string, id: string): Promise<MemberDetail | null> {
  return withViewer(adminId, async (c) => {
    const p = (await c.query(
      `select id, email, full_name_ar, full_name_en, phone, phone_verified_at, notify_email, notify_whatsapp, notify_sms, notify_prefs,
              status, role, avatar_url, gender, created_at, headline, company,
              (cv_file is not null or cv_url is not null) as has_cv, cv_share, cv_share_at
         from profiles where id = $1`, [id])).rows[0];
    if (!p) return null;
    const groups = (await c.query(
      `select g.id, g.title from group_members gm join programs g on g.id = gm.program_id where gm.member_id = $1 order by gm.created_at`, [id])).rows;
    const events = (await c.query(
      `select e.id, e.title, e.starts_at, r.status from registrations r join events e on e.id = r.event_id
        where r.member_id = $1 order by e.starts_at desc limit 20`, [id])).rows;
    const messages = (await c.query(
      `select id::text, channel, template, status, error, created_at from message_log where member_id = $1 order by created_at desc limit 20`, [id])).rows;
    // users is not readable through the viewer's policies: one read as the owner, for this member only
    const email_verified = !!(await withService((s) => s.query("select 1 from users where id = $1 and email_verified_at is not null", [id]))).rowCount;
    return {
      ...p, email_verified, phone_verified_at: iso(p.phone_verified_at), cv_share_at: iso(p.cv_share_at), created_at: iso(p.created_at) ?? "",
      groups, events: events.map((e) => ({ ...e, starts_at: iso(e.starts_at) ?? "" })),
      messages: messages.map((m) => ({ ...m, created_at: iso(m.created_at) ?? "" })),
    } as MemberDetail;
  });
}

export type EditResult = "ok" | "email_taken" | "phone_taken" | "not_found" | "unchanged";

/** Saves names, email and phone; returns which fields changed for the audit row. A new email also becomes the email
 *  sign-in identity (the sign-in link goes there); a new phone drops the old verification and the phone sign-in
 *  identity, so the member confirms the new number before SMS reaches it. */
export async function editMember(adminId: string, id: string, next: { full_name_ar: string; full_name_en: string; email: string; phone: string | null }): Promise<{ result: EditResult; fields: string[] }> {
  return withService(async (c) => {
    const cur = (await c.query<{ email: string; full_name_ar: string; full_name_en: string; phone: string | null }>(
      "select email, full_name_ar, full_name_en, phone from profiles where id = $1 for update", [id])).rows[0];
    if (!cur) return { result: "not_found" as const, fields: [] };
    const fields = (["full_name_ar", "full_name_en", "email", "phone"] as const).filter((k) =>
      k === "email" ? cur.email.toLowerCase() !== next.email.toLowerCase() : (cur[k] ?? null) !== (next[k] ?? null));
    if (!fields.length) return { result: "unchanged" as const, fields };
    // One account per phone number (PLAN D129)
    if (fields.includes("phone") && next.phone && (await c.query("select 1 from profiles where id <> $1 and phone_key(phone) = phone_key($2)", [id, next.phone])).rowCount) {
      return { result: "phone_taken" as const, fields: [] };
    }
    if (fields.includes("email")) {
      // Another account, or someone else's application (approved or waiting): the new address belongs to them, and their
      // first sign-in would otherwise land in this account (review of PR #41)
      const taken = (await c.query("select 1 from users where email = $1 and id <> $2", [next.email, id])).rowCount
        || (await c.query("select 1 from applications where lower(email) = lower($1) and lower(email) <> lower($2) and status in ('approved', 'pending')", [next.email, cur.email])).rowCount;
      if (taken) return { result: "email_taken" as const, fields: [] };
      // Signed out everywhere. The new address is one nobody proved yet (PLAN D115): the next code or provider sign-in confirms it
      await c.query("update users set email = $2, email_verified_at = null, session_version = session_version + 1 where id = $1", [id, next.email]);
      // A leftover email identity for this address on another row (no users row holds the address, checked above)
      await c.query("delete from user_identities where provider = 'email' and subject = lower($2) and user_id <> $1", [id, next.email]);
      await c.query("update user_identities set subject = lower($2) where user_id = $1 and provider = 'email'", [id, next.email]);
      // The old address must not open a door any more (review of PR #41, B1): can_sign_in falls back to an approved
      // application, and the next sign-in from that address would build a second account from it. The member's
      // applications move to the new address and unused sign-in codes for the old one are spent.
      await c.query("update applications set email = $2 where lower(email) = lower($1)", [cur.email, next.email]);
      await c.query("update login_codes set consumed_at = now() where email = $1 and consumed_at is null", [cur.email]);
    }
    const phoneChanged = fields.includes("phone");
    if (phoneChanged) await c.query("delete from user_identities where user_id = $1 and provider = 'phone'", [id]);
    await c.query(
      `update profiles set full_name_ar = $2, full_name_en = $3, email = $4, phone = $5,
              phone_verified_at = case when $6 then null else phone_verified_at end,
              phone_verified_via = case when $6 then null else phone_verified_via end
        where id = $1`,
      [id, next.full_name_ar, next.full_name_en, next.email, next.phone, phoneChanged]);
    // Old and new contact details, so a mistaken change can be traced and undone (audit_log is admin-only)
    const change = Object.fromEntries(fields.filter((k) => k === "email" || k === "phone").map((k) => [k, { from: cur[k] ?? null, to: next[k] ?? null }]));
    await c.query("insert into audit_log (actor, action, detail) values ($1, 'member.update', $2::jsonb)",
      [adminId, JSON.stringify({ member: id, fields, ...change })]);
    return { result: "ok" as const, fields };
  });
}
