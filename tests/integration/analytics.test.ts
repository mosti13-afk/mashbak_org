import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/a/route";
import { recordEvent } from "@/server/analytics";
import { closePools } from "@/server/db";
import { service } from "./helpers";

// Cookieless analytics route (docs/plans/M2.md decision 5, task B5; Q32, D13).
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1";
function beacon(body: unknown, headers: Record<string, string> = {}) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return new Request("http://localhost:3000/api/a", {
    method: "POST",
    headers: { host: "localhost:3000", origin: "http://localhost:3000", "user-agent": UA, "content-type": "application/json", ...headers },
    body: text,
  });
}
const rows = async () =>
  (await service<{ event: string; path: string; locale: string; referrer_host: string; device: string; views: number }>(
    "select event, path, locale, referrer_host, device, views from analytics_daily order by event, path",
  )).rows;

beforeEach(async () => {
  await service("delete from analytics_daily");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(closePools);

describe("POST /api/a", () => {
  it("counts a page view twice into one row (views = 2), path and locale split, referrer host kept", async () => {
    for (let i = 0; i < 2; i++) {
      const res = await POST(beacon({ e: "page_view", p: "/ar/about/", r: "https://www.google.com/search?q=x" }));
      expect(res.status).toBe(204);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
    expect(await rows()).toEqual([{ event: "page_view", path: "/about", locale: "ar", referrer_host: "google.com", device: "mobile", views: 2 }]);
    const day = (await service<{ ok: boolean }>("select day = (now() at time zone 'Asia/Jerusalem')::date as ok from analytics_daily")).rows[0];
    expect(day.ok).toBe(true);
  });

  it("refuses a foreign Origin (403), a big body (413), bad JSON (400) and GET (405)", async () => {
    expect((await POST(beacon({ p: "/ar" }, { origin: "https://evil.example" }))).status).toBe(403);
    const noOrigin = new Request("http://localhost:3000/api/a", { method: "POST", headers: { host: "localhost:3000" }, body: "{}" });
    expect((await POST(noOrigin)).status).toBe(403);
    expect((await POST(beacon({ p: "/ar", r: "x".repeat(1100) }))).status).toBe(413);
    expect((await POST(beacon("{not json"))).status).toBe(400);
    expect((await POST(beacon({ p: "x".repeat(201) }))).status).toBe(400);
    expect(GET().status).toBe(405);
    expect(await rows()).toEqual([]);
  });

  it("does not count admin, member or API paths, nor bots or an empty user agent", async () => {
    for (const p of ["/ar/admin", "/en/app/events", "/api/health"]) expect((await POST(beacon({ p }))).status).toBe(204);
    await POST(beacon({ p: "/ar" }, { "user-agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" }));
    await POST(beacon({ p: "/ar" }, { "user-agent": "" }));
    expect(await rows()).toEqual([]);
  });

  it("accepts the funnel steps but refuses application_submitted from the beacon (400)", async () => {
    expect((await POST(beacon({ e: "application_started", p: "/he/application" }))).status).toBe(204);
    expect((await POST(beacon({ e: "application_step2", p: "/he/application" }))).status).toBe(204);
    expect((await POST(beacon({ e: "application_submitted", p: "/he/application" }))).status).toBe(400);
    expect((await rows()).map((r) => r.event)).toEqual(["application_started", "application_step2"]);
  });

  it("application_submitted is recorded on the server (no user agent needed)", async () => {
    await recordEvent({ event: "application_submitted", path: "/ar/application" });
    expect(await rows()).toEqual([{ event: "application_submitted", path: "/application", locale: "ar", referrer_host: "", device: "desktop", views: 1 }]);
  });

  it("analytics_daily stores no IP, user, agent or cookie column", async () => {
    const cols = (await service<{ column_name: string }>("select column_name from information_schema.columns where table_name = 'analytics_daily'")).rows.map((r) => r.column_name);
    expect(cols.sort()).toEqual(["day", "device", "event", "locale", "path", "referrer_host", "views"]);
    for (const c of cols) expect(c).not.toMatch(/ip|user|agent|cookie/);
  });
});
