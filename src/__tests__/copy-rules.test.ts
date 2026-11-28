import { describe, expect, it } from "vitest";
import { memberDict } from "@/i18n/member";
import live from "@/lib/live-content.json";

const allStrings = (v: unknown): string[] =>
  typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(allStrings) : [];

describe("member copy follows the Mashbak wording rules", () => {
  it("calls connecting with a member «تشبيك», never «دردشة»", () => {
    const hits = allStrings(memberDict.ar).filter((s) => s.includes("دردش"));
    expect(hits).toEqual([]);
  });

  it("does not position any page against the WhatsApp group", () => {
    const hits = (["ar", "en", "he"] as const).flatMap((l) =>
      allStrings(memberDict[l]).filter((s) => /مجموعة الواتساب|WhatsApp group|קבוצת הוואטסאפ/.test(s)),
    );
    expect(hits).toEqual([]);
  });
});

describe("default content installed on a fresh database", () => {
  it("has no test entries in the dropdown lists applicants see", () => {
    const keys = (live.dropdowns as { key: string }[]).map((d) => d.key);
    expect(keys.filter((k) => /^zz_|test/i.test(k))).toEqual([]);
  });
});

describe("English and Hebrew follow the same networking wording as Arabic", () => {
  it("never frames a networking request as a timed chat", () => {
    const hits = (["en", "he"] as const).flatMap((l) =>
      allStrings(memberDict[l]).filter((s) => /20-min|20 דקות|short chats|שיחות קצרות/i.test(s)),
    );
    expect(hits).toEqual([]);
  });

  it("names the request a networking request in every language", () => {
    expect(memberDict.en.members.requestChat).toMatch(/networking/i);
    expect(memberDict.he.members.requestChat).toMatch(/נטוורקינג/);
  });
});
