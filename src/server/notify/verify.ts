import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { toE164 } from "@/lib/phone";
import { hit } from "@/server/auth/rate-limit";
import { withService, type Db } from "@/server/db";
import { maskRecipient } from "./mask";
import { verifyDriver, verifyMode } from "./providers/select";
import type { VerifyChannel } from "./providers/types";

// Phone verification, server side (docs/plans/M5.md decision 9; spec 6.2, 03-auth). One open row per member in
// phone_verifications (service pool only); the simulated code is stored as an HMAC (plus the plain code, shown on
// screen in simulated mode); Twilio Verify keeps its own code. Attempts are capped per row; rate limits count only
// starts that actually sent a code (lesson e); the nonce makes a double submit one start (lesson a).
// Frozen for A2 from drop B-1.

export type StartVerifyResult =
  | { ok: true; phone: string; channel: VerifyChannel; provider: "twilio" | "simulated" }
  | { ok: false; error: "invalid" | "rate" | "failed" };

/** Codes are valid for this long. */
export const VERIFY_TTL_MIN = 10;
/** Wrong codes per verification before it locks. */
export const VERIFY_MAX_ATTEMPTS = 5;
/** Starts per member per hour, and per phone per day (counted after a code went out). */
export const VERIFY_LIMITS = { member: { limit: 3, windowSec: 3600 }, phone: { limit: 5, windowSec: 86_400 } } as const;
/** Budget for a Twilio Verify call inside a server action. */
const TWILIO_TIMEOUT_MS = 8000;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const log = (severity: "INFO" | "WARNING" | "ERROR", message: string, extra: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ severity, message, ...extra }));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** HMAC key derived from SESSION_SECRET (decision 9: no new secret). */
function codeKey(): Buffer {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 16) throw new Error("SESSION_SECRET is not set");
  return createHmac("sha256", secret).update("mashbak-phone-verify-v1").digest();
}
const codeHash = (nonce: string, phone: string, code: string) => createHmac("sha256", codeKey()).update(`${nonce}|${phone}|${code}`).digest("hex");

const memberKey = (memberId: string) => `verify:m:${memberId}`;
const phoneKey = (phone: string) => `verify:p:${phone}`;
const windowOf = (windowSec: number, now = Date.now()) => new Date(Math.floor(now / (windowSec * 1000)) * windowSec * 1000);

/** Read-only check of a fixed-window counter (same windows as hit()). */
async function overLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const n = (
    await withService((c) => c.query<{ count: number }>("select count from rate_limits where key = $1 and window_start = $2", [key, windowOf(windowSec)]))
  ).rows[0]?.count ?? 0;
  return n >= limit;
}

interface Row { id: string; owner: string | null; phone: string; channel: VerifyChannel; provider: "twilio" | "simulated" }

/**
 * Who a verification is for: a member, or (PLAN D114) an approved applicant who has no account yet, known by the
 * email of the application. `col` is one of two fixed column names, never input. Each owner has one open verification
 * and its own hourly limit.
 */
type Owner = { col: "member_id" | "applicant_email"; value: string; key: string };
const ofMember = (memberId: string): Owner => ({ col: "member_id", value: memberId, key: memberKey(memberId) });
const ofApplicant = (email: string): Owner => ({ col: "applicant_email", value: email.trim().toLowerCase(), key: `verify:a:${email.trim().toLowerCase()}` });

/**
 * Starts a verification: E.164 or invalid; the same nonce again returns the first result; over the limits is rate;
 * then the open verification of the member is replaced by a new row, and the code goes out (Twilio Verify) or is
 * created (simulated). A failed Twilio start removes the new row and does not count against the limits.
 */
export async function startPhoneVerification(memberId: string, rawPhone: string, channel: VerifyChannel, nonce: string): Promise<StartVerifyResult> {
  if (!UUID_RE.test(memberId)) return { ok: false, error: "invalid" };
  return startFor(ofMember(memberId), rawPhone, channel, nonce);
}

