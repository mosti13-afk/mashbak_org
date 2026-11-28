import "server-only";
import type { ReferralCv, ReferralFull, ReferralResult, ReferralWithRequester } from "@/lib/types";
import type { Db } from "@/server/db";
import type { Repo } from "../repo";
import { asViewer } from "./db";
import { miniOf, pgCode, plain, UUID } from "./map";

// Referral requests (docs/plans/M3.md decision 4): every write goes through a security definer function as the session
// viewer. RLS shows a request to its requester, the chosen insider (or the poster when it was addressed to the poster,
// to_poster; a deleted insider never hands it to the poster, review R1) and admins.

const REFERRAL_RESULTS: readonly ReferralResult[] = ["ok", "duplicate", "closed", "invalid"];

/** Runs a state change; false when the database refused it (42501: not the right person or not the right state). */
async function attempt(fn: (c: Db) => Promise<unknown>): Promise<boolean> {
  try {
    await asViewer(fn);
    return true;
  } catch (e) {
    if (pgCode(e) === "42501") return false;
    throw e;
  }
}

export const referralsRepo: Pick<
  Repo,
  "requestReferral" | "respondReferral" | "withdrawReferral" | "referralOutcome" | "listReferralsForJob" | "listMyReferrals" | "getReferralCv"
> = {
  // The new request's id is read in the same transaction (review R22: the action needs no second read).
  async requestReferral({ jobId, insiderId, message, cv }) {
    if (!UUID.test(jobId)) return { result: "closed", id: null };
    if (insiderId && !UUID.test(insiderId)) return { result: "invalid", id: null };
    return asViewer(async (c) => {
      const r = (
        await c.query<{ r: string }>("select public.request_referral($1, $2, $3, $4, $5) as r", [
          jobId, insiderId || null, message, cv.kind, cv.kind === "link" ? cv.url : null,
        ])
      ).rows[0].r;
      const result = (REFERRAL_RESULTS as readonly string[]).includes(r) ? (r as ReferralResult) : "invalid";
      if (result !== "ok") return { result, id: null };
      const id = (
        await c.query<{ id: string }>(
          "select id from referral_requests where job_id = $1 and requester_id = auth.uid() and status = 'pending' order by created_at desc, id limit 1",
          [jobId],
        )
      ).rows[0]?.id ?? null;
      return { result, id };
    });
  },

  async respondReferral(id, _viewerId, accept, note) {
    if (!UUID.test(id)) return false;
    return attempt((c) => c.query("select public.respond_referral($1, $2, $3)", [id, accept, note ?? null]));
  },

  async withdrawReferral(id) {
    if (!UUID.test(id)) return false;
    return attempt((c) => c.query("select public.withdraw_referral($1)", [id]));
  },

  async referralOutcome(id, _viewerId, outcome) {
    if (!UUID.test(id)) return false;
    return attempt((c) => c.query("select public.referral_outcome($1, $2)", [id, outcome]));
  },

  // The poster's (or an admin's) view of a job's requests; RLS limits a poster to the requests addressed to them.
  async listReferralsForJob(jobId) {
    if (!UUID.test(jobId)) return [];
    return asViewer(async (c) =>
      (
        await c.query(
          `select * from (select r.*, ${miniOf("r.requester_id")} as requester from referral_requests r where r.job_id = $1) x
            where requester is not null order by created_at desc, id`,
          [jobId],
        )
      ).rows.map((r) => plain<ReferralWithRequester>(r)),
    );
  },

  // Incoming (to me as insider, or as poster when no insider was chosen) and outgoing, newest first. cv_file and
  // cv_url stay on the row so the screens can link /api/cv/referral/<id>.
  async listMyReferrals(viewerId) {
    return asViewer(async (c) =>
      (
        await c.query(
          `select * from (
             select r.*,
                    jsonb_build_object('id', j.id, 'title', j.title, 'company', j.company, 'company_id', j.company_id,
                                       'external_url', j.external_url, 'apply_url', j.apply_url) as job,
                    ${miniOf("r.requester_id")} as requester,
                    ${miniOf("r.insider_id")} as insider,
                    case when r.requester_id = $1 then 'outgoing' else 'incoming' end as direction
               from referral_requests r join jobs j on j.id = r.job_id
              where r.requester_id = $1 or r.insider_id = $1 or (r.to_poster and j.posted_by = $1)) x
            where requester is not null
            order by created_at desc, id
            limit 200`,
          [viewerId],
        )
      ).rows.map((r) => plain<ReferralFull>(r)),
    );
  },

  async getReferralCv(referralId) {
    if (!UUID.test(referralId)) return null;
    return asViewer(async (c) => {
      // RLS decides who sees the row; the insider (or the poster) gets the CV only while the request is open or accepted,
      // the requester and admins always (security review 11 Nov: a withdrawn or declined request kept the CV readable)
      const row = (
        await c.query(
          `select requester_id, cv_file, cv_url from referral_requests
            where id = $1 and (requester_id = auth.uid() or public.is_admin() or status in ('pending', 'accepted'))`,
          [referralId],
        )
      ).rows[0];
      return row ? plain<ReferralCv>(row) : null;
    });
  },
};
