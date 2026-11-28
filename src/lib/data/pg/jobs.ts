import "server-only";
import type { Job, JobWithPoster } from "@/lib/types";
import type { Db } from "@/server/db";
import type { Repo } from "../repo";
import { audit } from "./audit";
import { asViewer } from "./db";
import { likeAny, miniOf, plain, UUID } from "./map";

// Jobs as the session viewer (RLS: active members read; members post member or link jobs; poster or admin edits).
// poster comes from member_profiles (null when the poster left or was deleted); my_referral is the viewer's newest
// request for the job (with the chosen insider's MiniProfile from member_profiles, review R20) and referral_count the number of the viewer's requests (reference jobsWithPoster);
// insiders_count counts active members at the job's company who are open to referrals, the viewer excluded.

/** The insiders of job j for this viewer: one condition for insiders_count and for the withInsiders filter. */
const INSIDERS = (viewer: string) => `from member_profiles p where p.company_id = j.company_id and p.open_to_referrals and p.id <> ${viewer}`;

const JOB_SELECT = (viewer: string) => `
  select j.*,
         ${miniOf("j.posted_by")} as poster,
         (select to_jsonb(c_) from (select id, slug, name, name_ar, name_he, logo_url, website, is_partner, sector from companies where id = j.company_id) c_) as company_ref,
         (select to_jsonb(r) || jsonb_build_object('insider', ${miniOf("r.insider_id")})
            from referral_requests r where r.job_id = j.id and r.requester_id = ${viewer} order by r.created_at desc limit 1) as my_referral,
         (select count(*) from referral_requests r where r.job_id = j.id and r.requester_id = ${viewer})::int as referral_count,
         case when j.company_id is null then 0 else
           (select count(*) ${INSIDERS(viewer)})::int end as insiders_count
    from jobs j`;

const OPEN = "j.is_open and not j.archived and j.expires_at > now()";

async function listAs(c: Db, viewerId: string, where: string[], vals: unknown[], limit: number, mix?: string): Promise<JobWithPoster[]> {
  vals.push(limit);
  if (!mix) {
    return (
      await c.query(`${JOB_SELECT("$1::uuid")} where ${where.join(" and ")} order by j.created_at desc, j.id limit $${vals.length}`, vals)
    ).rows.map((r) => plain<JobWithPoster>(r));
  }
  // Mixed order (repo.ts listJobs): the ids are ranked first, so the per-row lookups of JOB_SELECT run for the rows
  // shown only. ck = the company (by id, else by name); rn = the job's turn inside its company, by the seed.
  const lim = `$${vals.length}`;
  vals.push(mix.slice(0, 100));
  const seed = `$${vals.length}`;
  const ck = "coalesce(j.company_id::text, 'n:' || lower(j.company))";
  const fresh = "(j.source in ('member', 'link') and j.created_at > now() - interval '14 days')";
  return (
    await c.query(
      `with ranked as (
         select j.id,
                case when ${fresh} then 0 else row_number() over (partition by ${fresh}, ${ck} order by md5(j.id::text || ${seed})) end as rn,
                case when ${fresh} then to_char(extract(epoch from now() - j.created_at), 'FM0000000000') else md5(${ck} || ${seed}) end as ord
           from jobs j where ${where.join(" and ")}),
       pick as (select id, rn, ord from ranked order by rn, ord, id limit ${lim})
       ${JOB_SELECT("$1::uuid")} join pick k on k.id = j.id order by k.rn, k.ord, j.id`,
      vals,
    )
  ).rows.map((r) => plain<JobWithPoster>(r));
}