/** The same for an approved applicant who has no account yet (PLAN D114; src/server/auth/phone-login.ts decides who that is). */
export async function startApplicantVerification(email: string, rawPhone: string, channel: VerifyChannel, nonce: string): Promise<StartVerifyResult> {
  if (typeof email !== "string" || !email.includes("@") || email.length > 320) return { ok: false, error: "invalid" };
  return startFor(ofApplicant(email), rawPhone, channel, nonce);
}

async function startFor(o: Owner, rawPhone: string, channel: VerifyChannel, nonce: string): Promise<StartVerifyResult> {
  if (channel !== "sms" && channel !== "whatsapp") return { ok: false, error: "invalid" }; // lesson k
  if (typeof nonce !== "string" || !UUID_RE.test(nonce)) return { ok: false, error: "invalid" };
  const phone = toE164(rawPhone);
  if (!phone) return { ok: false, error: "invalid" };
  try {
    const first = async (): Promise<StartVerifyResult | null> => {
      const r = (await withService((c) => c.query<Row>(`select id, ${o.col}::text as owner, phone, channel, provider from phone_verifications where nonce = $1`, [nonce]))).rows[0];
      if (!r) return null;
      return r.owner === o.value ? { ok: true, phone: r.phone, channel: r.channel, provider: r.provider } : { ok: false, error: "invalid" };
    };
    const seen = await first();
    if (seen) return seen;
    if (
      (await overLimit(o.key, VERIFY_LIMITS.member.limit, VERIFY_LIMITS.member.windowSec)) ||
      (await overLimit(phoneKey(phone), VERIFY_LIMITS.phone.limit, VERIFY_LIMITS.phone.windowSec))
    ) {
      return { ok: false, error: "rate" };
    }

    const provider = verifyMode(phone);
    const code = provider === "simulated" ? String(randomInt(100_000, 1_000_000)) : null;
    // The row is written before Twilio is called: the unique nonce lets exactly one of two concurrent submits send.
    let id: string;
    try {
      id = await withService(async (c) => {
        await c.query(`update phone_verifications set closed_at = now() where ${o.col} = $1 and closed_at is null`, [o.value]);
        return (
          await c.query<{ id: string }>(
            `insert into phone_verifications (${o.col}, phone, channel, provider, code_hash, sim_code, nonce, expires_at)
             values ($1, $2, $3, $4, $5, $6, $7, now() + make_interval(mins => $8)) returning id`,
            [o.value, phone, channel, provider, code ? codeHash(nonce, phone, code) : null, code, nonce, VERIFY_TTL_MIN],
          )
        ).rows[0].id;
      });
    } catch (e) {
      if ((e as { code?: string }).code === "23505") return (await first()) ?? { ok: false, error: "failed" }; // concurrent submit
      throw e;
    }

    if (provider === "twilio") {
      const r = await verifyDriver().start(phone, channel, TWILIO_TIMEOUT_MS);
      if (!r.ok) {
        await withService((c) => c.query("delete from phone_verifications where id = $1", [id]));
        log("WARNING", `verification start failed to ${maskRecipient(phone)}`, { error: r.error, channel });
        return { ok: false, error: r.error };
      }
    }
    // Counted only now that a code went out (lesson e).
    await hit(o.key, VERIFY_LIMITS.member.limit, VERIFY_LIMITS.member.windowSec);
    await hit(phoneKey(phone), VERIFY_LIMITS.phone.limit, VERIFY_LIMITS.phone.windowSec);
    log("INFO", `verification started to ${maskRecipient(phone)}`, { channel, provider });
    return { ok: true, phone, channel, provider };
  } catch (e) {
    log("ERROR", "verification start error", { error: errMsg(e) });
    return { ok: false, error: "failed" };
  }
}

/** Whether another member already proved this number (PLAN D129: one account per number). A number someone else only typed
 *  does not count: the person who can receive its code is its owner. */
