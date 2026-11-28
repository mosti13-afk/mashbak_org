import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashLoginCode, MAX_CODE_ATTEMPTS, requestLoginCode, verifyLoginCode } from "@/server/auth/codes";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Email code sign-in (docs/specs/03-auth.md "Email code flow", spec 7.2; CL-6).
const email = (tag: string) => `${tag}-${randomUUID().slice(0, 8)}@mashbak.test`;
// A fresh client address per test, so the per-IP limit (10 per hour) only shows up where a test exercises it
const ip = () => `test-${randomUUID()}`;
/** Sets an address's code counter for this hour (the limit is 300 since 28 Nov 2026: a hall on one Wi-Fi is one address). */
const HOUR_MS = 60 * 60 * 1000;
async function used(from: string, count: number) {
  await service(
    "insert into rate_limits (key, window_start, count) values ($1, $2, $3) on conflict (key, window_start) do update set count = excluded.count",
    [`code:ip:${from}`, new Date(Math.floor(Date.now() / HOUR_MS) * HOUR_MS), count],
  );
}
const CODE = "135790";

async function approvedApplicant(e: string) {
  const row = {
    full_name: "Applicant Name", email: e, phone: "+972500000960", headline: "Data Analyst", company: "Intel", sector: "Hardware", city: "حيفا",
    years_experience: 6, linkedin_url: "https://www.linkedin.com/in/example", motivation: "To learn from peers", age_confirmed: true,
    gender: "female", date_of_birth: "1990-05-17", academic_title: "master", is_manager: true, mentoring_participated: false,
    locale: "ar", whatsapp_opt_in: true, sms_opt_in: false, status: "approved", reviewed_at: new Date().toISOString(),
  };
  const cols = Object.keys(row).join(", ");
  await service(`insert into applications (${cols}) select ${cols} from jsonb_populate_record(null::applications, $1::jsonb)`, [JSON.stringify(row)]);
}

const codes = async (e: string) =>
  (await service<{ code_hash: string; attempts: number; consumed_at: Date | null; ip: string; ttl: number }>(
    "select code_hash, attempts, consumed_at, ip, extract(epoch from expires_at - created_at)::int as ttl from login_codes where email = $1 order by created_at",
    [e],
  )).rows;

beforeEach(() => {
  process.env.E2E_FIXED_CODE = CODE;
});
afterEach(() => {
  delete process.env.E2E_FIXED_CODE;
  vi.restoreAllMocks();
});
afterAll(closePools);

describe("requestLoginCode (CL-6)", () => {
  it("stores only an HMAC of the code, emails it (simulated) and never logs the digits outside local", async () => {
    const e = email("hashed");
    await makeMember({ email: e });
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const from = ip();
    expect(await requestLoginCode(e, from, "en")).toBe("sent");
    const [row] = await codes(e);
    expect(row.code_hash).toBe(hashLoginCode(e, CODE));
    expect(row.code_hash).not.toContain(CODE);
    expect(row).toMatchObject({ attempts: 0, consumed_at: null, ip: from, ttl: 600 });
    const sent = (await service<{ status: string; body: string | null }>("select status, body from message_log where recipient = $1 and template = 'login_code'", [e])).rows;
    expect(sent).toEqual([{ status: "simulated", body: null }]);
    expect(log.mock.calls.flat().join("\n")).not.toContain(CODE);
  });

  it("normalises the email to lower case", async () => {
    const e = email("case");
    await makeMember({ email: e });
    expect(await requestLoginCode(`  ${e.toUpperCase()} `, ip(), "ar")).toBe("sent");
    expect(await codes(e)).toHaveLength(1);
    expect(await verifyLoginCode(e.toUpperCase(), CODE)).toMatchObject({ userId: expect.any(String) });
  });

  it("refuses an unknown email (notfound) and stores no code", async () => {
    const e = email("unknown");
    expect(await requestLoginCode(e, ip(), "en")).toBe("notfound");
    expect(await codes(e)).toHaveLength(0);
  });

  it("refuses a suspended member (suspended) and stores no code", async () => {
    const e = email("suspended");
    await makeMember({ email: e, status: "suspended" });
    expect(await requestLoginCode(e, ip(), "he")).toBe("suspended");
    expect(await codes(e)).toHaveLength(0);
  });

  it("allows 3 requests per email in 15 minutes; the fourth is rate limited", async () => {
    const e = email("rate");
    await makeMember({ email: e });
    const from = ip();
    for (let i = 0; i < 3; i++) expect(await requestLoginCode(e, from, "en")).toBe("sent");
    expect(await requestLoginCode(e, from, "en")).toBe("rate");
    expect(await codes(e)).toHaveLength(3);
  });

  // Security review 11 Nov: 3 codes per 15 minutes alone allowed 288 codes (1,440 guesses) a day per email from rotating
  // addresses. A day cap per email keeps a targeted guessing run at 50 tries a day and caps the mail sent to one member.
  it("allows 10 requests per email in a day; the eleventh is rate limited, even across 15-minute windows and addresses", async () => {
    const e = email("day");
    await makeMember({ email: e });
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const day = Date.parse("2031-03-04T00:01:00Z");
      for (let i = 0; i < 10; i++) {
        vi.setSystemTime(day + Math.floor(i / 3) * 15 * 60_000 + i * 1000);
        expect(await requestLoginCode(e, ip(), "en")).toBe("sent");
      }
      vi.setSystemTime(day + 4 * 15 * 60_000);
      expect(await requestLoginCode(e, ip(), "en")).toBe("rate");
      vi.setSystemTime(day + 24 * 60 * 60_000);
      expect(await requestLoginCode(e, ip(), "en")).toBe("sent");
    } finally {
      vi.useRealTimers();
    }
  });

  it("allows 300 requests per IP in an hour; the next is rate limited", async () => {
    const from = ip();
    // the eleventh person on a shared address is served (the old limit was 10)
    for (let i = 0; i < 11; i++) expect(await requestLoginCode(email("ip"), from, "en")).toBe("notfound");
    await used(from, 299);
    expect(await requestLoginCode(email("ip"), from, "en")).toBe("notfound");
    expect(await requestLoginCode(email("ip"), from, "en")).toBe("rate");
  });

  // Security review 11 Nov: the per-email counters ran before the per-IP one, so one address over its limit still added
  // two rate_limits rows per made-up email, without bound.
  it("an address over its hourly limit adds no rate-limit rows for the emails it tries", async () => {
    const from = ip();
    await used(from, 300);
    const sprayed = Array.from({ length: 5 }, () => email("spray"));
    for (const e of sprayed) expect(await requestLoginCode(e, from, "en")).toBe("rate");
    const keys = sprayed.flatMap((e) => [`code:email:${e}`, `code:email-day:${e}`]);
    expect((await service("select key from rate_limits where key = any($1)", [keys])).rows).toEqual([]);
  });
});

