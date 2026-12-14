import { describe, expect, it } from "vitest";
import { isBlockedCompany } from "@/lib/blocked-companies";
import seed from "@/server/seed/data/companies-seed.json";

// D65 (Mostafa's list of 14 Nov 2026: Co-Impact partner companies, and the companies Mashbak members work at).
// The seed is data people will see on the Companies page and on every job, so its shape is checked here.
const companies = seed.defaultCompanies;

describe("companies seed", () => {
  it("has 388 companies, 67 of them Co-Impact partners, each with a unique slug", () => {
    expect(companies).toHaveLength(388); // 388 with Milotal (14 Dec 2026); 387 with 122 large employers whose careers page was opened (15 Nov 2026, D80); 265 after D73; 392 before the companies nobody could place were removed (PLAN D73)
    expect(companies.filter((c) => c.is_partner)).toHaveLength(67); // 67 with Milotal (14 Dec 2026)
    expect(new Set(companies.map((c) => c.slug)).size).toBe(companies.length);
    for (const c of companies) expect(c.slug, c.name).toMatch(/^[a-z0-9-]{2,60}$/);
  });

  it("no spelling belongs to two companies (case aside), and every spelling is at most 120 characters", () => {
    const owner = new Map<string, string>();
    const twice: string[] = [];
    for (const c of companies) {
      expect(c.aliases.length, c.slug).toBeGreaterThan(0);
      for (const raw of c.aliases) {
        const a = raw.toLowerCase();
        expect(a.length, a).toBeLessThanOrEqual(120);
        if (owner.has(a) && owner.get(a) !== c.slug) twice.push(`${a}: ${owner.get(a)} and ${c.slug}`);
        owner.set(a, c.slug);
      }
    }
    expect(twice).toEqual([]);
  });

  it("lists no arms maker (lib/blocked-companies) and only https websites", () => {
    for (const c of companies) {
      expect(isBlockedCompany({ names: [c.name, c.name_ar, c.name_he, ...c.aliases], urls: [c.website, c.careers_url] }), c.name).toBe(false);
      if (c.website) expect(c.website, c.slug).toMatch(/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[\w\-./]*)?$/);
    }
  });

  it("carries the partners of the list under the names the directory already used", () => {
    const partner = (slug: string) => companies.find((c) => c.slug === slug)?.is_partner;
    for (const slug of ["amdocs", "discount-bank", "coca-cola-israel", "hp", "strauss", "migdal", "israel-electric", "el-al", "the-phoenix", "direct-finance"]) {
      expect(partner(slug), slug).toBe(true);
    }
    for (const slug of ["nvidia", "wix", "intel", "amazon"]) expect(partner(slug), slug).toBe(false);
    // The list's own spellings find the company a member types
    expect(companies.find((c) => c.slug === "hp")?.aliases).toEqual(expect.arrayContaining(["hp indigo", "hp scitex"]));
    expect(companies.find((c) => c.slug === "discount-bank")?.aliases).toContain("bank discount");
  });
});

describe("companies nobody could place (PLAN D73)", () => {
  it("a company without a website is a partner, a public body or a firm Mostafa kept: 44 of them, and Qudra", () => {
    const bare = companies.filter((c) => !c.website);
    expect(bare).toHaveLength(44);
    expect(bare.filter((c) => c.is_partner)).toHaveLength(7);
    expect(bare.map((c) => c.name)).toContain("Qudra قُدرة");
    for (const gone of ["Loop", "switch", "Fever", "ActionAI", "TecHub", "כאן ערב"]) expect(companies.map((c) => c.name)).not.toContain(gone);
  });

  it("\"כאן ערב\" is another name of KAN", () => {
    expect(companies.find((c) => c.slug === "kan")!.aliases).toContain("כאן ערב");
  });
});
