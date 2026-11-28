import "server-only";
import { APP_ENV } from "@/lib/env";
import { toE164 } from "@/lib/phone";
import { withService } from "@/server/db";
import { verifyChannels, verifyMode, verifyProvider } from "@/server/notify/providers/select";
import { confirmPhoneVerification, pendingPhoneVerification, startPhoneVerification } from "@/server/notify/verify";
import { hit } from "./rate-limit";

// Sign-in with a code sent to the member's mobile number (Mostafa, 14 Nov 2026; Q12 "phone-code sign-in later, once
// SMS is set up"; PLAN D62). The code is the phone verification of M5 (src/server/notify/verify.ts: Twilio Verify,
// one open row per member, five wrong codes, three starts an hour per member and five a day per number), started for
// the member whose profile carries the number. Rules:
//  - Only where the code really goes out by SMS: Twilio Verify in production (or an allow-listed number on staging).
//    A simulated code is readable in the database and on the member's settings page, so outside local and test runs
//    it must never open a session.
//  - The number has to be on exactly one profile (or on exactly one profile that verified it). No profile yet (an
//    approved applicant who never signed in) means the first sign-in is by email.
//  - Nothing is sent to a number that is not a member's, so an unknown number costs nothing.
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
  return pick ? { id: pick.id, status: pick.status } : null;
}

/** "phone": not a phone number. "notfound": no single member has it. "send": the code could not go out. */
export type RequestPhoneCodeResult = { sent: string } | "phone" | "rate" | "notfound" | "suspended" | "send";

/** Rate limit, find the member, start the verification. `nonce` comes from the rendered form (a double submit is one code). */
export async function requestPhoneLoginCode(rawPhone: string, ip: string, nonce: string): Promise<RequestPhoneCodeResult> {
  const phone = toE164(rawPhone);
  if (!phone) return "phone";
  if (!phoneLoginOffered()) return "send";
  if (!(await hit(`code:ip:${ip}`, LIMIT_PER_IP.hits, LIMIT_PER_IP.windowSec))) return "rate";
  const member = await memberByPhone(phone);
  if (!member) return "notfound";
  if (member.status === "suspended") return "suspended";
  if (!realCode(phone)) return "send";
  const offered = verifyChannels();
  const r = await startPhoneVerification(member.id, phone, offered.includes("sms") ? "sms" : offered[0], nonce);
  if (!r.ok) return r.error === "rate" ? "rate" : "send";
  if (APP_ENV === "local" && r.provider === "simulated") {
    console.log(`[local] sign-in code for ${phone}: ${(await pendingPhoneVerification(member.id))?.simulatedCode ?? ""}`);
  }
  return { sent: phone };
}

export type VerifyPhoneCodeResult = { userId: string } | "invalid" | "suspended";

/**
 * Checks the code against the open verification of the member who has this number. The open verification must be
 * for this very number: a member may have another one open in their settings for a number that is not theirs yet,
 * and its code must not sign anyone in. Wrong, expired, locked and missing all read "invalid" (one message, as with
 * the email code; "send the code again" starts over).
 */
export async function verifyPhoneLoginCode(rawPhone: string, code: string): Promise<VerifyPhoneCodeResult> {
  const phone = toE164(rawPhone);
  if (!phone || !realCode(phone)) return "invalid";
  const member = await memberByPhone(phone);
  if (!member) return "invalid";
  if (member.status === "suspended") return "suspended";
  return (await confirmPhoneVerification(member.id, code, phone)) === "done" ? { userId: member.id } : "invalid";
}
