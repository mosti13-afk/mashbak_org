import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import assistant from "@/i18n/messages/assistant.json";
import onboarding from "@/i18n/messages/onboarding.json";
import templates from "@/server/notify/templates.json";

// Arabic wording rules (PLAN D68, docs/DOMAIN-RULES.md "Arabic wording"): the words the review removed stay out of
// the texts members read. The old home, About and sign-in blocks no page shows are not checked here.
const dir = join(process.cwd(), "src/i18n/messages");
const LEGACY = new Set(["app-dictionary.json:home", "app-dictionary.json:about", "app-dictionary.json:apply", "landing-page.json:uses", "landing-page.json:mbk", "public-site.json:join"]);
function arabic(): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  const walk = (o: unknown, where: string) => {
    if (typeof o === "string") out.push({ where, text: o });
    else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, `${where}.${k}`);
  };
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json"))) {
    const ar = (JSON.parse(readFileSync(join(dir, f), "utf8")) as { ar?: Record<string, unknown> }).ar ?? {};
    for (const [k, v] of Object.entries(ar)) if (!LEGACY.has(`${f}:${k}`)) walk(v, `${f}:${k}`);
  }
  for (const [k, t] of Object.entries(templates as Record<string, { subject?: { ar?: string }; body?: { ar?: string }; cta?: { label?: { ar?: string } } }>)) {
    for (const [part, text] of [["subject", t.subject?.ar], ["body", t.body?.ar], ["cta", t.cta?.label?.ar]] as const) if (text) out.push({ where: `templates:${k}.${part}`, text });
  }
  return out;
}
const hits = (re: RegExp) => arabic().filter((x) => re.test(x.text)).map((x) => `${x.where}: ${x.text.slice(0, 60)}`);

describe("Arabic wording", () => {
  it("no slash forms", () => {
    expect(hits(/[؀-ۿ]\/(?:ة|ت|ي|ين)(?![؀-ۿ])/)).toEqual([]);
  });
  it("no word-for-word translations the review removed", () => {
    expect(hits(/بواسطة|الخاص بك|بعضهم البعض|أستهدف|المستهدفة|ذات معنى|سنعود إليك|على مستوى العين/)).toEqual([]);
  });
  it("one word for one thing", () => {
    expect(hits(/طلب تواصل|طلب التواصل|تحرر مكان|ممتلئة|لينكدإن|متصلون|متواصلان|متواصلون|سنبلغك|سنعلمك|سنخبرك|فريقنا جاهز|إلى المنصة|فتح المنصة/)).toEqual([]);
  });
  it("the talk between two members is تشبيك, never a meeting (لقاء تشبيك)", () => {
    // Mustafa 18 Nov 2026: networking is «تشبيك», not a meeting. The onboarding answer «لقاء تشبيك عن مجالي» is a
    // saved answer value (migration 0036 recognises it), so it changes only together with a data migration. Event
    // titles (programSeo: an event is a meeting) and the privacy policy (changes with Mustafa's review) are not checked.
    const keep = new Set(["onboarding.json:help.options.1", "site-pages.json:policy.sections.2.p"]);
    expect(arabic().filter((x) => /لقاء(?:ات)? (?:ال)?تشبيك/.test(x.text) && !keep.has(x.where) && !x.where.startsWith("site-pages.json:programSeo.")).map((x) => `${x.where}: ${x.text.slice(0, 60)}`)).toEqual([]);
  });
  it("the member's answer to a request is a noun, and the event button is not a command", () => {
    expect(hits(/^موافق$|^احجز |^قدّم |^تعرّف على/)).toEqual([]);
  });
  it("the ready drafts take the years with their noun in Arabic, and the plain number elsewhere", () => {
    expect(assistant.ar.pitch.fallback).toContain("{yearsText}");
    expect(assistant.ar.profile.fallback.years).toContain("{yearsText}");
    expect(assistant.ar.pitch.fallback).not.toContain("سنوات");
    expect(assistant.en.pitch.fallback).toContain("{years}");
    expect(assistant.he.profile.fallback.years).toContain("{years}");
  });
  it("the onboarding answers use the glossary words", () => {
    expect(onboarding.ar.help.options[1]).toBe("لقاء تشبيك عن مجالي"); // تشبيك since 17 Nov 2026 (D91)
    expect(onboarding.ar.challenges.options[1]).toBe("لا أعرف أحدًا في الشركات التي تهمّني");
  });
});
