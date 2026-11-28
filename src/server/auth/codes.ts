import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { Locale } from "@/i18n/config";
import { APP_ENV } from "@/lib/env";
import { withService } from "@/server/db";
import { sendEmail } from "@/server/notify/email";
import { renderLoginCodeEmail } from "./code-email";
import { canSignIn } from "./gate";
import { linkIdentity } from "./identity";
import { hit } from "./rate-limit";

// Email sign-in codes (docs/specs/03-auth.md "Email code flow").
/** Holds the email between the two sign-in steps (httpOnly, 30 minutes), as in the reference. */
export const LOGIN_EMAIL_COOKIE = "mb_login_email";
const CODE_TTL_SEC = 10 * 60;
export const MAX_CODE_ATTEMPTS = 5;
const LIMIT_PER_EMAIL = { hits: 3, windowSec: 15 * 60 };
// Security review 11 Nov: without a day cap, rotating addresses got 288 codes (1,440 guesses) a day for one email
const LIMIT_PER_EMAIL_DAY = { hits: 10, windowSec: 24 * 60 * 60 };
// Pre-launch review 28 Nov 2026: one network address is not one person. A conference hall on the venue Wi-Fi, an
// office, or a mobile carrier's shared address put hundreds of members behind one address, and ten codes an hour locked
// the eleventh member out. The per-email limits above (3 per 15 minutes, 10 a day) and the 5 attempts per code are what
// protect a member; this one only slows a single address that walks through many emails.
const LIMIT_PER_IP = { hits: 300, windowSec: 60 * 60 };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function pepper(): Buffer {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be set (at least 32 characters)");
  return createHmac("sha256", secret).update("login-code").digest();
}

/** HMAC-SHA256 of email and code; only this hash is stored. */
export function hashLoginCode(email: string, code: string): string {
  return createHmac("sha256", pepper()).update(`${email}:${code}`).digest("hex");
}

function newCode(): string {
  const fixed = process.env.E2E_FIXED_CODE;
  // Local and test only: staging holds real member emails, so a known code there would be an account takeover
  if (fixed && (APP_ENV === "local" || APP_ENV === "test")) return fixed;
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** "send": the email provider rejected the code email, so the member is told instead of waiting for it.
 *  "pending": the email only has an application under review; no code is stored or sent. */
export type RequestCodeResult = "sent" | "send" | "rate" | "notfound" | "suspended" | "pending";

/** Rate limit, gate, store a fresh code (older unused codes are invalidated) and email it. */
export async function requestLoginCode(rawEmail: string, ip: string, locale: Locale): Promise<RequestCodeResult> {
  const email = normalizeEmail(rawEmail);
  // The address first: once it is over its limit, the emails it tries add no rate_limits rows (security review 11 Nov)
  if (!(await hit(`code:ip:${ip}`, LIMIT_PER_IP.hits, LIMIT_PER_IP.windowSec))) return "rate";
  if (!(await hit(`code:email:${email}`, LIMIT_PER_EMAIL.hits, LIMIT_PER_EMAIL.windowSec))) return "rate";
  if (!(await hit(`code:email-day:${email}`, LIMIT_PER_EMAIL_DAY.hits, LIMIT_PER_EMAIL_DAY.windowSec))) return "rate";
  const gate = await canSignIn(email);
  if (gate !== "ok") return gate;
  const code = newCode();
  await withService(async (c) => {
    await c.query("update login_codes set consumed_at = now() where email = $1 and consumed_at is null", [email]);
    await c.query(
      "insert into login_codes (email, code_hash, expires_at, ip) values ($1, $2, now() + make_interval(secs => $3), $4)",
      [email, hashLoginCode(email, code), CODE_TTL_SEC, ip],
    );
  });
  if (APP_ENV === "local") console.log(`[local] sign-in code for ${email}: ${code}`);
  const status = await sendEmail({ to: email, template: "login_code", ...renderLoginCodeEmail(locale, code) });
  return status === "failed" ? "send" : "sent";
}

export type VerifyCodeResult = { userId: string } | "invalid" | "expired" | "locked" | "suspended";

/**
 * Checks the latest unused code (at most MAX_CODE_ATTEMPTS tries, single use). On success creates the user
 * (first sign-in; the handle_new_user trigger builds the profile from an approved application) and the
 * email identity, and returns the user id.
 */
export async function verifyLoginCode(rawEmail: string, rawCode: string): Promise<VerifyCodeResult> {
  const email = normalizeEmail(rawEmail);
  const code = rawCode.replace(/\D/g, "");
  return withService(async (c) => {
    const row = (
      await c.query<{ id: string; code_hash: string; attempts: number; expired: boolean }>(
        `select id, code_hash, attempts, expires_at < now() as expired from login_codes
          where email = $1 and consumed_at is null order by created_at desc limit 1 for update`,
        [email],
      )
    ).rows[0];
    if (!row) return "invalid";
    if (row.expired) return "expired";
    if (row.attempts >= MAX_CODE_ATTEMPTS) return "locked";
    if (code.length !== 6 || !sameHash(row.code_hash, hashLoginCode(email, code))) {
      await c.query("update login_codes set attempts = attempts + 1 where id = $1", [row.id]);
      return row.attempts + 1 >= MAX_CODE_ATTEMPTS ? "locked" : "invalid";
    }
    await c.query("update login_codes set consumed_at = now() where id = $1", [row.id]);
    const status = (await c.query<{ status: string }>("select status from profiles where lower(email) = $1 limit 1", [email])).rows[0]?.status;
    if (status === "suspended") return "suspended";
    return { userId: await linkIdentity(c, email, "email", email) };
  });
}
