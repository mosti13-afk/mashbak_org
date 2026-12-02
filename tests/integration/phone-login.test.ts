import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { memberByPhone, phoneLoginOffered, requestPhoneLoginCode, verifyPhoneLoginCode } from "@/server/auth/phone-login";
import { closePools } from "@/server/db";
import { __setDriversForTest } from "@/server/notify/providers/select";
import type { VerifyChannel, VerifyCheck, VerifyStart } from "@/server/notify/providers/types";
import { pendingPhoneVerification, startPhoneVerification } from "@/server/notify/verify";
import { dbNow, makeMember, service } from "./helpers";

// Sign-in with a code sent to the mobile number (PLAN D62, src/server/auth/phone-login.ts): who the number belongs
// to, what is sent, what a right and a wrong code do, and that a code nobody received by SMS never opens a session.
const start = vi.fn<(to: string, channel: VerifyChannel, timeoutMs: number) => Promise<VerifyStart>>(async () => ({ ok: true }));
const check = vi.fn<(to: string, code: string, timeoutMs: number) => Promise<VerifyCheck>>(async () => "approved");
const TWILIO = { TWILIO_ACCOUNT_SID: "ACfake", TWILIO_AUTH_TOKEN: "fake", TWILIO_VERIFY_SERVICE_SID: "VAfake" };

let n = 0;
/** A fresh Israeli mobile number in E.164 and as a member would type it. */
const number = () => {
  const tail = `${String(Date.now() % 100000).padStart(5, "0")}${String(n++ % 100).padStart(2, "0")}`;
  return { e164: `+97255${tail}`, typed: `055-${tail.slice(0, 3)} ${tail.slice(3)}` };
};
const ip = () => `t-${randomUUID()}`;
const codeOf = async (member: string) => (await pendingPhoneVerification(member))!.simulatedCode!;
const profileOf = async (id: string) =>
  (await service<{ phone: string | null; verified: boolean }>("select phone, phone_verified_at is not null as verified from profiles where id = $1", [id])).rows[0];
const openRows = async (id: string) => (await service("select 1 from phone_verifications where member_id = $1 and closed_at is null", [id])).rowCount;

let started: Date;
beforeAll(async () => {
  started = await dbNow();
});
beforeEach(() => {
  start.mockReset();
  start.mockResolvedValue({ ok: true });
  check.mockReset();
  check.mockResolvedValue("approved");
  __setDriversForTest({ verify: { start, check } });
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  for (const k of [...Object.keys(TWILIO), "SEND_ALLOWLIST"]) delete process.env[k];
  __setDriversForTest();
  vi.restoreAllMocks();
});
afterAll(async () => {
  await service("delete from rate_limits where (key like 'verify:%' or key like 'code:ip:t-%') and window_start >= $1::timestamptz - interval '1 day'", [started]);
  await closePools();
});

describe("who a number belongs to", () => {
  it("finds the member whether the profile keeps the number as typed or in E.164", async () => {
    const a = number();
    const typed = await makeMember({ phone: a.typed });
    expect(await memberByPhone(a.e164)).toEqual({ id: typed, status: "active" });
    const b = number();
    const e164 = await makeMember({ phone: b.e164 });
    expect(await memberByPhone(b.e164)).toEqual({ id: e164, status: "active" });
  });

  it("a number on two profiles belongs to nobody, unless exactly one of them verified it", async () => {
    const p = number();
    const first = await makeMember({ phone: p.e164 });
    await makeMember({ phone: p.typed });
    expect(await memberByPhone(p.e164)).toBeNull();
    expect(await requestPhoneLoginCode(p.typed, ip(), randomUUID())).toBe("notfound");
    await service("update profiles set phone_verified_at = now(), phone_verified_via = 'simulated' where id = $1", [first]);
    expect(await memberByPhone(p.e164)).toEqual({ id: first, status: "active" });
  });
});

