import { z } from "zod";
import { checkbox, flag, optional, optUuid, url, uuid } from "./shared";

/** An https:// URL of at most max characters (no scheme added, http:// rejected); empty = null (docs/plans/M4.md section 2). */
const httpsOnly = (max: number) =>
  z.string().trim().max(max).optional()
    .transform((v) => v || null)
    .pipe(z.string().regex(/^https:\/\/\S+$/i).pipe(z.url({ protocol: /^https$/ })).nullable());

/** Share a job (reference jobSchema; Q27: member jobs publish immediately). A pasted link makes it source "link" (M4 decision 7). */
export const JobSchema = z
  .object({
    title: z.string().trim().min(2).max(140),
    company: z.string().trim().min(1).max(120),
    city: optional(80),
    job_type: z.enum(["full_time", "part_time", "contract", "freelance"]),
    work_mode: z.enum(["onsite", "hybrid", "remote"]),
    is_managerial: checkbox,
    description: z.string().trim().min(10).max(6000),
    requirements: optional(4000),
    apply_url: url(400),
    location: optional(120),
    external_url: httpsOnly(600),
  })
  .transform((j) => ({ ...j, source: j.external_url ? ("link" as const) : ("member" as const) }));
export type JobForm = z.output<typeof JobSchema>;

/** Request a referral (spec 7.5, decision 4). */
export const ReferralSchema = z
  .object({
    job_id: uuid,
    insider_id: optUuid,
    message: z.string().trim().min(5).max(1500),
    cv: z.enum(["file", "link", "none"]),
    cv_url: z.string().trim().max(600).optional().transform((v) => v || null),
  })
  .superRefine((r, ctx) => {
    if (r.cv === "link" && !(r.cv_url && /^https:\/\/[^\s]+$/i.test(r.cv_url) && z.url().safeParse(r.cv_url).success)) {
      ctx.addIssue({ code: "custom", path: ["cv_url"], message: "cv_url" });
    }
  });
export type ReferralForm = z.output<typeof ReferralSchema>;

export const RespondReferralSchema = z.object({ id: uuid, accept: flag, note: optional(1200) });

export const OutcomeSchema = z.object({ id: uuid, outcome: z.enum(["interview", "offer", "hired", "no_news", "rejected"]) });

/** A member adds a missing company (reference addCompany); a careers page link turns on the import (M4 decision 6). */
export const AddCompanySchema = z.object({
  name: z.string().trim().min(2).max(120),
  website: url(300),
  sector: optional(80),
  mine: checkbox,
  careers_url: httpsOnly(600),
});

/** Share a job from a link: the URL sent to POST /api/jobs/preview (M4 decision 7). */
export const JobLinkSchema = z.object({
  url: z.string().trim().max(600).regex(/^https:\/\/\S+$/i).pipe(z.url({ protocol: /^https$/ })),
});
