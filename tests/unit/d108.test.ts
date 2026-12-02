import { describe, expect, it } from "vitest";
import admin from "@/i18n/messages/admin.json";
import guidance from "@/i18n/messages/guidance.json";
import onboarding from "@/i18n/messages/onboarding.json";
import { communityInsights, seeksMentor } from "@/lib/insights";
import { personFit } from "@/lib/recommend";
import { SECTION_SCHEMAS } from "@/lib/schemas/profile";

// PLAN D108 (2 Dec 2026): "I'm looking for a mentor" on the member's own profile, so the team knows who asked.

describe("looking for a mentor", () => {
  it("is part of the private 'what I'm looking for' form", () => {
    const on = SECTION_SCHEMAS.looking.safeParse({ mentee_request: "on" });
    const off = SECTION_SCHEMAS.looking.safeParse({});
    expect(on.success && on.data.mentee_request).toBe(true);
    expect(off.success && off.data.mentee_request).toBe(false);
  });

  it("counts the profile switch and the goal from the welcome questions, once per member", () => {
    const goal = onboarding.ar.goals.options[4];
    expect(seeksMentor({ mentee_requested_at: "2026-12-02T10:00:00Z", career_goals: [] })).toBe(true);
    expect(seeksMentor({ career_goals: [goal] })).toBe(true);
    expect(seeksMentor({ career_goals: [onboarding.ar.goals.options[0]] })).toBe(false);
    const base = { status: "active" as const, sector: null, city: null, help_offers: [], open_to_mentoring: false, headline: null, bio: null,
      avatar_url: null, linkedin_url: null, company: null, company_id: null, years_experience: null, interests: [] };
    const i = communityInsights([
      { ...base, career_goals: [goal], mentee_requested_at: "2026-12-02T10:00:00Z" },
      { ...base, career_goals: [goal] },
      { ...base, career_goals: [] },
    ]);
    expect(i.mentors.seeking).toBe(2);
  });

  it("suggests an approved mentor to a member who switched it on, with the mentoring reason", () => {
    const v = { career_goals: [], headline: null, years_experience: null, sector: null, city: null, interests: [], current_interests: [], company_id: null };
    expect(personFit({ id: "m", open_to_mentoring: true }, { ...v, mentee_requested_at: "2026-12-02T10:00:00Z" }, []).why).toEqual([{ key: "pMentor" }]);
    expect(personFit({ id: "m", open_to_mentoring: true }, v, []).why).toEqual([]);
    expect(personFit({ id: "m", open_to_mentoring: false }, { ...v, mentee_requested_at: "2026-12-02T10:00:00Z" }, []).why).toEqual([]);
  });

  it("has its copy in the three languages, without long dashes", () => {
    for (const l of ["ar", "en", "he"] as const) {
      for (const s of [...Object.values(guidance[l].next.mentee), admin[l].overview.insights.mentorsSeek]) { expect(s.length).toBeGreaterThan(0); expect(s).not.toMatch(/[–—]/); }
    }
  });
});
