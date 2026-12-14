import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/outbox/route";
import { closePools } from "@/server/db";

// /api/cron/outbox (docs/plans/M2.md decision 11): Bearer CRON_SECRET, compared in constant time.
const call = (auth?: string) => GET(new Request("http://localhost:3000/api/cron/outbox", { headers: auth ? { authorization: auth } : {} }));

afterEach(() => vi.unstubAllEnvs());
afterAll(closePools);

describe("GET /api/cron/outbox", () => {
  it("answers 401 without a bearer, with a wrong one, and when no secret is configured", async () => {
    vi.stubEnv("CRON_SECRET", "cron-test-secret");
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect((await call("cron-test-secret")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
  });

  it("answers 200 with the retry counts, the resumed bulk work and the bulk lane result for the right bearer (M4 decision 12)", async () => {
    vi.stubEnv("CRON_SECRET", "cron-test-secret");
    vi.spyOn(console, "log").mockImplementation(() => {});
    const res = await call("Bearer cron-test-secret");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      processed: expect.any(Number), sent: expect.any(Number), failed: expect.any(Number),
      resumed: { digest: expect.any(Number), broadcasts: expect.any(Number) },
      bulk: { sent: expect.any(Number), failed: expect.any(Number), throttled: expect.any(Boolean) },
      // M5 (docs/plans/M5.md section 2 routes): the WhatsApp bulk lane and the housekeeping run in the same call.
      bulkWhatsapp: { sent: expect.any(Number), failed: expect.any(Number), throttled: expect.any(Boolean), held: expect.any(Boolean) },
      // PLAN D85: the shared calendar invites
      calendar: { synced: expect.any(Number), failed: expect.any(Number), deleted: expect.any(Number) },
      cleanup: {
        verifications: expect.any(Number), webhookEvents: expect.any(Number), staleAi: expect.any(Number), rateLimits: expect.any(Number),
        loginCodes: expect.any(Number), privateText: expect.any(Number), rejected: expect.any(Number), sendLog: expect.any(Number), waInbox: expect.any(Number), preapproved: expect.any(Number),
      },
    });
  });
});
