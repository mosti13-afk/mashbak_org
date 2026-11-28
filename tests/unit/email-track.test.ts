import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/db", () => ({ withService: vi.fn() }));

import { withService } from "@/server/db";
import { clickTarget, recordClick, recordOpen } from "@/server/notify/track";

// Email opens and clicks (PLAN D59): the click route only ever redirects inside the site, and nothing is written for
// a malformed id, a crawler or a request without a user agent.
const T = "3f2a6c1e-8b4d-4c2a-9e1f-0a1b2c3d4e5f";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";

describe("email click target", () => {
  it("keeps internal page paths with their locale, query and fragment", () => {
    for (const ok of ["/ar", "/ar/app", "/en/app/jobs/3f2a6c1e-8b4d-4c2a-9e1f-0a1b2c3d4e5f", "/he/app/members?f=chats", "/ar/app/events/x#survey", "/en/login"]) {
      expect(clickTarget(ok), ok).toBe(ok);
    }
  });

  it("sends anything else to the home page: other sites, scheme tricks, missing locale, traversal", () => {
    for (const bad of [
      null, undefined, "", "https://evil.example", "//evil.example", "/ar//evil.example", "/\\evil.example", "/ar/\\evil", "javascript:alert(1)",
      "/app/jobs", "/fr/app", "ar/app", "/ar/../admin", "/ar/app\nx", "/ar/app x", `/ar/${"a".repeat(400)}`, "/ar@evil.example", "/ar:80",
    ]) {
      expect(clickTarget(bad), String(bad)).toBe("/");
    }
  });
});

describe("email signal writes", () => {
  it("writes once for a real mail app and never for a malformed id, a crawler or an empty user agent", async () => {
    const db = vi.mocked(withService);
    db.mockReset();
    db.mockResolvedValue(undefined as never);
    await recordOpen("not-a-uuid", UA);
    await recordOpen(`${T}' or 1=1`, UA);
    await recordClick(T, "Googlebot/2.1");
    await recordClick(T, "");
    await recordOpen(T, null);
    expect(db).not.toHaveBeenCalled();
    await recordOpen(T, UA);
    await recordClick(T.toUpperCase(), UA);
    expect(db).toHaveBeenCalledTimes(2);
  });

  it("never throws when the database does", async () => {
    vi.mocked(withService).mockRejectedValue(new Error("down"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(recordOpen(T, UA)).resolves.toBeUndefined();
    await expect(recordClick(T, UA)).resolves.toBeUndefined();
    err.mockRestore();
  });
});
