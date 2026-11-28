import "server-only";
import { withService, type Db } from "@/server/db";
import { canSignIn } from "./gate";

// Sign-in identities (docs/specs/03-auth.md "Account matching", docs/plans/M2.md decision 4). Providers match members
// by verified email only; a Google or LinkedIn account is linked to the users row of that email on first use.

export type Provider = "email" | "google" | "linkedin";
export type IdentityResult = { userId: string } | "notfound" | "suspended" | "pending";

/**
 * Upserts the users row for this email (marking it verified) and adds the (provider, subject) identity; returns
 * users.id. The first insert into users fires handle_new_user, which builds the profile from the approved
 * application. Runs inside the caller's transaction.
 */
export async function linkIdentity(c: Db, email: string, provider: Provider, subject: string): Promise<string> {
  const user = (
    await c.query<{ id: string }>(
      `insert into users (email, email_verified_at) values ($1, now())
       on conflict (email) do update set email_verified_at = coalesce(users.email_verified_at, excluded.email_verified_at)
       returning id`,
      [email],
    )
  ).rows[0];
  if (!user) throw new Error("linkIdentity: user upsert returned no row");
  await c.query("insert into user_identities (user_id, provider, subject) values ($1, $2, $3) on conflict (provider, subject) do nothing", [
    user.id,
    provider,
    subject,
  ]);
  return user.id;
}

/**
 * Signs in with an identity whose email the provider has verified. Gate first (members and approved applicants
 * only; an applicant still under review comes back as "pending"); an identity already linked to another account is
 * refused as not found, so a provider account can never reach a member whose email it does not carry.
 */
export async function signInWithIdentity(provider: Provider, subject: string, rawEmail: string): Promise<IdentityResult> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !subject) return "notfound";
  const gate = await canSignIn(email);
  if (gate !== "ok") return gate;
  return withService(async (c) => {
    const linked = (
      await c.query<{ email: string }>(
        "select u.email::text as email from user_identities i join users u on u.id = i.user_id where i.provider = $1 and i.subject = $2",
        [provider, subject],
      )
    ).rows[0];
    if (linked && linked.email.toLowerCase() !== email) return "notfound";
    const status = (await c.query<{ status: string }>("select status from profiles where lower(email) = $1 limit 1", [email])).rows[0]?.status;
    if (status === "suspended") return "suspended";
    return { userId: await linkIdentity(c, email, provider, subject) };
  });
}
