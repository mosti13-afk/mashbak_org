import { describe, expect, it } from "vitest";
import { inIsrael, looksManagerial } from "@/server/careers";

// CL-7, D2: the Israel filter with the Illinois fix and the management heuristic (docs/plans/M4.md decision 3).

describe("inIsrael", () => {
  it.each([
    "Tel Aviv-Yafo, Israel", "חיפה", "Yokneam", "", null, undefined, "IL", "Israel, Tel Aviv", "Haifa, Israel", "Herzliya",
    "Petah Tikva, Israel", "Be'er Sheva", "Nazareth", "ירושלים", "إسرائيل", "Tel Aviv; New York, NY, United States", "Remote, ISR",
  ])("%j passes", (loc) => expect(inIsrael(loc)).toBe(true));

  it.each([
    "London, UK", "Chicago, IL, United States", "Springfield, IL, US", "Chicago, IL, USA", "Berlin", "Madrid, Spain",
    "Somerset, NJ, United States", "Lodz, Poland", "Homer, Alaska", "il", "Brazil",
  ])("%j fails", (loc) => expect(inIsrael(loc)).toBe(false));
});

describe("looksManagerial", () => {
  it.each(["Engineering Manager", "Group Product Manager", "Director of Sales", "Team Lead", "ראש צוות", "مدير قسم", "VP R&D", "Head of Marketing"])(
    "%j is a management role", (t) => expect(looksManagerial(t)).toBe(true));
  it.each(["Product Manager", "Account Manager", "Customer Success Manager", "Software Engineer", "Data Analyst"])(
    "%j is not", (t) => expect(looksManagerial(t)).toBe(false));
});
