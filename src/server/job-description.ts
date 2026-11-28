import "server-only";
import { fetchJobFromLink } from "@/server/careers";
import type { Fetcher } from "@/server/careers/safe-fetch";
import { withService } from "@/server/db";

// The text of a careers job (PLAN D91, Mostafa 17 Nov 2026: a job page showed only the title, the company and the link).
// Many careers lists come without the job's text (Workday, Comeet); the first member who opens the job reads the job's
// own page through the careers reader (safe fetch, 6 seconds: the JobPosting data or a known job site's text, else the page's own description), and the text is
// kept on the job. A page without text is tried again after 7 days at most.

const RETRY_DAYS = 7;

export async function jobDescription(j: { id: string; description: string | null; external_url: string | null; source?: string | null; description_checked_at?: string | null }, o: { fetcher?: Fetcher } = {}): Promise<string | null> {
  if (j.description?.trim()) return j.description;
  if (j.source !== "careers" || !j.external_url) return null;
  const last = j.description_checked_at ? Date.parse(j.description_checked_at) : 0;
  if (last && Date.now() - last < RETRY_DAYS * 86_400_000) return null;
  const preview = await fetchJobFromLink(j.external_url, { budgetMs: 6_000, fetcher: o.fetcher }).catch(() => null);
  const text = preview?.description?.trim() || null;
  await withService((c) => c.query(
    "update jobs set description = coalesce(nullif(description, ''), $2, ''), description_checked_at = now() where id = $1",
    [j.id, text],
  )).catch((e) => console.error(JSON.stringify({ severity: "ERROR", message: "job description save failed", job: j.id, error: String((e as Error)?.message ?? e) })));
  return text;
}
