import { describe, expect, it } from "vitest";
import assistant from "@/i18n/messages/assistant.json";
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
    // True since PLAN D114: an approved applicant's first sign-in works with the number from the join form too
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
  const n = (id: string, at: string) => ({ id, title: "طلب تشبيك", at });
  const T1 = "2026-12-02T10:00:00.000Z", T2 = "2026-12-02T11:00:00.000Z";
  it("the first answer sets the bell and shows no toast for what was already unread", () => {
    expect(nextLive(undefined, { badge: 3, latest: n("a", T1) })).toEqual({ badge: 3, seen: T1, toast: null });
    expect(nextLive(undefined, { badge: 0, latest: null })).toEqual({ badge: 0, seen: null, toast: null });
  });
  it("a newer notification shows once", () => {
    expect(nextLive(T1, { badge: 4, latest: n("b", T2) }).toast).toEqual({ id: "b", title: "طلب تشبيك" });
    expect(nextLive(T2, { badge: 4, latest: n("b", T2) }).toast).toBeNull();
    expect(nextLive(null, { badge: 1, latest: n("c", T1) }).toast).toEqual({ id: "c", title: "طلب تشبيك" }); // nothing was unread, now one is
  });
  it("opening the newest leaves an older unread one, which is not announced as new", () => {
    const step = nextLive(T2, { badge: 1, latest: n("a", T1) });
    expect(step.toast).toBeNull();
    expect(step.seen).toBe(T2); // the page still knows the newest it heard of
  });
  it("reading everything clears the bell without a toast, and a bad number reads as zero", () => {
    expect(nextLive(T2, { badge: 0, latest: null })).toEqual({ badge: 0, seen: T2, toast: null });
    expect(nextLive(T2, { badge: Number.NaN, latest: null }).badge).toBe(0);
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
  it("matches whole words only (review: «سيرتي» inside «مسيرتي», «כנס» inside «להיכנס», \"about me\" inside \"about members\")", () => {
    const cases: [string, (typeof AI_TOPICS)[number]][] = [
      ["Tell me about members who work in fintech", "people"],
      ["كيف أطوّر مسيرتي المهنية؟", "career"],
      ["أريد أن أجرب مجالًا جديدًا", "career"],
      ["איך להיכנס לתחום ההייטק?", "other"],
      ["איך לשווק את עצמי טוב יותר?", "other"],
      ["كيف أطلب لقاء تشبيك مع عضو؟", "people"],
      ["Do you remember what I asked?", "other"],
      ["كيف ألغي عضويتي؟", "other"],
      ["How do I switch off email notifications?", "platform"],
      ["How do I raise my chances of getting an interview?", "interview"],
      ["How do I improve my profile?", "cv"],
      ["איך לחזק את קורות החיים שלי?", "cv"],
      ["من أين أبدأ؟", "other"],
      // «من» that is not "who" (second review)
      ["من الأفضل أن أطلب زيادة راتب الآن؟", "salary"],
      ["من سنة وأنا أبحث عن وظيفة، ماذا أفعل؟", "jobs"],
      ["من وين أبدأ بكتابة السيرة الذاتية؟", "cv"],
      ["من تجربتي في المقابلات، ما الذي يجب أن أحسّنه؟", "interview"],
      ["مين بشتغل في إنتل؟", "people"],
      ["من غير خبرة كيف أحصل على وظيفة؟", "jobs"],
      // «أجري» is "I conduct", not a wage; «חברות» is mostly "companies"; "my name is" is not "who"
      ["كيف أجري مقابلة عمل ناجحة؟", "interview"],
      ["كم الأجر المعتاد لمهندس برمجيات؟", "salary"],
      ["אילו חברות מגייסות עכשיו?", "other"],
      ["שמי דנה, מה אפשר לעשות כאן?", "other"],
      ["איך להיות רואה חשבון טוב יותר?", "other"],
      // «ة» typed as «ه», and «ة» before a pronoun
      ["أبحث عن وظيفه جديده", "jobs"],
      ["كيف أستعد لمقابلتي القادمة؟", "interview"],
      ["Can you review my résumé?", "cv"],
      ["Write me a short message to ask Rana for a 20-minute chat.", "people"],
      ["כתוב לי הודעה קצרה כדי לבקש מרנא שיחה של 20 דקות.", "people"],
    ];
    for (const [q, t] of cases) expect(topicOf(q), q).toBe(t);
  });
  it("a question that opens with \"who\" is about people, whatever else it names", () => {
    for (const q of ["Who here is a product manager at Wix?", "من هنا مدير منتج؟", "מי כאן מנהל מוצר?", "את מי בתחום שלי כדאי להכיר קודם?", "למי כאן הניסיון שלי יכול לעזור עכשיו?"]) expect(topicOf(q), q).toBe("people");
  });
  it("the app's own questions get the same topic in the three languages", () => {
    const N = { ar: guidance.ar.next, en: guidance.en.next, he: guidance.he.next };
    for (const list of ["askGoal", "askChallenge"] as const) {
      N.en[list].forEach((q, i) => {
        const t = topicOf(q);
        expect(topicOf(N.ar[list][i]), `${list}[${i}] ar: ${N.ar[list][i]} (en: ${t})`).toBe(t);
        expect(topicOf(N.he[list][i]), `${list}[${i}] he: ${N.he[list][i]} (en: ${t})`).toBe(t);
      });
    }
    assistant.en.chat.suggestions.forEach((q, i) => {
      const t = topicOf(q);
      expect(topicOf(assistant.ar.chat.suggestions[i]), `suggestions[${i}] ar (en: ${t})`).toBe(t);
      expect(topicOf(assistant.he.chat.suggestions[i]), `suggestions[${i}] he (en: ${t})`).toBe(t);
    });
    expect(topicOf(N.en.askGoal[1])).toBe("career");
    expect(topicOf(N.en.askGoal[0])).toBe("jobs");
    expect(topicOf(N.en.askChallenge[5])).toBe("cv");
  });
});
