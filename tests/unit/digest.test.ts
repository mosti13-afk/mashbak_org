import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/db", () => ({ withService: vi.fn(), withViewer: vi.fn() }));

import { DIGEST_EVERY_DAYS, jerusalemDate } from "@/server/notify/bulk";
import { digestEmpty, digestHtml, digestText, initialOf, type DigestData } from "@/server/notify/digest";
import { bodyBlocks, renderTemplate, TEMPLATE_KIND } from "@/server/notify/render";
import { TEMPLATE_KEYS } from "@/server/notify/templates";

// The summary email (docs/plans/M4.md decision 10, Q33, spec 7.12; PLAN D93: every two weeks, in sections). Text part:
// who waits for an answer, the people, the event, the question, then the jobs; empty sections left out.
const full: DigestData = {
  waiting: 2,
  jobs: [{ id: "j1", title: "Product Manager", company: "NVIDIA" }, { id: "j2", title: "Data Engineer", company: "Amdocs" }],
  event: { id: "e1", title: "Meetup", when: "Thursday 18:00" },
};
const rich: DigestData = {
  ...full,
  fitJobs: [{ id: "j3", title: "FP&A analyst", company: "Wix", why: "Close to your current role" }],
  people: [
    { id: "p1", name: "Huda Zoabi", sub: "Finance Business Partner · Wix", why: "Expertise in: renewable energy" },
    { id: "p2", name: "Sami <b>", sub: "", why: "" },
  ],
  post: { id: "a1", title: "Who knows someone in finance at a bank?" },
};
const html = (d: DigestData, locale: "ar" | "en" | "he" = "en") => digestHtml(locale, d, { site: "https://mashbak.org", link: (p) => `https://mashbak.org/${locale}${p}` });

describe("digestText (Q33, D93)", () => {
  it("the personal part leads: requests, people, the event, the question, then the jobs", () => {
    const t = digestText("en", rich);
    expect(t.startsWith("Requests waiting for your reply: 2\n\nSomeone to meet: Huda Zoabi, Finance Business Partner · Wix\n\nSomeone to meet: Sami <b>\n\nNext event: Meetup (Thursday 18:00)\n\nA question you may be able to answer:")).toBe(true);
    expect(t).toContain("New jobs at companies you follow:\n• Product Manager · NVIDIA\n• Data Engineer · Amdocs\n\nNew jobs that fit your profile:\n• FP&A analyst · Wix");
    expect(digestText("ar", { ...full, people: [{ id: "p", name: "هدى", sub: "", why: "" }] })).toContain("تعارف مقترح: هدى");
  });

  it("an event the member is registered for reads as a reminder", () => {
    expect(digestText("en", { waiting: 0, jobs: [], event: { title: "Meetup", when: "Thursday", state: "registered" } })).toBe("Reminder: your next event, Meetup (Thursday)");
    expect(digestText("en", { waiting: 0, jobs: [], event: { title: "Meetup", when: "Thursday", state: "waitlist" } })).toBe("Next event: Meetup (Thursday)");
  });

  it("ar and he wording, with no Hebrew slash forms (CT-03)", () => {
    const ar = digestText("ar", full);
    expect(ar.startsWith("طلبات بانتظار ردك: 2\n\nالفعالية القادمة: Meetup (Thursday 18:00)\n\nوظائف جديدة في الشركات المتابَعة:\n• Product Manager · NVIDIA")).toBe(true);
    const he = digestText("he", full);
    expect(he).toContain("בקשות שמחכות לתשובה שלך: 2");
    expect(he).toContain("האירוע הבא: Meetup (Thursday 18:00)");
    expect(he).not.toMatch(/[֐-׿]\/[֐-׿]/);
  });

  it("omits empty sections; the event alone is not worth an email", () => {
    const only: DigestData = { waiting: 0, jobs: [], event: { title: "Meetup", when: "Thursday" } };
    expect(digestText("en", only)).toBe("Next event: Meetup (Thursday)");
    expect(digestEmpty(only)).toBe(true);
    expect(digestEmpty({ ...only, people: [{ id: "p", name: "A", sub: "", why: "" }] })).toBe(false);
    expect(digestText("en", { waiting: 0, jobs: [], event: null })).toBe("");
  });

  it("goes out every two weeks; the week key is the Asia/Jerusalem calendar date", () => {
    expect(DIGEST_EVERY_DAYS).toBe(14);
    expect(jerusalemDate(new Date("2026-11-21T22:30:00Z"))).toBe("2026-11-22"); // 00:30 Sunday in Jerusalem
    expect(jerusalemDate(new Date("2026-11-22T07:00:00Z"))).toBe("2026-11-22");
  });
});