export const jobsRepo: Pick<Repo, "listJobs" | "getJob" | "createJob" | "setJobOpen" | "deleteJob" | "listAllJobs"> = {
  async listJobs({ viewerId, q, managerialOnly, includeClosed, companyId, companyIds, source, mine, withInsiders, limit, mix, titleTerms, places, partnersOnly }) {
    if (companyIds && !companyIds.length) return [];
    const where = ["not j.archived"];
    const vals: unknown[] = [viewerId];
    const add = (sql: (n: string) => string, v: unknown) => {
      vals.push(v);
      where.push(sql(`$${vals.length}`));
    };
    if (!includeClosed) where.push(OPEN);
    if (managerialOnly) where.push("j.is_managerial");
    if (companyId) add((n) => `j.company_id = ${n}::uuid`, companyId);
    if (companyIds) add((n) => `j.company_id = any(${n}::uuid[])`, companyIds.filter((x) => UUID.test(x)));
    if (source === "member") where.push("j.source in ('member', 'link')");
    if (source === "careers") where.push("j.source = 'careers'");
    if (mine) where.push("j.posted_by = $1");
    if (withInsiders) where.push(`exists (select 1 ${INSIDERS("$1::uuid")})`);
    // Filters of the jobs page (15 Nov 2026). Field: the title names one of the field's words, as a whole word ("it"
    // is not in "security"). Region: the job's city or place names a locality of the region. Partners: the company
    // carries the Co-Impact partner mark.
    const terms = (titleTerms ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
    if (terms.length) add((n) => `j.title ~* ${n}`, `\\m(?:${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\M`);
    if (places?.length) add((n) => `lower(coalesce(j.city, '') || ' ' || coalesce(j.location, '')) like any(${n}::text[])`, places.map((p) => `%${p.toLowerCase().replace(/[\\%_]/g, "\\$&")}%`));
    if (partnersOnly) where.push("exists (select 1 from companies pc where pc.id = j.company_id and pc.is_partner)");
    if (q?.trim()) add((n) => `(j.title ilike ${n} or j.company ilike ${n} or j.city ilike ${n} or j.location ilike ${n})`, likeAny(q));
    // 1501: five "Show more" steps of 300 and the probe row
    return asViewer((c) => listAs(c, viewerId, where, vals, Math.min(Math.max(limit ?? 300, 1), 1501), mix?.trim() || undefined));
  },

  async getJob(id, viewerId) {
    if (!UUID.test(id)) return null;
    return asViewer(async (c) => (await listAs(c, viewerId, ["j.id = $2"], [viewerId, id], 1))[0] ?? null);
  },

  async createJob(viewerId, j) {
    return asViewer(async (c) =>
      (
        await c.query<{ id: string }>(
          `insert into jobs (title, company, city, job_type, work_mode, is_managerial, description, requirements, apply_url,
                             company_id, source, external_url, location, posted_by)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) returning id`,
          [
            j.title, j.company, j.city ?? null, j.job_type, j.work_mode, j.is_managerial, j.description, j.requirements ?? null,
            j.apply_url ?? null, j.company_id ?? null, j.source ?? "member", j.external_url ?? null, j.location ?? null, viewerId,
          ],
        )
      ).rows[0].id,
    );
  },

  // The poster closes or reopens their own job; an admin any job (audited). An admin close sets closed_by_admin and an
  // admin reopen clears it; the poster cannot touch a job an admin closed (review R2; the jobs update policy refuses
  // too). An admin closing a careers import also archives it, so the daily sync never reopens it; reopening clears that
  // (docs/plans/M4.md decision 4). Nothing matched changes nothing.
  async setJobOpen(id, viewerId, open, asAdmin) {
    if (!UUID.test(id)) return;
    await asViewer(async (c) => {
      const res = asAdmin
        ? await c.query(
            "update jobs set is_open = $2, closed_by_admin = not $2, archived = case when source = 'careers' then not $2 else archived end where id = $1",
            [id, open],
          )
        : await c.query("update jobs set is_open = $2 where id = $1 and posted_by = $3 and not closed_by_admin", [id, open, viewerId]);
      if (asAdmin && res.rowCount) await audit(c, "job.update", { id, open });
    });
  },

  // Admin (the audit insert refuses anyone else, so the delete rolls back).
  async deleteJob(id) {
    if (!UUID.test(id)) return;
    await asViewer(async (c) => {
      if ((await c.query("delete from jobs where id = $1", [id])).rowCount) await audit(c, "job.delete", { id });
    });
  },

  async listAllJobs() {
    return asViewer(async (c) =>
      (
        await c.query(
          `select j.*, coalesce(nullif(p.full_name_ar, ''), p.full_name_en, '') as poster_name,
                  (select count(*) from referral_requests r where r.job_id = j.id)::int as referral_count
             from jobs j left join profiles p on p.id = j.posted_by
            where public.is_admin()
            order by j.created_at desc, j.id`,
        )
      ).rows.map((r) => plain<Job & { poster_name: string; referral_count: number }>(r)),
    );
  },
};
