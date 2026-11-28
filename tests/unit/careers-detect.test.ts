import { describe, expect, it } from "vitest";
import { detect } from "@/server/careers";

// CL-7, D2: careers URL detection for the 7 supported sources (docs/plans/M4.md decision 3, task A2.7).

describe("detect", () => {
  it.each([
    ["https://amdocs.wd3.myworkdayjobs.com/Amdocs", { platform: "workday", key: "Amdocs", host: "amdocs.wd3.myworkdayjobs.com" }],
    ["https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite", { platform: "workday", key: "NVIDIAExternalCareerSite", host: "nvidia.wd5.myworkdayjobs.com" }],
    ["https://intel.wd1.myworkdayjobs.com/en-US/External/job/Israel-Haifa/Engineer_JR0001", { platform: "workday", key: "External", host: "intel.wd1.myworkdayjobs.com" }],
    ["https://intel.wd1.myworkdayjobs.com/External/details/Engineer_JR0001", { platform: "workday", key: "External", host: "intel.wd1.myworkdayjobs.com" }],
  ])("Workday %s", (url, want) => expect(detect(url)).toEqual(want));

  it("Workday without a site segment is null", () => expect(detect("https://acme.wd3.myworkdayjobs.com/")).toBeNull());

  it.each([
    ["https://boards.greenhouse.io/acme", "acme"],
    ["https://job-boards.greenhouse.io/acme/jobs/4001", "acme"],
    ["https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true", "acme"],
    ["https://boards.greenhouse.io/embed/job_board?for=acme", "acme"],
  ])("Greenhouse %s", (url, key) => expect(detect(url)).toEqual({ platform: "greenhouse", key }));

  it.each([
    ["https://jobs.lever.co/acme", "acme"],
    ["https://jobs.lever.co/acme/a1b2c3d4-0002", "acme"],
    ["https://api.lever.co/v0/postings/acme?mode=json", "acme"],
  ])("Lever %s", (url, key) => expect(detect(url)).toEqual({ platform: "lever", key }));

  it.each([
    ["https://jobs.smartrecruiters.com/Acme", "Acme"],
    ["https://careers.smartrecruiters.com/Acme", "Acme"],
    ["https://api.smartrecruiters.com/v1/companies/Acme/postings", "Acme"],
  ])("SmartRecruiters %s", (url, key) => expect(detect(url)).toEqual({ platform: "smartrecruiters", key }));

  it("Ashby", () => expect(detect("https://jobs.ashbyhq.com/acme")).toEqual({ platform: "ashby", key: "acme" }));

  it.each(["https://www.comeet.com/jobs/acme/A1.B2C", "https://www.comeet.co/jobs/acme/A1.B2C"])("Comeet %s", (url) =>
    expect(detect(url)).toEqual({ platform: "comeet", key: url }));

  it("any other https URL is JSON-LD", () => {
    expect(detect("https://careers.acme-example.com/jobs")).toEqual({ platform: "jsonld", key: "https://careers.acme-example.com/jobs" });
    expect(detect("https://www.bankhapoalim.co.il/he/careers")?.platform).toBe("jsonld");
  });

  it.each(["", "not a url", "ftp://example.com/jobs", "javascript:alert(1)", "https://jobs.lever.co/", "https://jobs.ashbyhq.com/"])("garbage %j is null", (url) =>
    expect(detect(url)).toBeNull());
});
