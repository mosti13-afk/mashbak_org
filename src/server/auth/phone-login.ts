import "server-only";
import { APP_ENV } from "@/lib/env";
import { toE164 } from "@/lib/phone";
import { withService, type Db } from "@/server/db";
import { verifyChannels, verifyMode, verifyProvider } from "@/server/notify/providers/select";
import {
  confirmApplicantVerification, confirmPhoneVerification, pendingApplicantVerification, pendingPhoneVerification, startApplicantVerification, startPhoneVerification,
} from "@/server/notify/verify";
import { onAccountOpenedByPhone } from "@/server/notify/hooks";
import { canSignIn } from "./gate";
import { hit } from "./rate-limit";

// Sign-in with a code sent to the member's mobile number (Mostafa, 14 Nov 2026; Q12 "phone-code sign-in later, once
// SMS is set up"; PLAN D62). The code is the phone verification of M5 (src/server/notify/verify.ts: Twilio Verify,
// one open row per member, five wrong codes, three starts an hour per member and five a day per number), started for
// the member whose profile carries the number. Rules:
//  - Only where the code really goes out by SMS: Twilio Verify in production (or an allow-listed number on staging).
//    A simulated code is readable in the database and on the member's settings page, so outside local and test runs
//    it must never open a session.
//  - The number has to be on exactly one profile (or on exactly one profile that verified it).
//  - An approved applicant who never signed in has no account yet. Their first sign-in may be by mobile too (PLAN
//    D114, Mostafa 2 Dec 2026: "They should be able to sign in through their phone"; before, such a member read "your
//    email or phone number" in the welcome message, typed the number and was told it was not found). The code goes
//    to the number when no profile has it, exactly one approved applicant without an account gave it on the join
//    form, and every approved application of that email carries it. Nothing is created by asking: the verification
//    belongs to the application's email, and the account (the users row, and the profile by handle_new_user) is
//    opened in the transaction that accepts the right code, and only if the profile comes out active with this
//    number. The account's email stays unverified until a code or a provider verifies it.
//  - A number that an unverified profile and such an applicant both claim belongs to nobody: both sign in by email.
//  - Nothing is sent to a number that is neither a member's nor such an applicant's, so an unknown number costs nothing.
//  - A code that was right also proves the number: the profile's phone becomes verified.

/** Holds the number between the two sign-in steps (httpOnly, 30 minutes), like LOGIN_EMAIL_COOKIE. */
export const LOGIN_PHONE_COOKIE = "mb_login_phone";
/** Shared with the email codes ("code:ip:<ip>", same window): 300 code requests an hour per address, either kind
 *  (28 Nov 2026: a hall of members on one Wi-Fi is one address; see codes.ts). */
const LIMIT_PER_IP = { hits: 300, windowSec: 60 * 60 };
const DEV = APP_ENV === "local" || APP_ENV === "test";

/** Whether the login page offers the mobile option at all. */
export function phoneLoginOffered(): boolean {
  return verifyProvider() === "twilio" || DEV;
}

/** Whether a code to this number may open a session: it goes out by SMS, or this is a local or test run. */
function realCode(e164: string): boolean {
  return verifyMode(e164) === "twilio" || DEV;
}

interface Member { id: string; status: string }

/**
 * The one member this number belongs to, or null. Profiles keep the number as typed on the join form or in E.164, so
 * rows are matched on the last eight digits and then compared after normalisation. Two profiles with one number: the
 * one that verified it, when there is exactly one; otherwise nobody (the member signs in by email).
 */
export async function memberByPhone(e164: string): Promise<Member | null> {
  return (await profilesByPhone(e164)).member;
}

/** The member a number belongs to (see memberByPhone), whether that member verified it, and how many profiles carry it at all. */
async function profilesByPhone(e164: string): Promise<{ member: Member | null; verified: boolean; profiles: number }> {
  const rows = (
    await withService((c) =>
      c.query<{ id: string; status: string; phone: string; verified: boolean }>(
        `select id, status::text as status, phone, phone_verified_at is not null as verified from profiles
          where phone is not null and right(regexp_replace(phone, '\\D', '', 'g'), 8) = $1 limit 20`,
        [e164.slice(-8)],
      ),
    )
  ).rows.filter((r) => toE164(r.phone) === e164);
  const pick = rows.length === 1 ? rows[0] : rows.filter((r) => r.verified).length === 1 ? rows.find((r) => r.verified) : undefined;
  return { member: pick ? { id: pick.id, status: pick.status } : null, verified: !!pick?.verified, profiles: rows.length };
}

/**
 * The approved applicant this number belongs to, when they have no account yet (PLAN D114): the email of the one
 * approved application that gave the number, where that email has neither a users row nor a profile, and every
 * approved application of that email gave this number (handle_new_user builds the profile from the latest one by
 * email; a second approved application with another number must not decide whose phone opens the account). Two
 * applicants with one number, or an applicant the sign-in gate would not let in by email: nobody.
 */