describe("digestHtml (D93): sections with their own icon, cards and link", () => {
  it("people as cards with the reason and a link to each profile; member text is escaped", () => {
    const h = html(rich);
    expect(h).toContain("/brand/email/people.png");
    expect(h).toContain("People to meet");
    expect(h).toContain("Expertise in: renewable energy");
    expect(h).toContain('href="https://mashbak.org/en/app/members/p1"');
    expect(h).toContain("Sami &lt;b&gt;");
    expect(h).not.toContain("<b>");
    expect(initialOf(" هدى زعبي")).toBe("ه");
  });

  it("the event: an invitation with its picture and description, or a reminder without them", () => {
    const e = { id: "e1", title: "Meetup", when: "Thursday 18:00", where: "Haifa", about: "An evening for finance people.", image: "https://mashbak.org/api/media/event-og/e1.jpg" };
    const invite = html({ ...full, event: { ...e, state: "none" } });
    expect(invite).toContain("Upcoming event");
    expect(invite).toContain('src="https://mashbak.org/api/media/event-og/e1.jpg"');
    expect(invite).toContain("An evening for finance people.");
    expect(invite).toContain("Details and registration");
    const mine = html({ ...full, event: { ...e, state: "registered" } });
    expect(mine).toContain("Reminder: your next event");
    expect(mine).toContain("Your seat is saved.");
    expect(mine).toContain("View ticket");
    expect(mine).not.toContain("event-og");
    expect(mine).not.toContain("An evening for finance people.");
    expect(html({ ...full, event: { ...e, state: "waitlist" } })).toContain("You are on the waitlist.");
  });

  it("jobs link to their pages with the reason; a followed company's job says so; the question has its own link", () => {
    const h = html(rich);
    expect(h).toContain('href="https://mashbak.org/en/app/jobs/j3"');
    expect(h).toContain("Wix · Close to your current role");
    expect(h).toContain("NVIDIA · At a company you follow");
    expect(h).toContain('href="https://mashbak.org/en/app/asks/a1"');
    expect(h).toContain("Answer the requests");
    expect(html({ waiting: 0, jobs: [], event: null })).toBe("");
  });

  it("Arabic reads right to left", () => {
    const h = html(rich, "ar");
    expect(h).toContain("text-align:right");
    expect(h).toContain("تعارف مقترح لك");
    expect(h).toContain("وظائف مفتوحة تناسبك");
  });
});

describe("the summary email as a whole (D93)", () => {
  const r = renderTemplate("weekly_digest", "ar", { name: "رنا" }, { site: "https://mashbak.org", digest: rich, track: "11111111-1111-4111-8111-111111111111" });
  it("the HTML part has the sections, the text part the lines, and the button no longer says Open Mashbak", () => {
    expect(r.subject).toBe("رنا، جديدك في مشبك");
    expect(r.body).toContain("طلبات بانتظار ردك: 2");
    expect(r.html).toContain("/brand/email/summary.png");
    expect(r.html).toContain("تعارف مقترح لك");
    expect(r.html).not.toContain("\u0001");
    expect(r.cta?.label).toBe("المزيد من الفرص في مشبك");
    expect(r.text).not.toContain("فتح مشبك");
  });
  it("an admin's edited template still shows the sections: CRLF line ends, {digest} inside a sentence, or no {digest} at all (review 22 Nov)", () => {
    const edited = (body: string) => renderTemplate("weekly_digest", "en", { name: "Rana" }, {
      site: "https://mashbak.org", digest: rich,
      override: { key: "weekly_digest", subject: {}, body: { en: body }, email_enabled: true, whatsapp_enabled: false } as never,
    });
    for (const body of ["Hi {name},\r\n\r\n{digest}", "Hi {name},\n{digest}", "Hi {name}, here is your summary: {digest} See you soon.", "Hi {name},\r\n\r\nNothing else here."]) {
      const r = edited(body);
      expect(r.html, body).toContain("People to meet");
      expect(r.html, body).toContain("/brand/email/jobs.png");
      expect(r.html, body).not.toContain("\u0001");
      expect(r.html, body).not.toContain("\r");
      expect(r.html.match(/People to meet/g), body).toHaveLength(1);
    }
    expect(edited("Hi {name}, here is your summary: {digest} See you soon.").html).toContain("See you soon.");
  });
  it("member text with replacement patterns stays as written", () => {
    expect(digestText("en", { waiting: 0, jobs: [], event: null, post: { title: "Costs $& and $1?" } })).toContain("«Costs $& and $1?»");
  });
  it("links inside the sections go through the click counter of this email", () => {
    expect(r.html).toContain(`https://mashbak.org/api/e/c/11111111-1111-4111-8111-111111111111?p=${encodeURIComponent("/ar/app/members/p1")}`);
  });
});

