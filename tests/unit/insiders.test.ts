import { createHash } from "node:crypto";
import { describe, expect, it, vi, afterEach } from "vitest";
import { insiderSignal, insiderWeight, rotateInsiders } from "@/lib/insiders";
import type { Insider } from "@/lib/types";

// CL-8, spec 7.4: fair insider rotation (docs/plans/M3.md decision 10, task A1.1).

const ins = (id: string, o: Partial<Insider> = {}): Insider => ({
  id, full_name_ar: id, full_name_en: id, avatar_url: null, headline: null, company: null,
  pending: 0, accepted: 0, answered: 0, total: 0, last_asked: null, ...o,
});
/** Stable uuid-shaped id (real viewers, jobs and companies are uuids). */
const uid = (s: string) => {
  const h = createHash("sha1").update(s).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const crowd = Array.from({ length: 12 }, (_, n) => ins(uid(`m${n}`)));
const ids = (l: Insider[]) => l.map((i) => i.id).join(",");
const NOW = Date.parse("2026-11-08T10:00:00Z");

afterEach(() => vi.useRealTimers());

describe("rotateInsiders (CL-8)", () => {
  it("keeps the same order for the same viewer, context and day", () => {
    const a = rotateInsiders(crowd, { viewerId: "v1", context: "job-1", day: "2026-11-08", now: NOW });
    const b = rotateInsiders([...crowd].reverse(), { viewerId: "v1", context: "job-1", day: "2026-11-08", now: NOW });
    expect(ids(a)).toBe(ids(b));
  });

  it("changes with another viewer, another context and the next day (at least 45 of 50 seeds differ)", () => {
    const base = (s: number) => ({ viewerId: uid(`v${s}`), context: uid(`job-${s}`), day: "2026-11-08", now: NOW });
    let viewer = 0, context = 0, day = 0;
    for (let s = 0; s < 50; s++) {
      const ref = ids(rotateInsiders(crowd, base(s)));
      if (ids(rotateInsiders(crowd, { ...base(s), viewerId: uid(`w${s}`) })) !== ref) viewer++;
      if (ids(rotateInsiders(crowd, { ...base(s), context: `company:${uid(`company-${s}`)}` })) !== ref) context++;
      if (ids(rotateInsiders(crowd, { ...base(s), day: "2026-11-09" })) !== ref) day++;
    }
    expect(viewer).toBeGreaterThanOrEqual(45);
    expect(context).toBeGreaterThanOrEqual(45);
    expect(day).toBeGreaterThanOrEqual(45);
  });

  it("removes the viewer and excluded ids", () => {
    const [a, b, c] = crowd.map((i) => i.id);
    const out = rotateInsiders(crowd, { viewerId: a, context: "c", exclude: [b, c], day: "2026-11-08", now: NOW });
    expect(out.some((i) => [a, b, c].includes(i.id))).toBe(false);
    expect(out).toHaveLength(9);
  });

  it("busy insiders sink: 5 pending requests reach the top third less often than 0 over 2,000 days", () => {
    const list = [ins("busy", { pending: 5, total: 5 }), ...Array.from({ length: 8 }, (_, n) => ins(`calm${n}`)), ins("free")];
    let busyTop = 0, freeTop = 0;
    const start = Date.parse("2020-01-01T12:00:00Z");
    for (let d = 0; d < 2000; d++) {
      const day = new Date(start + d * 864e5).toISOString().slice(0, 10);
      const top = rotateInsiders(list, { viewerId: "viewer", context: "job", day, now: NOW }).slice(0, Math.ceil(list.length / 3)).map((i) => i.id);
      if (top.includes("busy")) busyTop++;
      if (top.includes("free")) freeTop++;
    }
    expect(busyTop).toBeLessThan(freeTop);
    expect(insiderWeight(list[0], NOW)).toBeLessThan(insiderWeight(list[list.length - 1], NOW));
  });

  it("the default day flips at 00:00 Asia/Jerusalem (22:00 UTC in winter), not at 00:00 UTC", () => {
    const run = () => ids(rotateInsiders(crowd, { viewerId: "v", context: "c", now: NOW }));
    const at = (iso: string, day: string) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(iso));
      const got = run();
      vi.useRealTimers();
      expect(got).toBe(ids(rotateInsiders(crowd, { viewerId: "v", context: "c", day, now: NOW })));
      return got;
    };
    const before = at("2026-11-08T21:59:00Z", "2026-11-08"); // 23:59 in Jerusalem
    const after = at("2026-11-08T22:01:00Z", "2026-11-09"); // 00:01 in Jerusalem, still 8 Nov in UTC
    expect(after).not.toBe(before);
    at("2026-11-09T00:30:00Z", "2026-11-09"); // UTC midnight passes without a change
  });
});

describe("insiderSignal", () => {
  it("new, busy, responsive, steady", () => {
    expect(insiderSignal(ins("a"))).toBe("new");
    expect(insiderSignal(ins("b", { pending: 3, total: 4, answered: 1 }))).toBe("busy");
    expect(insiderSignal(ins("c", { pending: 0, total: 10, answered: 7 }))).toBe("responsive");
    expect(insiderSignal(ins("d", { pending: 1, total: 5, answered: 2 }))).toBe("steady");
    expect(insiderSignal(ins("e", { pending: 2, total: 2 }))).toBe("steady");
  });
});