describe("the code", () => {
  it("is offered in a test run, goes to the member's number, and the right code signs in and verifies the number", async () => {
    expect(phoneLoginOffered()).toBe(true);
    const p = number();
    const m = await makeMember({ phone: p.typed });
    expect(await requestPhoneLoginCode(p.typed, ip(), randomUUID())).toEqual({ sent: p.e164 });
    expect(await verifyPhoneLoginCode(p.e164, await codeOf(m))).toEqual({ userId: m });
    expect(await profileOf(m)).toEqual({ phone: p.e164, verified: true });
    expect(await openRows(m)).toBe(0);
  });

  it("a wrong code does not sign in, and the right one still works after it", async () => {
    const p = number();
    const m = await makeMember({ phone: p.e164 });
    await requestPhoneLoginCode(p.e164, ip(), randomUUID());
    const code = await codeOf(m);
    expect(await verifyPhoneLoginCode(p.e164, code === "000000" ? "111111" : "000000")).toBe("invalid");
    expect(await verifyPhoneLoginCode(p.e164, code)).toEqual({ userId: m });
  });

  it("the same form sent twice is one code", async () => {
    const p = number();
    const m = await makeMember({ phone: p.e164 });
    const nonce = randomUUID();
    const from = ip();
    expect(await requestPhoneLoginCode(p.e164, from, nonce)).toEqual({ sent: p.e164 });
    const code = await codeOf(m);
    expect(await requestPhoneLoginCode(p.e164, from, nonce)).toEqual({ sent: p.e164 });
    expect(await codeOf(m)).toBe(code);
  });

  it("an unknown number, a number that is not one, and a suspended member get no code", async () => {
    const unknown = number();
    expect(await requestPhoneLoginCode(unknown.e164, ip(), randomUUID())).toBe("notfound");
    expect(await requestPhoneLoginCode("hello", ip(), randomUUID())).toBe("phone");
    const p = number();
    const m = await makeMember({ phone: p.e164, status: "suspended" });
    expect(await requestPhoneLoginCode(p.e164, ip(), randomUUID())).toBe("suspended");
    expect(await openRows(m)).toBe(0);
    expect(start).not.toHaveBeenCalled();
  });

  it("a code the member asked for in their settings, for another number, signs nobody in", async () => {
    const mine = number();
    const other = number();
    const m = await makeMember({ phone: mine.e164 });
    // Settings: the member is verifying a new number; its code went to that number, not to the one on the profile
    expect((await startPhoneVerification(m, other.e164, "sms", randomUUID())).ok).toBe(true);
    const code = await codeOf(m);
    expect(await verifyPhoneLoginCode(mine.e164, code)).toBe("invalid");
    expect(await verifyPhoneLoginCode(other.e164, code)).toBe("invalid"); // nobody has that number yet
    expect(await openRows(m)).toBe(1);
    expect((await profileOf(m)).verified).toBe(false);
  });

  it("300 code requests an hour from one address, then no more", async () => {
    const p = number();
    await makeMember({ phone: p.e164 });
    const from = ip();
    for (let i = 0; i < 10; i++) expect(await requestPhoneLoginCode("hello-not-counted", from, randomUUID())).toBe("phone");
    // more than ten people on one address are served (28 Nov 2026: a hall on one Wi-Fi is one address)
    for (let i = 0; i < 12; i++) expect(await requestPhoneLoginCode(number().e164, from, randomUUID())).toBe("notfound");
    const HOUR_MS = 60 * 60 * 1000;
    await service(
      "insert into rate_limits (key, window_start, count) values ($1, $2, 300) on conflict (key, window_start) do update set count = excluded.count",
      [`code:ip:${from}`, new Date(Math.floor(Date.now() / HOUR_MS) * HOUR_MS)],
    );
    expect(await requestPhoneLoginCode(p.e164, from, randomUUID())).toBe("rate");
  });
});

describe("Twilio Verify", () => {
  it("sends by SMS to the member's number and signs in when Twilio approves the code", async () => {
    const p = number();
    Object.assign(process.env, TWILIO, { SEND_ALLOWLIST: p.e164 });
    const m = await makeMember({ phone: p.typed });
    expect(await requestPhoneLoginCode(p.typed, ip(), randomUUID())).toEqual({ sent: p.e164 });
    expect(start).toHaveBeenCalledWith(p.e164, "sms", expect.any(Number));
    check.mockResolvedValueOnce("wrong");
    expect(await verifyPhoneLoginCode(p.e164, "123456")).toBe("invalid");
    expect(await verifyPhoneLoginCode(p.e164, "654321")).toEqual({ userId: m });
    expect(check).toHaveBeenLastCalledWith(p.e164, "654321", expect.any(Number));
  });

  it("a failed send is told to the member and leaves nothing open", async () => {
    const p = number();
    Object.assign(process.env, TWILIO, { SEND_ALLOWLIST: p.e164 });
    const m = await makeMember({ phone: p.e164 });
    start.mockResolvedValueOnce({ ok: false, error: "failed" });
    expect(await requestPhoneLoginCode(p.e164, ip(), randomUUID())).toBe("send");
    expect(await openRows(m)).toBe(0);
  });
});

