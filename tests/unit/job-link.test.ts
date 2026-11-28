import { describe, expect, it } from "vitest";
import { fetchJobFromLink } from "@/server/careers";
import { fixtureFetcher } from "@/server/careers/fixtures";

// A5, Q27: share a job from a link reads the job page (docs/plans/M4.md decision 7, task A2.7).

const fetcher = fixtureFetcher("tests/fixtures/careers");
const read = (url: string) => fetchJobFromLink(url, { fetcher });

describe("fetchJobFromLink", () => {
  it("Greenhouse job link through the boards API", async () => {
    expect(await read("https://boards.greenhouse.io/acme/jobs/4001")).toEqual({
      title: "Senior Backend Engineer", company: "Acme", location: "Tel Aviv-Yafo, Israel", url: "https://boards.greenhouse.io/acme/jobs/4001",
      description: "Build APIs & services.\n Node.js", is_managerial: false,
    });
  });

  it("Lever job link", async () => {
    expect(await read("https://jobs.lever.co/acme/a1b2c3d4-0002")).toMatchObject({
      title: "Director of Sales", company: null, location: "Herzliya, Israel", job_type: "full_time", work_mode: "onsite", is_managerial: true,
      description: "Director of Sales at Acme.", url: "https://jobs.lever.co/acme/a1b2c3d4-0002",
    });
  });

  it("Workday job link with a locale segment", async () => {
    expect(await read("https://acme.wd3.myworkdayjobs.com/en-US/External/job/Tel-Aviv/Senior-Engineer_R1001")).toMatchObject({
      title: "Senior Engineer", company: "Acme Ltd", location: "Israel, Tel Aviv", description: "Design & build.", job_type: "full_time",
    });
  });

  it("JSON-LD job page", async () => {
    expect(await read("https://careers.acme-example.com/jobs/78")).toMatchObject({
      title: "Risk Analyst", company: "Acme Bank", location: "Tel Aviv, Israel", description: "Risk Analyst & more.", url: "https://careers.acme-example.com/jobs/78",
    });
  });

  it("og:title fallback with the site name and description", async () => {
    expect(await read("https://jobs.example-co.com/roles/5")).toEqual({
      title: "Marketing Lead & Growth", company: "Example Co", location: null, description: "Grow our brand across Israel.",
      url: "https://jobs.example-co.com/roles/5", is_managerial: true,
    });
  });

  it("null on 404, on http:// and on blocked hosts", async () => {
    expect(await read("https://careers.acme-example.com/missing")).toBeNull();
    expect(await read("https://boards.greenhouse.io/acme/jobs/9999")).toBeNull();
    expect(await read("http://careers.acme-example.com/jobs/78")).toBeNull();
    expect(await read("https://169.254.169.254/latest/meta-data")).toBeNull();
  });
});
