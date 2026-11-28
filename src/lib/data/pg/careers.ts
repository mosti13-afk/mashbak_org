import "server-only";
import type { Company } from "@/lib/types";
import { withService } from "@/server/db";
import type { Repo } from "../repo";
import { plain } from "./map";

// Careers imports on the service pool (docs/plans/M4.md decisions 4 and 5): the daily cron and Sync now run without
// a member viewer, and imported jobs have no poster. One transaction per save: upsert by (company_id, external_id),
// close the company's careers jobs that disappeared, stamp the company's last_sync_* columns.

const MAX_TITLE = 200;
const MAX_DESCRIPTION = 6000;
/** An empty successful result while this many careers jobs are open looks like a broken page, not a hiring freeze. */
const SUSPICIOUS_OPEN = 5;

/** Status of a sync that started and has not finished; saveSyncedJobs replaces it when the sync ends. */
export const SYNC_UNFINISHED = "error: sync did not finish";

/**
 * M4 review C2: stamps the attempt before anything is fetched, in its own statement (committed at once), so a company
 * whose fetch hangs or crashes the run moves to the back of the queue (listSyncableCompanies orders by last_synced_at)
 * instead of blocking every later run. The status reads as an error until the sync's own save replaces it.
 */
export async function markSyncAttempt(companyId: string): Promise<void> {
  await withService((c) => c.query("update companies set last_synced_at = now(), last_sync_status = $2 where id = $1", [companyId, SYNC_UNFINISHED]));
}

export const careersRepo: Pick<Repo, "saveSyncedJobs" | "listSyncableCompanies"> = {
  async saveSyncedJobs(company, jobs, status, opts) {
    // One row per external id (a duplicate in one statement would make ON CONFLICT touch a row twice).
    const seen = new Set<string>();
    const list = jobs.filter((j) => {
      const id = j.external_id?.trim();
      if (!id || !j.title?.trim() || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return withService(async (c) => {
      let closeMissing = opts?.closeMissing !== false;
      let st = status;
      if (!list.length && closeMissing) {
        const open = (
          await c.query<{ n: number }>("select count(*)::int as n from jobs where company_id = $1 and source = 'careers' and is_open", [company.id])
        ).rows[0].n;
        if (open >= SUSPICIOUS_OPEN) {
          st = "error: empty result";
          closeMissing = false;
        }
      }

      let added = 0;
      let updated = 0;
      if (list.length) {
        const res = await c.query<{ inserted: boolean }>(
          `insert into jobs (company_id, company, title, description, external_id, external_url, apply_url, location, job_type, work_mode,
                             is_managerial, source, posted_by, is_open, archived, last_seen_at, expires_at)
           select $1, $2, t.title, t.description, t.external_id, t.url, t.url, t.location, t.job_type::public.job_type, t.work_mode::public.work_mode,
                  t.is_managerial, 'careers', null, true, false, now(), now() + interval '45 days'
             from unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::boolean[])
                  as t(title, description, external_id, url, location, job_type, work_mode, is_managerial)
           on conflict (company_id, external_id) do update set
             company = excluded.company, title = excluded.title,
             -- a list without the job's text keeps the text the job page read earlier (PLAN D91)
             description = coalesce(nullif(excluded.description, ''), jobs.description, ''),
             external_url = excluded.external_url, apply_url = excluded.apply_url, location = excluded.location,
             job_type = excluded.job_type, work_mode = excluded.work_mode, is_managerial = excluded.is_managerial,
             is_open = not (jobs.archived or jobs.closed_by_admin), last_seen_at = now(), expires_at = now() + interval '45 days'
           returning (xmax = 0) as inserted`,
          [
            company.id,
            company.name,
            list.map((j) => j.title.trim().slice(0, MAX_TITLE)),
            list.map((j) => (j.description ?? "").slice(0, MAX_DESCRIPTION)),
            list.map((j) => j.external_id.trim()),
            list.map((j) => j.url),
            list.map((j) => j.location ?? null),
            list.map((j) => j.job_type ?? "full_time"),
            list.map((j) => j.work_mode ?? "onsite"),
            list.map((j) => !!j.is_managerial),
          ],
        );
        added = res.rows.filter((r) => r.inserted).length;
        updated = res.rows.length - added;
      }

      let closed = 0;
      if (closeMissing) {
        // The rows stay (referral history survives); only is_open changes.
        closed =
          (
            await c.query("update jobs set is_open = false where company_id = $1 and source = 'careers' and is_open and not (external_id = any($2::text[]))", [
              company.id,
              [...seen],
            ])
          ).rowCount ?? 0;
      }
      if (closeMissing || list.length) {
        await c.query("update companies set last_synced_at = now(), last_sync_status = $2, last_sync_count = $3 where id = $1", [
          company.id,
          st.slice(0, 320),
          list.length,
        ]);
      } else {
        // Failed or suspicious sync: only the time and the status; the last good count stays.
        await c.query("update companies set last_synced_at = now(), last_sync_status = $2 where id = $1", [company.id, st.slice(0, 320)]);
      }
      return { added, updated, closed };
    });
  },

  async listSyncableCompanies(o) {
    const hours = Math.max(0, o?.olderThanHours ?? 20);
    const limit = Math.min(Math.max(o?.limit ?? 200, 1), 1000);
    return withService(async (c) =>
      (
        await c.query(
          `select * from companies
            where sync_enabled and coalesce(careers_url, '') <> ''
              and (last_synced_at is null or last_synced_at < now() - make_interval(secs => $1))
            order by last_synced_at nulls first, name, id
            limit $2`,
          [hours * 3600, limit],
        )
      ).rows.map((r) => plain<Company>(r)),
    );
  },
};