describe("verifyLoginCode (CL-6)", () => {
  it(`counts wrong codes; after ${MAX_CODE_ATTEMPTS} wrong attempts the code is locked, even for the right digits`, async () => {
    const e = email("attempts");
    await makeMember({ email: e });
    await requestLoginCode(e, ip(), "en");
    for (let i = 1; i < MAX_CODE_ATTEMPTS; i++) {
      expect(await verifyLoginCode(e, "000000")).toBe("invalid");
      expect((await codes(e))[0].attempts).toBe(i);
    }
    expect(await verifyLoginCode(e, "000000")).toBe("locked");
    expect(await verifyLoginCode(e, CODE)).toBe("locked"); // sixth attempt
    expect((await codes(e))[0].attempts).toBe(MAX_CODE_ATTEMPTS);
  });

  it("refuses an expired code", async () => {
    const e = email("expired");
    await makeMember({ email: e });
    await requestLoginCode(e, ip(), "en");
    await service("update login_codes set expires_at = now() - interval '1 second' where email = $1", [e]);
    expect(await verifyLoginCode(e, CODE)).toBe("expired");
  });

  it("accepts a code once", async () => {
    const e = email("single-use");
    const id = await makeMember({ email: e });
    await requestLoginCode(e, ip(), "en");
    expect(await verifyLoginCode(e, CODE)).toEqual({ userId: id });
    expect((await codes(e))[0].consumed_at).not.toBeNull();
    expect(await verifyLoginCode(e, CODE)).toBe("invalid");
  });

  it("a new request replaces the older code (Resend)", async () => {
    const e = email("resend");
    const id = await makeMember({ email: e });
    const from = ip();
    process.env.E2E_FIXED_CODE = "111111";
    await requestLoginCode(e, from, "en");
    process.env.E2E_FIXED_CODE = "222222";
    await requestLoginCode(e, from, "en");
    expect(await verifyLoginCode(e, "111111")).toBe("invalid");
    expect(await verifyLoginCode(e, "222222")).toEqual({ userId: id });
  });

  it("refuses a member suspended after the code was sent", async () => {
    const e = email("suspended-later");
    const id = await makeMember({ email: e });
    await requestLoginCode(e, ip(), "en");
    await service("update profiles set status = 'suspended' where id = $1", [id]);
    expect(await verifyLoginCode(e, CODE)).toBe("suspended");
  });

  it("first sign-in of an approved applicant creates the user, an active profile and the email identity; the next sign-in reuses them", async () => {
    const e = email("first");
    await approvedApplicant(e);
    await requestLoginCode(e, ip(), "ar");
    const first = await verifyLoginCode(e, CODE);
    expect(first).toEqual({ userId: expect.any(String) });
    const userId = (first as { userId: string }).userId;
    const user = (await service<{ id: string; verified: boolean }>("select id, email_verified_at is not null as verified from users where email = $1", [e])).rows;
    expect(user).toEqual([{ id: userId, verified: true }]);
    expect((await service("select status from profiles where id = $1", [userId])).rows).toEqual([{ status: "active" }]);
    const identities = () => service("select user_id, provider, subject from user_identities where user_id = $1", [userId]).then((r) => r.rows);
    expect(await identities()).toEqual([{ user_id: userId, provider: "email", subject: e }]);

    await requestLoginCode(e, ip(), "ar");
    expect(await verifyLoginCode(e, CODE)).toEqual({ userId });
    expect((await service("select id from users where email = $1", [e])).rowCount).toBe(1);
    expect(await identities()).toHaveLength(1);
  });

  it("an existing member's first email sign-in links the email identity to their account", async () => {
    const e = email("existing");
    const id = await makeMember({ email: e });
    await requestLoginCode(e, ip(), "en");
    expect(await verifyLoginCode(e, CODE)).toEqual({ userId: id });
    expect((await service("select provider, subject from user_identities where user_id = $1", [id])).rows).toEqual([{ provider: "email", subject: e }]);
  });
});
