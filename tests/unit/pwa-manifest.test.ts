import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import pwa from "@/i18n/messages/pwa.json";

// PWA manifest (spec 7.12, X4; docs/plans/M5.md decision 17): names from pwa.json, icons on disk, start_url, display, colours.
describe("web app manifest (7.12, X4)", () => {
  const m = manifest();
  const M = pwa.ar.manifest;

  it("takes its names and shortcuts from pwa.json", () => {
    expect(m.name).toBe(M.name);
    expect(m.short_name).toBe(M.shortName);
    expect(m.description).toBe(M.description);
    expect(m.shortcuts?.map((s) => [s.name, s.short_name, s.url])).toEqual([
      [M.jobs, M.jobsShort, "/app/jobs"],
      [M.events, M.eventsShort, "/app/events"],
      [M.members, M.membersShort, "/app/members"],
    ]);
  });

  it("starts the member app standalone, in navy", () => {
    expect(m.start_url).toBe("/app?source=pwa");
    expect(m.scope).toBe("/");
    expect(m.display).toBe("standalone");
    expect(m.theme_color).toBe("#0a476d");
    expect(m.dir).toBe("rtl");
    expect(m.lang).toBe("ar");
  });

  it("lists 192 and 512 icons and a maskable one, all present in public/", () => {
    const icons = m.icons ?? [];
    expect(icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
    const files = [...icons, ...(m.shortcuts ?? []).flatMap((s) => s.icons ?? [])].map((i) => i.src);
    for (const src of files) {
      expect(src.startsWith("/")).toBe(true);
      expect(existsSync(join(process.cwd(), "public", src)), src).toBe(true);
    }
  });

  it("the service worker never caches /api or non-GET requests and precaches files that exist", () => {
    const sw = readFileSync(join(process.cwd(), "public/sw.js"), "utf8");
    expect(sw).toContain('url.pathname.startsWith("/api/")');
    expect(sw).toContain('req.method !== "GET"');
    const pre = sw.match(/const PRECACHE = \[([\s\S]*?)\];/)?.[1] ?? "";
    const paths = [...pre.matchAll(/"(\/[^"]+)"/g)].map((x) => x[1]);
    expect(sw).toContain('const OFFLINE = "/offline.html"');
    expect(pre).toContain("OFFLINE");
    expect(paths.length).toBeGreaterThan(0);
    for (const p of paths) expect(existsSync(join(process.cwd(), "public", p)), p).toBe(true);
  });
});
