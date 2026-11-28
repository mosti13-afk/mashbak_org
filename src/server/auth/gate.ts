import "server-only";
import { withService } from "@/server/db";

export type GateResult = "ok" | "notfound" | "suspended" | "pending";

/**
 * Who may sign in (spec 7.2, docs/specs/03-auth.md): an existing profile that is not suspended,
 * or an approved application. Suspended members get their own message, and so does an applicant
 * whose application is still under review ("pending": no code is sent, nothing is created).
 */
export async function canSignIn(email: string): Promise<GateResult> {
  return withService(async (c) => {
    const profile = await c.query<{ status: string }>("select status from profiles where lower(email) = lower($1) limit 1", [email]);
    if (profile.rows[0]?.status === "suspended") return "suspended";
    const gate = await c.query<{ ok: boolean }>("select can_sign_in($1) as ok", [email]);
    if (gate.rows[0]?.ok) return "ok";
    const applied = await c.query<{ pending: boolean }>("select application_pending($1) as pending", [email]);
    return applied.rows[0]?.pending ? "pending" : "notfound";
  });
}

/**
 * True when an active profile holds this email: a member who is already in. The application form uses it to tell a
 * member who applies again from an applicant under review (a pending or suspended profile keeps that message).
 */
export async function canSignInAsMember(email: string): Promise<boolean> {
  return withService(async (c) => {
    const profile = await c.query("select 1 from profiles where lower(email) = lower($1) and status = 'active' limit 1", [email]);
    return profile.rows.length > 0;
  });
}