export async function phoneVerifiedByOther(memberId: string, rawPhone: string): Promise<boolean> {
  const phone = toE164(rawPhone);
  if (!phone) return false;
  return !!(await withService((c) => c.query("select 1 from profiles where id <> $1 and phone_verified_at is not null and phone_key(phone) = phone_key($2)", [memberId, phone]))).rowCount;
}

export type ConfirmVerifyResult = "done" | "bad" | "expired" | "locked" | "none";

interface OpenRow { id: string; phone: string; provider: "twilio" | "simulated"; code_hash: string | null; nonce: string; attempts: number; expired: boolean }

/** Marks the member's phone verified in the caller's transaction (decision 9). */
async function markVerified(c: Db, memberId: string, row: OpenRow): Promise<boolean> {
  const closed = await c.query("update phone_verifications set closed_at = now() where id = $1 and closed_at is null", [row.id]);
  if (!closed.rowCount) return false;
  await c.query("update profiles set phone = $2, phone_verified_at = now(), phone_verified_via = $3 where id = $1", [memberId, row.phone, row.provider]);
  await c.query("insert into audit_log (actor, action, detail) values ($1, 'phone.verify', $2::jsonb)", [memberId, JSON.stringify({ via: row.provider })]);
  return true;
}

/**
 * Checks a code against the member's open verification: none, expired (and closed), locked after VERIFY_MAX_ATTEMPTS
 * wrong codes, bad, or done (profiles.phone, phone_verified_at and phone_verified_via set in one service transaction
 * with the audit row). The attempt is counted before Twilio is asked; a Twilio error gives it back (lesson e).
 * `onlyPhone` (E.164): "none" unless the open verification is for that number.
 */
export async function confirmPhoneVerification(memberId: string, code: string, onlyPhone?: string): Promise<ConfirmVerifyResult> {
  return confirmFor(ofMember(memberId), code, onlyPhone, (c, row) => markVerified(c, memberId, row));
}

/** Thrown inside the transaction of a right code when the applicant's account must not be opened after all: everything rolls back. */
class OpenRefused extends Error {}

/**
 * The code of an approved applicant's first sign-in (PLAN D114). When it is right, and only then, `open` opens the
 * account in the same transaction (the users row, whose insert builds the profile) and returns its id; the number
 * becomes the profile's verified number. `open` returning null (the application was rejected meanwhile, the account
 * exists by now, the profile came out without this number) rolls everything back and nobody is signed in.
 */
export async function confirmApplicantVerification(email: string, code: string, phone: string, open: (c: Db) => Promise<string | null>): Promise<{ userId: string } | null> {
  let userId: string | null = null;
  const result = await confirmFor(ofApplicant(email), code, phone, async (c, row) => {
    const closed = await c.query("update phone_verifications set closed_at = now() where id = $1 and closed_at is null", [row.id]);
    if (!closed.rowCount) return false;
    const id = await open(c);
    if (!id) throw new OpenRefused();
    await c.query("update profiles set phone = $2, phone_verified_at = now(), phone_verified_via = $3 where id = $1", [id, row.phone, row.provider]);
    await c.query("insert into audit_log (actor, action, detail) values ($1, 'account.open_by_phone', $2::jsonb), ($1, 'phone.verify', $2::jsonb)", [id, JSON.stringify({ via: row.provider })]);
    userId = id;
    return true;
  });
  return result === "done" && userId ? { userId } : null;
}