async function applicantByPhone(e164: string): Promise<string | null> {
  const tail = e164.slice(-8);
  const rows = (
    await withService((c) =>
      c.query<{ email: string; phone: string | null; id: string }>(
        `select lower(a.email) as email, a.phone, a.id from applications a
          where a.status = 'approved'
            and lower(a.email) in (select lower(m.email) from applications m
                                    where m.status = 'approved' and m.phone is not null and right(regexp_replace(m.phone, '\\D', '', 'g'), 8) = $1)
            and not exists (select 1 from users u where lower(u.email::text) = lower(a.email))
            and not exists (select 1 from profiles p where lower(p.email) = lower(a.email))
          limit 40`,
        [tail],
      ),
    )
  ).rows;
  if (rows.length >= 40) return null; // more than the query reads: the "every application" check could miss one, so nobody
  const emails = new Set(rows.filter((r) => toE164(r.phone ?? "") === e164).map((r) => r.email));
  if (emails.size !== 1) return null;
  const [email] = [...emails];
  if (rows.some((r) => r.email === email && toE164(r.phone ?? "") !== e164)) return null;
  return (await canSignIn(email)) === "ok" ? email : null;
}

/**
 * Opens the applicant's account inside the transaction that accepted the code: the gate once more (the application
 * may have been rejected since the code was sent), then the users row, whose insert builds the profile from the
 * application. The id, or null when the account must not be opened: the gate says no, the account exists by now, or
 * the profile did not come out active with this very number. The caller rolls back on null.
 */
async function openApplicantAccount(c: Db, email: string, e164: string): Promise<string | null> {
  const gate = (await c.query<{ ok: boolean; has: boolean }>("select can_sign_in($1) as ok, exists (select 1 from profiles where lower(email) = lower($1)) as has", [email])).rows[0];
  if (!gate?.ok || gate.has) return null;
  const created = (await c.query<{ id: string }>("insert into users (email) values ($1) on conflict (email) do nothing returning id", [email])).rows[0];
  if (!created) return null;
  const profile = (await c.query<{ status: string; phone: string | null }>("select status::text as status, phone from profiles where id = $1", [created.id])).rows[0];
  return profile && profile.status === "active" && toE164(profile.phone ?? "") === e164 ? created.id : null;
}

/**
 * Who may get a code for this number: the member, or the approved applicant signing in for the first time, or
 * nobody. An applicant is looked for only where the code really goes out, and only when no profile has the number
 * or the one that has it never verified it; in that second case the number is claimed twice and belongs to nobody.
 */
async function ownerOf(e164: string): Promise<{ member: Member } | { applicant: string } | null> {
  const found = await profilesByPhone(e164);
  const contested = !!found.member && !found.verified;
  const applicant = realCode(e164) && (found.profiles === 0 || contested) ? await applicantByPhone(e164) : null;
  if (found.member) return applicant ? null : { member: found.member };
  return applicant ? { applicant } : null;
}

/** "phone": not a phone number. "notfound": no single member has it. "send": the code could not go out. */
export type RequestPhoneCodeResult = { sent: string } | "phone" | "rate" | "notfound" | "suspended" | "send";

/** Rate limit, find the member (or the approved applicant signing in for the first time), start the verification. `nonce` comes from the rendered form (a double submit is one code). */
export async function requestPhoneLoginCode(rawPhone: string, ip: string, nonce: string): Promise<RequestPhoneCodeResult> {
  const phone = toE164(rawPhone);
  if (!phone) return "phone";
  if (!phoneLoginOffered()) return "send";
  if (!(await hit(`code:ip:${ip}`, LIMIT_PER_IP.hits, LIMIT_PER_IP.windowSec))) return "rate";
  const who = await ownerOf(phone);
  if (!who) return "notfound";
  if ("member" in who && who.member.status === "suspended") return "suspended";
  if (!realCode(phone)) return "send";
  const offered = verifyChannels();
  const channel = offered.includes("sms") ? "sms" : offered[0];
  // PLAN D114: for an applicant nothing is created here; the verification waits under the application's email
  const r = "member" in who ? await startPhoneVerification(who.member.id, phone, channel, nonce) : await startApplicantVerification(who.applicant, phone, channel, nonce);
  if (!r.ok) return r.error === "rate" ? "rate" : "send";
  if (APP_ENV === "local" && r.provider === "simulated") {
    const pending = "member" in who ? await pendingPhoneVerification(who.member.id) : await pendingApplicantVerification(who.applicant);
    console.log(`[local] sign-in code for ${phone}: ${pending?.simulatedCode ?? ""}`);
  }
  return { sent: phone };
}

export type VerifyPhoneCodeResult = { userId: string } | "invalid" | "suspended";

/**
 * Checks the code against the open verification of the member who has this number (or of the approved applicant
 * signing in for the first time, PLAN D114). The open verification must be
 * for this very number: a member may have another one open in their settings for a number that is not theirs yet,
 * and its code must not sign anyone in. Wrong, expired, locked and missing all read "invalid" (one message, as with
 * the email code; "send the code again" starts over).
 */
export async function verifyPhoneLoginCode(rawPhone: string, code: string): Promise<VerifyPhoneCodeResult> {
  const phone = toE164(rawPhone);
  if (!phone || !realCode(phone)) return "invalid";
  const who = await ownerOf(phone);
  if (!who) return "invalid";
  if ("applicant" in who) {
    // PLAN D114: the right code opens the account and the session together; anything else opens nothing
    const { applicant } = who;
    const opened = await confirmApplicantVerification(applicant, code, phone, (c) => openApplicantAccount(c, applicant, phone));
    if (!opened) return "invalid";
    // PLAN D115: the address on the account hears that it was opened by phone (it was never proven to be this person's)
    await onAccountOpenedByPhone(opened.userId, phone);
    return opened;
  }
  const { member } = who;
  if (member.status === "suspended") return "suspended";
  return (await confirmPhoneVerification(member.id, code, phone)) === "done" ? { userId: member.id } : "invalid";
}