describe("an approved applicant's first sign-in (PLAN D114)", () => {
  // Before D114 an approved applicant had no profile until the first sign-in by email, so the number they gave on the
  // join form was "not found", while the welcome message said "your email or phone number".
  const applicant = async (phone: string, status: "approved" | "pending" | "rejected" = "approved", email = `d114-${randomUUID().slice(0, 8)}@mashbak.test`) => {
    await service(
      `insert into applications (full_name, email, phone, headline, company, years_experience, motivation, age_confirmed, status, reviewed_at)
       values ('Applicant By Phone', $1, $2, 'Product Manager', 'Acme', 6, '', true, $3::application_status, case when $3 = 'pending' then null else now() end)`,
      [email, phone, status],
    );
    return email;
  };
  const account = async (email: string) =>
    (await service<{ id: string; status: string; headline: string | null; phone: string | null; verified: boolean; email_verified: boolean }>(
      `select p.id, p.status::text as status, p.headline, p.phone, p.phone_verified_at is not null as verified, u.email_verified_at is not null as email_verified
         from users u join profiles p on p.id = u.id where lower(u.email::text) = lower($1)`,
      [email],
    )).rows[0];

  it("the number from the join form gets a code, and the right code signs the new member in", async () => {
    const p = number();
    const email = await applicant(p.typed);
    expect(await account(email)).toBeUndefined();
    expect(await requestPhoneLoginCode(p.typed, ip(), randomUUID())).toEqual({ sent: p.e164 });
    // The account is the one the first sign-in by email would have opened: active, filled from the application
    const opened = await account(email);
    expect(opened).toMatchObject({ status: "active", headline: "Product Manager", verified: false, email_verified: false });
    expect(await memberByPhone(p.e164)).toEqual({ id: opened.id, status: "active" });
    // A wrong code opens nothing; the right one signs in and verifies the number
    expect(await verifyPhoneLoginCode(p.e164, "000000")).toBe("invalid");
    expect(await verifyPhoneLoginCode(p.e164, await codeOf(opened.id))).toEqual({ userId: opened.id });
    expect((await account(email)).verified).toBe(true);
    expect((await service("select 1 from audit_log where actor = $1 and action = 'account.open_by_phone'", [opened.id])).rowCount).toBe(1);
    // Asking again is the ordinary member path: no second account
    expect(await requestPhoneLoginCode(p.e164, ip(), randomUUID())).toEqual({ sent: p.e164 });
    expect((await service("select 1 from users where lower(email::text) = lower($1)", [email])).rowCount).toBe(1);
  });

  it("an application still under review, or a rejected one, opens no account and gets no code", async () => {
    for (const status of ["pending", "rejected"] as const) {
      const p = number();
      const email = await applicant(p.e164, status);
      expect(await requestPhoneLoginCode(p.e164, ip(), randomUUID()), status).toBe("notfound");
      expect(await account(email), status).toBeUndefined();
      expect((await service("select 1 from users where lower(email::text) = lower($1)", [email])).rowCount, status).toBe(0);
    }
    expect(start).not.toHaveBeenCalled();
  });

  it("a number two approved applicants gave belongs to nobody, and no account is opened", async () => {
    const p = number();
    const a = await applicant(p.e164);
    const b = await applicant(p.typed);
    expect(await requestPhoneLoginCode(p.e164, ip(), randomUUID())).toBe("notfound");
    expect(await account(a)).toBeUndefined();
    expect(await account(b)).toBeUndefined();
  });

  it("a member's number wins over an applicant who gave the same one; a number two members share stays not found", async () => {
    const p = number();
    const member = await makeMember({ phone: p.e164 });
    const email = await applicant(p.e164);
    expect(await requestPhoneLoginCode(p.e164, ip(), randomUUID())).toEqual({ sent: p.e164 });
    expect(await openRows(member)).toBe(1);
    expect(await account(email)).toBeUndefined();

    const q = number();
    await makeMember({ phone: q.e164 });
    await makeMember({ phone: q.typed });
    const other = await applicant(q.e164);
    expect(await requestPhoneLoginCode(q.e164, ip(), randomUUID())).toBe("notfound");
    expect(await account(other)).toBeUndefined();
  });

  it("an applicant who already has an account is found by the number on their profile, not by the one on the old form", async () => {
    // Signed in by email before and then changed the number: the number from the join form no longer signs in
    const old = number();
    const now = number();
    const email = `d114-${randomUUID().slice(0, 8)}@mashbak.test`;
    await makeMember({ email, phone: now.e164 });
    await applicant(old.e164, "approved", email);
    expect(await requestPhoneLoginCode(old.e164, ip(), randomUUID())).toBe("notfound");
    expect(await requestPhoneLoginCode(now.e164, ip(), randomUUID())).toEqual({ sent: now.e164 });
  });

  it("a suspended profile with the applicant's email keeps the number out", async () => {
    const p = number();
    const email = `d114-${randomUUID().slice(0, 8)}@mashbak.test`;
    await makeMember({ email, status: "suspended" });
    await applicant(p.e164, "approved", email);
    expect(await requestPhoneLoginCode(p.e164, ip(), randomUUID())).toBe("notfound");
  });
});

