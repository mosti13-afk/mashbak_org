import { describe, expect, it } from "vitest";
import { joinTitle, sectionTitle } from "@/lib/settings";

// About page headings are stored in parts (the old site coloured them separately); these make one heading of them.
describe("joinTitle", () => {
  it("puts one space between parts that carry none", () => {
    expect(joinTitle("ما يجعل", "مشبك", "مختلفاً")).toBe("ما يجعل مشبك مختلفاً");
    expect(joinTitle("About", "Mashbak")).toBe("About Mashbak");
  });
  it("does not double the space of a part that carries its own", () => {
    expect(joinTitle("Our", " Values")).toBe("Our Values");
    expect(joinTitle("קהילה", " שנבנית", " על איכות ואמון")).toBe("קהילה שנבנית על איכות ואמון");
  });
  it("leaves no space before closing punctuation", () => {
    expect(joinTitle("What makes Mashbak", "stand out", "?")).toBe("What makes Mashbak stand out?");
    expect(joinTitle("ما الذي", "يميز", "مشبك؟")).toBe("ما الذي يميز مشبك؟");
  });
  it("leaves the text inside a part as written", () => {
    expect(joinTitle("Mashbak .NET", "meetup")).toBe("Mashbak .NET meetup");
  });
  it("skips empty and missing parts", () => {
    expect(joinTitle("قيمنا", "", undefined)).toBe("قيمنا");
    expect(joinTitle()).toBe("");
  });
  it("skips a part that is not text instead of failing the page", () => {
    // settings are stored as JSON: a row written outside the admin form can hold a number or null where a part belongs
    expect(joinTitle("About", 42, null, ["x"], "Mashbak")).toBe("About Mashbak");
  });
});

describe("sectionTitle", () => {
  const values = {
    primaryColorTitle: { ar: "قيمنا", en: "Our", he: "הערכים" },
    secondaryColorTitle: { ar: "", en: " Values", he: " שלנו" },
  };
  it("reads every part in the page language, so an empty part borrows nothing", () => {
    expect(sectionTitle(values, "ar")).toBe("قيمنا"); // tr() fell back to English here: "قيمنا Values"
    expect(sectionTitle(values, "en")).toBe("Our Values");
    expect(sectionTitle(values, "he")).toBe("הערכים שלנו");
  });
  it("prefers the numbered first part and joins all three", () => {
    const why = { primaryColorTitle1: { ar: "ما الذي", en: "What makes Mashbak", he: "מה מייחד את משבק" }, secondaryColorTitle: { ar: "يميز", en: "stand out", he: "באמת" }, primaryColorTitle2: { ar: "مشبك؟", en: "?", he: "?" } };
    expect(sectionTitle(why, "en")).toBe("What makes Mashbak stand out?");
    expect(sectionTitle(why, "he")).toBe("מה מייחד את משבק באמת?");
  });
  it("reads a part saved as a bare string in every language", () => {
    const mixed = { primaryColorTitle: "Mashbak" as never, secondaryColorTitle: { ar: "للجميع", en: "for all", he: "" } };
    expect(sectionTitle(mixed, "ar")).toBe("Mashbak للجميع");
    expect(sectionTitle(mixed, "en")).toBe("Mashbak for all");
  });
  it("ignores a language value that is not text", () => {
    const odd = { primaryColorTitle: { ar: "عن", en: 7 as never, he: "" }, secondaryColorTitle: { ar: "مشبك", en: "Mashbak", he: "" } };
    expect(sectionTitle(odd, "en")).toBe("Mashbak");
    expect(sectionTitle(odd, "ar")).toBe("عن مشبك");
  });
  it("falls back as a whole heading when the language has no text at all", () => {
    const onlyArabic = { primaryColorTitle: { ar: "عن", en: "", he: "" }, secondaryColorTitle: { ar: "مشبك", en: "", he: "" } };
    expect(sectionTitle(onlyArabic, "he")).toBe("عن مشبك");
    expect(sectionTitle(undefined, "ar")).toBe("");
    expect(sectionTitle({}, "ar")).toBe("");
  });
});
