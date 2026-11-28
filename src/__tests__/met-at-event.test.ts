import { describe, expect, it } from "vitest";
import { checkedInPeers, metWindowOpen } from "@/lib/met";
import { memberDict } from "@/i18n/member";
import type { Profile, Registration } from "@/lib/types";

const DAY = 86_400_000;
const NOW = Date.parse("2026-11-28T12:00:00Z");
const iso = (ms: number) => new Date(ms).toISOString();

function person(id: string, extra: Partial<Profile> = {}): Profile {
  return {
    id, role: "member", status: "active", full_name_ar: `اسم ${id}`, full_name_en: `Name ${id}`, email: `${id}@example.com`, phone: "+972500000000",
    avatar_url: null, headline: "Engineer", company: "Acme", sector: null, city: null, years_experience: null, linkedin_url: null, bio: null,
    career_goals: [], interests: [], open_to_mentoring: false, show_phone_to_connections: true, locale: "ar", created_at: iso(NOW - 100 * DAY),
    show_at_events: true, ...extra,
  };
}
function reg(event_id: string, member_id: string, checked = true, extra: Partial<Registration> = {}): Registration {
  return {
    id: `${event_id}-${member_id}`, event_id, member_id, status: checked ? "attended" : "registered", checkin_code: `code-${member_id}`,
    checked_in_at: checked ? iso(NOW - 2 * DAY) : null, created_at: iso(NOW - 10 * DAY), ...extra,
  };
}

const event = { id: "ev1", starts_at: iso(NOW - 2 * DAY - 3_600_000), ends_at: iso(NOW - 2 * DAY + 3_600_000) };
const profiles = [person("me"), person("a"), person("b"), person("hidden", { show_at_events: false }), person("noshow"), person("other"), person("pending", { status: "pending" }), person("cx")];
const registrations = [
  reg("ev1", "me"), reg("ev1", "a"), reg("ev1", "b"), reg("ev1", "hidden"), reg("ev1", "noshow", false), reg("ev2", "other"), reg("ev1", "pending"),
  reg("ev1", "cx", true, { status: "cancelled" }),
];
const base = { eventId: "ev1", viewerId: "me", event, registrations, profiles };
const ids = (list: { id: string }[]) => list.map((p) => p.id).sort();

describe("«تعرّفت عليهم؟» rules (demo mirror of event_checked_in_peers)", () => {
  it("lists opted-in members who checked in to the same event", () => {
    expect(ids(checkedInPeers(base, NOW))).toEqual(["a", "b"]);
  });

  it("returns nothing when the viewer did not check in", () => {
    const regs = registrations.map((r) => (r.member_id === "me" ? { ...r, checked_in_at: null, status: "registered" as const } : r));
    expect(checkedInPeers({ ...base, registrations: regs }, NOW)).toEqual([]);
    expect(checkedInPeers({ ...base, viewerId: "noshow" }, NOW)).toEqual([]);
  });

  it("returns nothing to a member of another event or a stranger", () => {
    expect(checkedInPeers({ ...base, viewerId: "other" }, NOW)).toEqual([]);
    expect(checkedInPeers({ ...base, viewerId: "nobody" }, NOW)).toEqual([]);
  });

  it("returns nothing when the viewer checked in but has not opted in", () => {
    const ps = profiles.map((p) => (p.id === "me" ? { ...p, show_at_events: false } : p));
    expect(checkedInPeers({ ...base, profiles: ps }, NOW)).toEqual([]);
    const unset = profiles.map((p) => (p.id === "me" ? { ...p, show_at_events: undefined } : p));
    expect(checkedInPeers({ ...base, profiles: unset }, NOW)).toEqual([]);
  });

  it("excludes peers who did not opt in", () => {
    expect(ids(checkedInPeers(base, NOW))).not.toContain("hidden");
  });

  it("excludes peers who registered but did not check in", () => {
    expect(ids(checkedInPeers(base, NOW))).not.toContain("noshow");
  });

  it("excludes check-ins at other events, inactive members and cancelled rows", () => {
    const got = ids(checkedInPeers(base, NOW));
    expect(got).not.toContain("other");
    expect(got).not.toContain("pending");
    expect(got).not.toContain("cx");
  });

  it("excludes the viewer from their own list", () => {
    expect(ids(checkedInPeers(base, NOW))).not.toContain("me");
  });

  it("closes 14 days after the event ends", () => {
    const end = Date.parse(event.ends_at);
    expect(checkedInPeers(base, end + 14 * DAY - 1000)).toHaveLength(2);
    expect(checkedInPeers(base, end + 14 * DAY + 1000)).toEqual([]);
    expect(metWindowOpen(event, iso(NOW - DAY), end + 15 * DAY)).toBe(false);
  });

  it("falls back to the start time when an event has no end", () => {
    const noEnd = { ...event, ends_at: "" };
    const start = Date.parse(event.starts_at);
    expect(metWindowOpen(noEnd, iso(start), start + 13 * DAY)).toBe(true);
    expect(metWindowOpen(noEnd, iso(start), start + 15 * DAY)).toBe(false);
  });

  it("does not open before the viewer's check-in", () => {
    expect(metWindowOpen(event, iso(NOW + DAY), NOW)).toBe(false);
    expect(metWindowOpen(event, null, NOW)).toBe(false);
  });

  it("returns only public fields: never phone, email or registration data", () => {
    const [first] = checkedInPeers(base, NOW);
    expect(Object.keys(first).sort()).toEqual(["avatar_url", "company", "full_name_ar", "full_name_en", "headline", "id"]);
    const text = JSON.stringify(checkedInPeers(base, NOW));
    expect(text).not.toMatch(/@example\.com|\+972|code-|checked_in_at/);
  });
});

describe("«تعرّفت عليهم؟» copy", () => {
  const all = (["ar", "en", "he"] as const).map((l) => ({ ...memberDict[l].met, setting: memberDict[l].profile.showAtEvents, hint: memberDict[l].profile.showAtEventsHint }));

  it("calls it «تشبيك» in Arabic, never «لقاء» or «دردشة»", () => {
    const ar = Object.values(all[0]).join(" ");
    expect(memberDict.ar.met.request).toBe("طلب تشبيك");
    expect(memberDict.ar.profile.showAtEvents).toBe("أظهرني لمن حضر معي الفعالية");
    expect(ar).not.toMatch(/لقاء|دردش/);
  });

  it("has every string in all three languages, without long dashes", () => {
    for (const d of all) for (const s of Object.values(d)) {
      expect(s.trim().length).toBeGreaterThan(0);
      expect(s).not.toMatch(/[–—]/);
    }
    expect(memberDict.en.met.request).toMatch(/networking/i);
    expect(memberDict.he.met.request).toMatch(/נטוורקינג/);
  });
});