describe("every email (D93): icon and label, details card, quote block", () => {
  it("each template has a kind with a label in the three languages and an icon file", async () => {
    const { existsSync } = await import("node:fs");
    const vars = (await import("@/i18n/messages/notify-vars.json")).default;
    for (const k of TEMPLATE_KEYS) {
      const kind = TEMPLATE_KIND[k];
      expect(existsSync(`public/brand/email/${kind}.png`), kind).toBe(true);
      for (const l of ["ar", "en", "he"] as const) expect(vars[l].kind[kind], `${l} ${kind}`).toBeTruthy();
    }
  });

  it("label lines become a details card, a member's words a quote block, the rest paragraphs", () => {
    const r = renderTemplate("event_reminder", "en", { name: "Rana", event: "Meetup", soon: "tomorrow", when: "Thursday · 18:00", where: "Haifa" }, { site: "https://mashbak.org" });
    expect(r.html).toContain("/brand/email/event.png");
    expect(r.html).toMatch(/color:#4A5A66[^>]*>When<\/td>/);
    expect(r.html).toContain(">Thursday · 18:00</td>");
    expect(r.text).toContain("When: Thursday · 18:00\nWhere: Haifa"); // the text part is unchanged
    const q = renderTemplate("connection_request", "ar", { name: "رنا", from: "سامي", message: "أرغب في السؤال عن العمل في المالية" }, { site: "https://mashbak.org" });
    expect(q.html).toContain("border-right:4px solid #78BF98");
    expect(q.html).toContain(">أرغب في السؤال عن العمل في المالية</td>");
    expect(q.html).not.toContain("«أرغب");
  });

  it("a sentence with a colon, a bare link and an HTML-looking message stay paragraphs", () => {
    const blocks = (b: string) => bodyBlocks(b, { align: "left" });
    expect(blocks("Next steps: sign in with this email address, complete your profile and start connecting with members and joining events.")).toContain("<p ");
    expect(blocks("https://mashbak.org/en/events")).toContain("<p ");
    expect(blocks("<script>alert(1)</script>")).toContain("&lt;script&gt;");
    // one "label: value" line alone stays a sentence: the Hebrew reminder "תזכורת: ..." or an admin's "Reminder: ..."
    expect(blocks("Job: Product Manager")).toContain("<p ");
    expect(blocks("תזכורת: מפגש קהילה מתחיל מחר.")).not.toContain("<table");
    expect(blocks("When: Thursday\nWhere: Haifa")).toContain("<table");
    expect(blocks("constructor")).toContain("<p ");
  });

  it("a member's quoted words stay whole: a colon inside them makes no card, straight quotes are left alone (review 22 Nov)", () => {
    const blocks = (b: string) => bodyBlocks(b, { align: "left" });
    const q = blocks("«Hi: can we talk?»");
    expect(q).toContain(">Hi: can we talk?</td>");
    expect(q).not.toContain("color:#4A5A66"); // not a details card
    expect(blocks("“Line one: yes\nLine two: no”")).toContain("Line one: yes<br>Line two: no");
    const plain = blocks('"Hello" she said, and "bye"');
    expect(plain).toContain("<p ");
    expect(plain).toContain("&quot;Hello&quot; she said, and &quot;bye&quot;");
  });

  it("the two notices to the team carry the team's label, not 'Your application'", () => {
    expect(TEMPLATE_KIND.admin_new_application).toBe("team");
    expect(renderTemplate("admin_new_application", "en", { applicant: "Rana" }, { site: "https://mashbak.org" }).html).toContain("For the Mashbak team");
  });
});