describe("outside local and test runs", () => {
  // The module reads APP_ENV when it loads: a fresh copy for a staging run, with its own database pools.
  const staging = async () => {
    process.env.APP_ENV = "staging";
    vi.resetModules();
    return { login: await import("@/server/auth/phone-login"), db: await import("@/server/db") };
  };
  afterEach(() => {
    process.env.APP_ENV = "test";
    vi.resetModules();
  });

  it("without Twilio the option is not offered and no code is created or accepted", async () => {
    const p = number();
    const m = await makeMember({ phone: p.e164 });
    const { login, db } = await staging();
    try {
      expect(login.phoneLoginOffered()).toBe(false);
      expect(await login.requestPhoneLoginCode(p.e164, ip(), randomUUID())).toBe("send");
      expect(await login.verifyPhoneLoginCode(p.e164, "123456")).toBe("invalid");
    } finally {
      await db.closePools();
    }
    expect(await openRows(m)).toBe(0);
  });

  it("an approved applicant's number opens no account where the code would not really go out (D114)", async () => {
    const p = number();
    const email = `d114-${randomUUID().slice(0, 8)}@mashbak.test`;
    await service(
      `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status, reviewed_at)
       values ('Applicant On Staging', $1, $2, 'Engineer', 5, '', true, 'approved', now())`,
      [email, p.e164],
    );
    Object.assign(process.env, TWILIO); // offered, but this number is not on the allow-list: simulated
    const { login, db } = await staging();
    try {
      expect(await login.requestPhoneLoginCode(p.e164, ip(), randomUUID())).toBe("notfound");
    } finally {
      await db.closePools();
    }
    expect((await service("select 1 from users where lower(email::text) = lower($1)", [email])).rowCount).toBe(0);
  });

  it("with Twilio, a number the SMS would not really go to (simulated on staging) gets no code, and its simulated code opens nothing", async () => {
    const p = number();
    const m = await makeMember({ phone: p.e164 });
    // A simulated verification exists (the member started it in their settings on staging, the code is on their screen)
    expect((await startPhoneVerification(m, p.e164, "sms", randomUUID())).ok).toBe(true);
    const code = await codeOf(m);
    Object.assign(process.env, TWILIO);
    const { login, db } = await staging();
    try {
      expect(login.phoneLoginOffered()).toBe(true);
      expect(await login.requestPhoneLoginCode(p.e164, ip(), randomUUID())).toBe("send");
      expect(await login.verifyPhoneLoginCode(p.e164, code)).toBe("invalid");
    } finally {
      await db.closePools();
    }
    expect((await profileOf(m)).verified).toBe(false);
  });
});
