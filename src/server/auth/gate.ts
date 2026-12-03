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
 * True when this email is a member's: an active profile, or (PLAN D115) an accepted application whose person has not
 * signed in yet, so has no profile. The application form uses it to tell someone who is already in ("sign in") from
 * an applicant under review (a pending application, or a pending or suspended profile, keeps that message). Since
 * D115 a second application for an accepted email is refused; without the second case the accepted person who lost
 * the welcome message and tried the form again was told to wait for a review that is over.
 */
export async function canSignInAsMember(email: string): Promise<boolean> {
  return withService(async (c) => {
    const member = await c.query(
      `select 1 where exists (select 1 from profiles where lower(email) = lower($1) and status = 'active')
          or (not exists (select 1 from profiles where lower(email) = lower($1))
              and exists (select 1 from applications where lower(email) = lower($1) and status = 'approved'))`,
      [email],
    );
    return member.rows.length > 0;
  });
}
