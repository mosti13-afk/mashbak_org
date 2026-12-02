import { describe, expect, it } from "vitest";
import guidance from "@/i18n/messages/guidance.json";
import onboarding from "@/i18n/messages/onboarding.json";
import { topicOf, AI_TOPICS } from "@/lib/ai-topic";
import { nextLive } from "@/lib/live";
import { isAhead, joinedWithin } from "@/lib/newcomer";
import { challengesFor, optionIndex } from "@/lib/onboarding-answers";
import { givesMostly } from "@/lib/recommend";
import templates from "@/server/notify/templates.json";

// The decisions of 2 Dec 2026 after the full analysis (PLAN D109 to D113): the pure rules behind them.
const LOCALES = ["ar", "en", "he"] as const;

describe("D109: a goal for members who are not moving jobs, and the wording fixes", () => {
  it("\"growing in my current role\" is the seventh goal in the three languages, after the six that were there", () => {
    for (const l of LOCALES) expect(onboarding[l].goals.options).toHaveLength(7);
    expect(onboarding.ar.goals.options[6]).toBe("التطوّر في دوري الحالي");
    expect(onboarding.ar.goals.options[4]).toBe("إيجاد مرشد أو مرشدة"); // the indexes other code relies on did not move
    expect(optionIndex("goals", onboarding.he.goals.options[6])).toBe(6);
  });
  it("the goal has its own challenges and its own question for Mashbakni", () => {
    expect(challengesFor([6])).toEqual([2, 4, 6]);
    for (const l of LOCALES) expect(guidance[l].next.askGoal).toHaveLength(onboarding[l].goals.options.length);
  });
  it("a member who wants to help and to grow is not treated as someone who only gives", () => {
    const G = onboarding.ar.goals.options;
    expect(givesMostly({ career_goals: [G[5]], headline: "Engineer" })).toBe(true);
    expect(givesMostly({ career_goals: [G[5], G[6]], headline: "Engineer" })).toBe(false);
  });
  it("the Arabic says «أصبحت», and the welcome names the email or the phone number", () => {
    expect(onboarding.ar.saved).toContain("أصبحت");
    expect(JSON.stringify(onboarding.ar) + JSON.stringify(templates)).not.toMatch(/صرت|صارت/);
    const body = templates.application_approved.body;
    expect(body.ar).toContain("أصبحت من أعضاء مشبك");
    expect(body.ar).toContain("رقم الهاتف");
    expect(body.en).toContain("phone number");
    expect(body.he).toContain("מספר הטלפון");
  });
});

describe("D110 and D111: time rules", () => {
  const now = new Date("2026-12-10T10:00:00Z");
  it("a newcomer is a member who joined within the given days", () => {
    expect(joinedWithin("2026-12-01T10:00:00Z", 14, now)).toBe(true);
    expect(joinedWithin("2026-11-20T10:00:00Z", 14, now)).toBe(false);
    expect(joinedWithin("2026-12-01T10:00:00Z", 7, now)).toBe(false);
    expect(joinedWithin(null, 14, now)).toBe(false);
    expect(joinedWithin("not a date", 14, now)).toBe(false);
  });
  it("a notice time is ahead or past", () => {
    expect(isAhead("2026-12-11T10:00:00Z", now)).toBe(true);
    expect(isAhead("2026-12-09T10:00:00Z", now)).toBe(false);
  });
});

describe("D112: what one answer from the server means for the bell and the toast", () => {
  const n = (id: string) => ({ id, title: "طلب تشبيك" });
  it("the first answer sets the bell and shows no toast for what was already unread", () => {
    expect(nextLive(undefined, { badge: 3, latest: n("a") })).toEqual({ badge: 3, latestId: "a", toast: null });
  });
  it("a different newest notification shows once", () => {
    expect(nextLive("a", { badge: 4, latest: n("b") }).toast).toEqual(n("b"));
    expect(nextLive("b", { badge: 4, latest: n("b") }).toast).toBeNull();
    expect(nextLive(null, { badge: 1, latest: n("c") }).toast).toEqual(n("c")); // nothing was unread, now one is
  });
  it("reading everything clears the bell without a toast, and a bad number reads as zero", () => {
    expect(nextLive("b", { badge: 0, latest: null })).toEqual({ badge: 0, latestId: null, toast: null });
    expect(nextLive("b", { badge: Number.NaN, latest: null }).badge).toBe(0);
  });
});

describe("D113: the topic of a question to Mashbakni", () => {
  it("sorts questions in the three languages", () => {
    const cases: [string, (typeof AI_TOPICS)[number]][] = [
      ["أي وظائف مفتوحة تناسبني، ومن يمكنه أن يوصي بي؟", "jobs"],
      ["كيف أجعل سيرتي الذاتية أقوى؟", "cv"],
      ["اقتراح نبذة لملفي الشخصي", "cv"],
      ["كيف أستعد لمقابلة على وظيفة إدارية؟", "interview"],
      ["كيف أستعد لمحادثة عن الراتب؟", "salary"],
      ["أفكر في تغيير مجالي. من أين أبدأ؟", "career"],
      ["من في مجالي يستحق التعرّف عليه أولًا؟", "people"],
      ["أي فعالية قادمة تناسب أهدافي؟", "events"],
      ["How do I negotiate my salary in an interview?", "salary"],
      ["Which open jobs fit me?", "jobs"],
      ["Who here could mentor me?", "people"],
      ["איך להתכונן לראיון עבודה?", "interview"],
      ["אילו משרות פתוחות מתאימות לי?", "jobs"],
      ["How do I change my notification settings?", "platform"],
      ["شكرًا", "other"],
      ["", "other"],
    ];
    for (const [q, t] of cases) expect(topicOf(q), q).toBe(t);
  });
});
