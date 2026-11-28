import { describe, expect, it } from "vitest";
import { HERO_FACTS_DEFAULT, isSafeSvg, SETTING_KEYS, validateSetting } from "@/lib/schemas/settings";
import { defaultSettings } from "@/server/seed/content";
import raw from "@/server/seed/data/site-settings-and-about-sections.json";

// D11 (site settings), docs/plans/M2.md decision 18: admin-edited settings JSON is validated per section.
const clone = <T>(v: T): T => structuredClone(v);

describe("site settings sections (D11)", () => {
  it("every seeded default section passes its schema", () => {
    for (const [key, value] of Object.entries({ ...raw, ...defaultSettings, HERO_FACTS: HERO_FACTS_DEFAULT })) {
      const r = validateSetting(key, value);
      expect(r, `${key}: ${JSON.stringify(!r.ok && r.issues)}`).toEqual({ ok: true, value: expect.anything() });
    }
  });

  it("has a schema for every seeded key and HERO_FACTS", () => {
    for (const key of [...Object.keys(raw), "HERO_FACTS"]) expect(SETTING_KEYS).toContain(key);
  });

  it("rejects a wrong type", () => {
    expect(validateSetting("CLIENT_REGISTRATION_OPEN", "yes").ok).toBe(false);
    // D101: the coming-soon card is a plain yes or no
    expect(validateSetting("COMING_EVENT", false).ok).toBe(true);
    expect(validateSetting("COMING_EVENT", "soon").ok).toBe(false);
    expect(validateSetting("CANCELLATION_DEADLINE_HOURS", 12.5).ok).toBe(false);
    expect(validateSetting("CANCELLATION_DEADLINE_HOURS", -1).ok).toBe(false);
    expect(validateSetting("DEFAULT_LANGUAGE", "fr").ok).toBe(false);
    const hero = clone(raw.HERO_SECTION) as Record<string, unknown>;
    hero.slides = "not a list";
    const r = validateSetting("HERO_SECTION", hero);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues[0].path).toBe("slides");
  });

  it("rejects a text with a missing language", () => {
    const s = clone(raw.JOIN_CTA_SECTION) as { description: Record<string, string> };
    delete s.description.he;
    const r = validateSetting("JOIN_CTA_SECTION", s);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.map((i) => i.path)).toContain("description.he");
  });

  it("rejects unknown fields (typos) inside a section", () => {
    expect(validateSetting("CONTACT_INFO", { ...raw.CONTACT_INFO, emial: "x" }).ok).toBe(false);
  });

  it("rejects an SVG with an onload handler, a script or a javascript: URL (decision 18)", () => {
    for (const bad of [
      '<svg onload="alert(1)"></svg>',
      "<svg><script>alert(1)</script></svg>",
      '<svg><a href="javascript:alert(1)"><path/></a></svg>',
      "<svg><foreignObject><div/></foreignObject></svg>",
      "<img src=x>",
    ]) {
      expect(isSafeSvg(bad), bad).toBe(false);
      const hero = { ...clone(raw.HERO_SECTION), badgeIconSvg: bad };
      const r = validateSetting("HERO_SECTION", hero);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.issues[0]).toEqual({ path: "badgeIconSvg", message: "svg" });
    }
    const steps = clone(raw.HOW_IT_WORKS_SECTION);
    steps.steps[1].iconSvg = '<svg width="24" ONLOAD = "x()"></svg>';
    expect(validateSetting("HOW_IT_WORKS_SECTION", steps).ok).toBe(false);
  });

  it("accepts an empty SVG (no icon) and a plain SVG", () => {
    expect(isSafeSvg("")).toBe(true);
    expect(isSafeSvg('<svg viewBox="0 0 24 24"><path d="M0 0h24"/></svg>')).toBe(true);
  });

  it("validates HERO_FACTS (decision 13)", () => {
    expect(validateSetting("HERO_FACTS", { ...HERO_FACTS_DEFAULT, companies: { ar: "+350", en: "+350", he: "+350" } }).ok).toBe(true);
    expect(validateSetting("HERO_FACTS", { ...HERO_FACTS_DEFAULT, since: "17" }).ok).toBe(false);
    expect(validateSetting("HERO_FACTS", { members: HERO_FACTS_DEFAULT.members, since: "2017" }).ok).toBe(false);
  });

  it("passes keys without a schema through as JSON", () => {
    expect(validateSetting("SOME_FUTURE_KEY", { anything: [1, 2] })).toEqual({ ok: true, value: { anything: [1, 2] } });
  });
});