async function confirmFor(o: Owner, code: string, onlyPhone: string | undefined, done: (c: Db, row: OpenRow) => Promise<boolean>): Promise<ConfirmVerifyResult> {
  const clean = typeof code === "string" && code.length <= 32 ? code.replace(/\s/g, "") : "";
  try {
    const step = await withService(async (c): Promise<ConfirmVerifyResult | { twilio: OpenRow }> => {
      const row = (
        await c.query<OpenRow>(
          `select id, phone, provider, code_hash, nonce::text as nonce, attempts, expires_at <= now() as expired
             from phone_verifications where ${o.col} = $1 and closed_at is null for update`,
          [o.value],
        )
      ).rows[0];
      if (!row) return "none";
      // Sign-in by phone (src/server/auth/phone-login.ts): only the verification of that very number counts; one the
      // member opened in their settings for another number is left as it is.
      if (onlyPhone && row.phone !== onlyPhone) return "none";
      if (row.expired) {
        await c.query("update phone_verifications set closed_at = now() where id = $1", [row.id]);
        return "expired";
      }
      if (row.attempts >= VERIFY_MAX_ATTEMPTS) return "locked";
      if (!/^\d{6}$/.test(clean)) return "bad"; // not a code: not counted
      const attempts = (await c.query<{ attempts: number }>("update phone_verifications set attempts = attempts + 1 where id = $1 returning attempts", [row.id]))
        .rows[0].attempts;
      if (row.provider === "twilio") return { twilio: { ...row, attempts } };
      const want = Buffer.from(row.code_hash ?? "", "hex");
      const got = Buffer.from(codeHash(row.nonce, row.phone, clean), "hex");
      if (want.length === got.length && timingSafeEqual(want, got)) return (await done(c, row)) ? "done" : "none";
      return attempts >= VERIFY_MAX_ATTEMPTS ? "locked" : "bad";
    });
    if (typeof step === "string") {
      if (step === "done") log("INFO", "phone verified", { via: "simulated" });
      return step;
    }
    // Twilio: the attempt is committed; no connection is held during the call.
    const row = step.twilio;
    const check = await verifyDriver().check(row.phone, clean, TWILIO_TIMEOUT_MS);
    if (check === "approved") {
      const ok = await withService((c) => done(c, row));
      if (ok) log("INFO", "phone verified", { via: "twilio" });
      return ok ? "done" : "none";
    }
    if (check === "expired") {
      await withService((c) => c.query("update phone_verifications set closed_at = now() where id = $1 and closed_at is null", [row.id]));
      return "expired";
    }
    if (check === "failed") {
      await withService((c) => c.query("update phone_verifications set attempts = greatest(attempts - 1, 0) where id = $1", [row.id]));
      log("WARNING", "verification check failed", { provider: "twilio" });
      return "bad";
    }
    return row.attempts >= VERIFY_MAX_ATTEMPTS ? "locked" : "bad";
  } catch (e) {
    if (e instanceof OpenRefused) log("WARNING", "applicant account not opened after a right code");
    else log("ERROR", "verification confirm error", { error: errMsg(e) });
    return "bad";
  }
}

/** Closes the member's open verification (the "Change number" link). Never throws. */
export async function cancelPhoneVerification(memberId: string): Promise<void> {
  try {
    await withService((c) => c.query("update phone_verifications set closed_at = now() where member_id = $1 and closed_at is null", [memberId]));
  } catch (e) {
    log("ERROR", "verification cancel error", { error: errMsg(e) });
  }
}

/** The applicant's open, unexpired verification (PLAN D114; the local run prints its simulated code). */
export async function pendingApplicantVerification(email: string) {
  return pendingFor(ofApplicant(email));
}

/** The member's open, unexpired verification, with the plain code only for simulated rows (shown on screen). */
export async function pendingPhoneVerification(memberId: string) {
  return pendingFor(ofMember(memberId));
}

async function pendingFor(o: Owner): Promise<{ phone: string; channel: VerifyChannel; expiresAt: string; simulatedCode: string | null } | null> {
  const r = (
    await withService((c) =>
      c.query<{ phone: string; channel: VerifyChannel; expires_at: Date; provider: string; sim_code: string | null }>(
        `select phone, channel, expires_at, provider, sim_code from phone_verifications
          where ${o.col} = $1 and closed_at is null and expires_at > now()`,
        [o.value],
      ),
    )
  ).rows[0];
  if (!r) return null;
  return { phone: r.phone, channel: r.channel, expiresAt: new Date(r.expires_at).toISOString(), simulatedCode: r.provider === "simulated" ? r.sim_code : null };
}
