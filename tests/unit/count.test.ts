import { describe, expect, it } from "vitest";
import { count } from "@/i18n/count";

describe("count", () => {
  it("Arabic: every form after a number", () => {
    expect(count("ar", "member", 0)).toBe("لا أعضاء بعد");
    expect(count("ar", "member", 1)).toBe("عضو واحد");
    expect(count("ar", "member", 2)).toBe("عضوان");
    expect(count("ar", "member", 4)).toBe("4 أعضاء");
    expect(count("ar", "member", 13)).toBe("13 عضوًا");
    expect(count("ar", "member", 100)).toBe("100 عضو");
    expect(count("ar", "year", 13)).toBe("13 سنة");
    expect(count("ar", "reply", 1)).toBe("رد واحد");
    expect(count("ar", "seat", 100)).toBe("100 مقعد متبقٍ");
    expect(count("ar", "seat", 3)).toBe("3 مقاعد متبقية");
    expect(count("ar", "helped", 1)).toBe("مساعدة عضو واحد");
  });
  it("English and Hebrew: singular and plural", () => {
    expect(count("en", "job", 1)).toBe("1 job");
    expect(count("en", "job", 3)).toBe("3 jobs");
    expect(count("en", "member", 0)).toBe("No members yet");
    expect(count("he", "reply", 1)).toBe("תגובה אחת");
    expect(count("he", "year", 2)).toBe("שנתיים");
    expect(count("he", "seat", 12)).toBe("12 מקומות פנויים");
  });
});
