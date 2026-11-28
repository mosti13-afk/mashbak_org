import { afterAll, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/health/route";
import { closePools } from "@/server/db";
import { TEST_ENV } from "./env";

// /api/health (docs/plans/M1.md task B2.3): liveness plus a database ping, used by deploy smoke tests.
afterAll(async () => {
  process.env.DATABASE_URL = TEST_ENV.DATABASE_URL;
  await closePools();
});

describe("GET /api/health", () => {
  it("returns ok and db true when the database answers", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, db: true });
  });

  it("returns 503 without the error details when the database is unreachable", async () => {
    await closePools();
    process.env.DATABASE_URL = TEST_ENV.DATABASE_URL.replace(":mashbak_web@", ":wrong-password@");
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false, db: false });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});
