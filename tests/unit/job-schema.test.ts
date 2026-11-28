import { describe, expect, it } from "vitest";
import { AddCompanySchema, JobLinkSchema, JobSchema, OutcomeSchema, ReferralSchema, RespondReferralSchema } from "@/lib/schemas/job";

// A4, A5, M3, M4, Q27: share a job and referral validation (docs/plans/M3.md section 2, task A1.6).

const JOB = "6f1c2d3e-4a5b-4c6d-8e7f-001122334455";
const INSIDER = "0a1b2c3d-4e5f-4a6b-8c7d-8e9fa0b1c2d3";

describe("ReferralSchema", () => {
  const ok = { job_id: JOB, insider_id: INSIDER, message: "Hello, I fit this role.", cv: "none" };

  it("accepts a request without a CV and an empty insider", () => {
    expect(ReferralSchema.safeParse(ok).success).toBe(true);
    expect(ReferralSchema.safeParse({ ...ok, insider_id: "" }).data?.insider_id).toBeNull();
  });

  it("cv = link requires an https:// URL", () => {
    expect(ReferralSchema.safeParse({ ...ok, cv: "link", cv_url: "https://drive.google.com/x" }).success).toBe(true);
    expect(ReferralSchema.safeParse({ ...ok, cv: "link", cv_url: "http://drive.google.com/x" }).success).toBe(false);
    expect(ReferralSchema.safeParse({ ...ok, cv: "link", cv_url: "" }).success).toBe(false);
    expect(ReferralSchema.safeParse({ ...ok, cv: "link" }).success).toBe(false);
    expect(ReferralSchema.safeParse({ ...ok, cv: "file", cv_url: "" }).success).toBe(true);
  });

  it("message is 5 to 1500 characters", () => {
    expect(ReferralSchema.safeParse({ ...ok, message: "Hi" }).success).toBe(false);
    expect(ReferralSchema.safeParse({ ...ok, message: "x".repeat(1501) }).success).toBe(false);
  });

  it("refuses an unknown CV choice or job id", () => {
    expect(ReferralSchema.safeParse({ ...ok, cv: "upload" }).success).toBe(false);
    expect(ReferralSchema.safeParse({ ...ok, job_id: "1" }).success).toBe(false);
  });
});

describe("OutcomeSchema and RespondReferralSchema", () => {
  it("outcome enum", () => {
    for (const o of ["interview", "offer", "hired", "no_news", "rejected"]) expect(OutcomeSchema.safeParse({ id: JOB, outcome: o }).success).toBe(true);
    expect(OutcomeSchema.safeParse({ id: JOB, outcome: "pending" }).success).toBe(false);
  });

  it("accept is 1 or 0, note up to 1200", () => {
    expect(RespondReferralSchema.safeParse({ id: JOB, accept: "1", note: "" }).data).toEqual({ id: JOB, accept: true, note: null });
    expect(RespondReferralSchema.safeParse({ id: JOB, accept: "yes" }).success).toBe(false);
    expect(RespondReferralSchema.safeParse({ id: JOB, accept: "0", note: "x".repeat(1201) }).success).toBe(false);
  });
});

describe("JobSchema and AddCompanySchema", () => {
  const job = { title: "Data engineer", company: "Amdocs", job_type: "full_time", work_mode: "hybrid", description: "Build data pipelines." };
  it("member jobs are always source member", () => {
    const r = JobSchema.safeParse({ ...job, apply_url: "careers.amdocs.com/1", is_managerial: "on" });
    expect(r.data).toMatchObject({ source: "member", is_managerial: true, apply_url: "https://careers.amdocs.com/1" });
    expect(JobSchema.safeParse({ ...job, description: "short" }).success).toBe(false);
    expect(JobSchema.safeParse({ ...job, job_type: "internship" }).success).toBe(false);
  });
  it("company name 2 to 120 and website normalised", () => {
    expect(AddCompanySchema.safeParse({ name: "A" }).success).toBe(false);
    expect(AddCompanySchema.safeParse({ name: "Acme", website: "acme.com", mine: "on" }).data).toMatchObject({ website: "https://acme.com", mine: true });
  });
});

describe("M4 links: external_url, careers_url, JobLinkSchema (A5, D2, decisions 6 and 7)", () => {
  const job = { title: "Data engineer", company: "Amdocs", job_type: "full_time", work_mode: "hybrid", description: "Build data pipelines." };
  it("an https:// external_url makes the job source link; empty stays member", () => {
    expect(JobSchema.safeParse({ ...job, external_url: "https://boards.greenhouse.io/acme/jobs/1" }).data).toMatchObject({ source: "link", external_url: "https://boards.greenhouse.io/acme/jobs/1" });
    expect(JobSchema.safeParse({ ...job, external_url: "" }).data).toMatchObject({ source: "member", external_url: null });
  });
  it.each(["http://boards.greenhouse.io/acme/jobs/1", "boards.greenhouse.io/acme", "javascript:alert(1)", "https://", `https://x.com/${"a".repeat(600)}`])(
    "external_url, careers_url and the job link refuse %j", (u) => {
      expect(JobSchema.safeParse({ ...job, external_url: u }).success).toBe(false);
      expect(AddCompanySchema.safeParse({ name: "Acme", careers_url: u }).success).toBe(false);
      expect(JobLinkSchema.safeParse({ url: u }).success).toBe(false);
    });
  it("careers_url and the job link accept https://", () => {
    expect(AddCompanySchema.safeParse({ name: "Acme", careers_url: "https://jobs.lever.co/acme" }).data?.careers_url).toBe("https://jobs.lever.co/acme");
    expect(AddCompanySchema.safeParse({ name: "Acme", careers_url: "" }).data?.careers_url).toBeNull();
    expect(JobLinkSchema.safeParse({ url: " https://jobs.lever.co/acme/1 " }).data?.url).toBe("https://jobs.lever.co/acme/1");
  });
});
