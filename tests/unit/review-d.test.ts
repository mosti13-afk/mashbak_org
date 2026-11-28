import { describe, expect, it } from "vitest";
import onboarding from "@/i18n/messages/onboarding.json";
import places from "@/i18n/messages/place-names.json";
import { answerIn, listLabel, listOptions, placeLabels } from "@/lib/member-labels";
import { nameFor } from "@/lib/names";
import { langOf } from "@/lib/text-lang";
import type { DropdownOption } from "@/lib/types";
import { isObjectName, mediaUrl, mediaVariant, originalOf, variantObject } from "@/server/storage/names";

// Review 16 Nov 2026, package D: the rules behind CON-07, A11Y-18, UX-03 and PERF-02/PERF-10.

const ID = "11111111-2222-4333-8444-555555555555";
const FILE = "66666666-7777-4888-9999-aaaaaaaaaaaa";

describe("nameFor (CON-07): one rule for a member's name in every language", () => {
  const p = { full_name_ar: "جورج سابا", full_name_en: "George Saba" };
  it("leads with the Arabic name on Arabic pages and the Latin one on English and Hebrew pages", () => {
    expect(nameFor(p, "ar")).toBe("جورج سابا");
    expect(nameFor(p, "en")).toBe("George Saba");
    expect(nameFor(p, "he")).toBe("George Saba");
  });
  it("falls back to the other name, accepts name_* columns, and never returns null", () => {
    expect(nameFor({ full_name_ar: "", full_name_en: "Only Latin" }, "ar")).toBe("Only Latin");
    expect(nameFor({ full_name_ar: "عربي فقط", full_name_en: null }, "he")).toBe("عربي فقط");
    expect(nameFor({ name_ar: "هدى", name_en: "Huda" }, "he")).toBe("Huda");
    expect(nameFor({ name_ar: null, name_en: null }, "en")).toBe("");
    expect(nameFor(null, "ar")).toBe("");
  });
});

describe("langOf (A11Y-18): English text inside an Arabic or Hebrew page", () => {
  it("marks text with Latin letters only as English", () => {
    expect(langOf("Senior Hardware Program Manager")).toBe("en");
    expect(langOf("R&D, 2024")).toBe("en");
  });
  it("leaves Arabic, Hebrew, mixed and empty text to the page", () => {
    expect(langOf("مدير منتج")).toBeUndefined();
    expect(langOf("מנהל מוצר")).toBeUndefined();
    expect(langOf("مدير Product")).toBeUndefined();
    expect(langOf("2024")).toBeUndefined();
    expect(langOf(null)).toBeUndefined();
  });
});

describe("stored list values in the page's language (UX-03)", () => {
  const opt = (type: string, key: string, label: Partial<Record<"ar" | "en" | "he", string>> = {}, sort = 0): DropdownOption =>
    ({ id: sort, type, key, label: label as DropdownOption["label"], sort_order: sort, is_active: true, status: "approved" });
  const lists = [opt("CITY", "حيفا", {}, 1), opt("CITY", "الشبلي - أم الغنم", {}, 2), opt("WORK_SECTOR", "محاسبة", { he: "ראיית חשבון" }, 1)];

  it("an admin's label wins, then the names file, then the stored word", () => {
    expect(listLabel(lists, "WORK_SECTOR", "محاسبة", "he")).toBe("ראיית חשבון");
    expect(listLabel(lists, "WORK_SECTOR", "محاسبة", "en")).toBe("Accounting");
    expect(listLabel(lists, "CITY", "حيفا", "he")).toBe("חיפה");
    expect(listLabel(lists, "CITY", "قرية غير معروفة", "en")).toBe("قرية غير معروفة");
    expect(listLabel(lists, "CITY", null, "en")).toBe("");
  });
  it("a stored key with a spaced hyphen finds its name", () => {
    expect(listLabel(lists, "CITY", "الشبلي - أم الغنم", "en")).toBe("Shibli-Umm al-Ghanam");
  });
  it("Arabic pages keep the stored Arabic word", () => {
    expect(placeLabels(lists, { sector: "محاسبة", city: "حيفا" }, "ar")).toEqual({ field: "محاسبة", city: "حيفا" });
  });
  it("options keep the stored key as the value and the label in the page's language", () => {
    expect(listOptions(lists, "CITY", "en")).toEqual([{ value: "حيفا", label: "Haifa" }, { value: "الشبلي - أم الغنم", label: "Shibli-Umm al-Ghanam" }]);
  });
  it("an onboarding answer saved in one language reads in another; own words stay", () => {
    expect(answerIn("help", onboarding.en.help.options[2], "ar")).toBe(onboarding.ar.help.options[2]);
    expect(answerIn("goals", onboarding.ar.goals.options[1], "he")).toBe(onboarding.he.goals.options[1]);
    expect(answerIn("help", "FP&A", "he")).toBe("FP&A");
  });
  it("every name in the file has its English and Hebrew, and no spaced hyphen", () => {
    for (const group of ["fields", "cities"] as const) {
      const keys = Object.keys(places.ar[group]);
      expect(Object.keys(places.en[group])).toEqual(keys);
      expect(Object.keys(places.he[group])).toEqual(keys);
      for (const k of keys) {
        expect((places.en[group] as Record<string, string>)[k], k).toMatch(/\S/);
        expect((places.he[group] as Record<string, string>)[k], k).toMatch(/[֐-׿]/);
        expect(k, k).not.toMatch(/ - /);
      }
    }
  });
});

describe("small copies of photos (PERF-02, PERF-10)", () => {
  const cover = `events/${ID}/${FILE}.webp`;
  const avatar = `avatars/${ID}/${FILE}.webp`;
  it("names the copies next to the photo, only in the sizes kept", () => {
    expect(variantObject(cover, 160)).toBe(`events/${ID}/${FILE}-160.webp`);
    expect(variantObject(cover, 800)).toBe(`events/${ID}/${FILE}-800.webp`);
    expect(variantObject(avatar, 128)).toBe(`avatars/${ID}/${FILE}-128.webp`);
    expect(variantObject(cover, 128)).toBeNull();
    expect(variantObject(avatar, 160)).toBeNull();
    expect(variantObject(`cvs/${ID}/${FILE}.pdf`, 160)).toBeNull();
  });
  it("the media routes accept the copies (and nothing else new), and a copy maps back to its photo", () => {
    expect(isObjectName(`events/${ID}/${FILE}-160.webp`)).toBe(true);
    expect(isObjectName(`avatars/${ID}/${FILE}-128.webp`)).toBe(true);
    expect(isObjectName(`events/${ID}/${FILE}-128.webp`)).toBe(false);
    expect(isObjectName(`cvs/${ID}/${FILE}-160.pdf`)).toBe(false);
    expect(isObjectName(`events/${ID}/${FILE}-160.webp/../x`)).toBe(false);
    expect(originalOf(`events/${ID}/${FILE}-800.webp`)).toBe(cover);
    expect(originalOf(cover)).toBeNull();
  });
  it("mediaVariant gives the copy's URL for an uploaded photo and the URL itself for anything else", () => {
    expect(mediaVariant(mediaUrl(cover), 160)).toBe(`/api/media/event/${ID}/${FILE}-160.webp`);
    expect(mediaVariant("/media/home/community.jpg", 160)).toBe("/media/home/community.jpg");
    expect(mediaVariant("https://example.org/x.jpg", 800)).toBe("https://example.org/x.jpg");
    expect(mediaVariant(null, 160)).toBeNull();
  });
});
