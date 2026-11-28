import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/db", () => ({ withService: vi.fn() }));
vi.mock("@/lib/data", () => ({ repo: {} }));

import { inventedNumbers } from "@/server/ai/profile";

// CL-14, decision 16: the profile writer never shows a number the member did not give.
describe("inventedNumbers (CL-14)", () => {
  it("flags 15 years when the input says 5", () => {
    expect(inventedNumbers("Engineer with 15 years of experience", "Years of experience: 5")).toEqual(["15"]);
    expect(inventedNumbers("Engineer with 5 years of experience", "Years of experience: 5")).toEqual([]);
  });

  it("reads Arabic and Hebrew text with Western digits", () => {
    expect(inventedNumbers("مهندس بخبرة 7 سنوات وقاد فريقًا من 12 شخصًا", "سنوات الخبرة: 7")).toEqual(["12"]);
    expect(inventedNumbers("מהנדסת עם 7 שנות ניסיון", "Years of experience: 7")).toEqual([]);
  });

  it("treats Arabic-Indic digits as the same numbers", () => {
    expect(inventedNumbers("بخبرة ١٠ سنوات", "Years of experience: 10")).toEqual([]);
    expect(inventedNumbers("بخبرة ١١ سنة", "Years of experience: 10")).toEqual(["11"]);
  });

  it("allows numbers that appear in the member's notes", () => {
    const input = "Notes from the member: led a team of 8, shipped 3 products, 2019 to 2024";
    expect(inventedNumbers("Led a team of 8 and shipped 3 products between 2019 and 2024.", input)).toEqual([]);
    expect(inventedNumbers("Grew revenue by 40% since 2019.", input)).toEqual(["40"]);
  });

  it("reports each invented number once", () => {
    expect(inventedNumbers("20 and 20 and 30", "")).toEqual(["20", "30"]);
  });
});
