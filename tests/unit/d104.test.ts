import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProfileCompletion } from "@/components/app/ProfileCompletion";
import guidance from "@/i18n/messages/guidance.json";
import opportunities from "@/i18n/messages/member-opportunities.json";
import { JOB_SEARCH, jobSearchLabel } from "@/lib/job-search";
import { SECTION_SCHEMAS } from "@/lib/schemas/profile";

// D104 (Mostafa, 29 Nov 2026): the middle answer to "open to job offers?" is back, the completion card lets the member
// pick which missing item to fill in, and the profile page links to the photo.

describe("open to job offers: three answers", () => {
  it("has yes, only for something exceptional, and no, in that order, in every language", () => {
    expect(JOB_SEARCH).toEqual(["yes", "maybe", "no"]);
    for (const l of ["ar", "en", "he"] as const) expect(guidance[l].next.jobSearch.options).toHaveLength(3);
    expect(guidance.ar.next.jobSearch.options[1]).toBe("نعم، إذا كانت الفرصة استثنائية");
  });
  it("labels each saved answer, and nothing when unanswered", () => {
    const o = guidance.en.next.jobSearch.options;
    expect(jobSearchLabel(o, "maybe")).toBe("Yes, if the opportunity is exceptional");
    expect(jobSearchLabel(o, "no")).toBe("No");
    expect(jobSearchLabel(o, null)).toBe("");
  });
  it("the profile accepts the middle answer and still refuses anything else", () => {
    expect(SECTION_SCHEMAS.looking.parse({ job_search: "maybe" }).job_search).toBe("maybe");
    expect(SECTION_SCHEMAS.looking.parse({ job_search: "sometimes" }).job_search).toBeUndefined();
  });
  it("the database still accepts the middle answer (the check of migration 0011 was never narrowed)", () => {
    expect(readFileSync("db/migrations/0011_ux_review_batch1.sql", "utf8")).toContain("job_search in ('yes', 'maybe', 'no')");
  });
});

describe("profile completion: the member picks what to fill in", () => {
  const copy = guidance.ar.next.completion;
  const card = (slim?: boolean) => renderToStaticMarkup(createElement(ProfileCompletion, {
    percent: 60, missing: ["photo", "bio", "cv", "help"], copy, sep: "، ", slim,
    itemHref: (k) => `/ar/app/profile/edit/${k === "photo" ? "basics" : k}`, href: "/ar/app/profile",
  }));
  it("shows every missing item as its own link on the profile page", () => {
    const out = card();
    for (const k of ["photo", "bio", "cv", "help"]) expect(out).toContain(`data-testid="completion-item-${k}"`);
    expect(out).toContain('href="/ar/app/profile/edit/basics"');
    expect(out).toContain(copy.pick);
    // the card itself is not one big link any more
    expect(out.startsWith("<section")).toBe(true);
  });
  it("on the home page shows the first three and a link to the rest", () => {
    const out = card(true);
    expect(out).toContain('data-testid="completion-item-cv"');
    expect(out).not.toContain('data-testid="completion-item-help"');
    expect(out).toContain('data-testid="completion-more"');
  });
  it("animates the bar and the items with transform only (no fade that pales the text)", () => {
    const out = card();
    expect(out).toContain("completion-fill");
    expect(out).toContain("completion-chip");
    const css = readFileSync("src/app/globals.css", "utf8");
    const keyframes = css.slice(css.indexOf("@keyframes completion-fill"), css.indexOf(".completion-chip {"));
    expect(keyframes).not.toContain("opacity");
  });
  it("has the new words in all three languages", () => {
    for (const l of ["ar", "en", "he"] as const) {
      expect(guidance[l].next.completion.pick).toBeTruthy();
      expect(guidance[l].next.completion.more).toBeTruthy();
      expect(opportunities[l].profile.photoAdd).toBeTruthy();
    }
  });
});
