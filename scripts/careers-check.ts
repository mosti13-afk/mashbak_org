// Careers URL check (docs/plans/M4.md decision 8, task A2.4). Read-only: for each seed company, tries its careers_url and
// any candidate URLs (sequentially, through the SSRF-safe fetcher with its timeouts), and prints slug, url, platform, ok,
// total jobs, Israel jobs and the error. Never signs in and never submits anything.
//   npx tsx --conditions react-server scripts/careers-check.ts [--json] [--candidates <file.json>] [--only slug,slug]
// The candidates file maps slug to a list of URLs: { "wix": ["https://boards.greenhouse.io/wix", "https://jobs.lever.co/wix"] }.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fetchCareers, type Platform } from "../src/server/careers";

interface Row { slug: string; url: string | null; platform: Platform | null; ok: boolean; total: number; israel: number; error: string | null }

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const seed = (JSON.parse(readFileSync(join(ROOT, "src/server/seed/data/companies-seed.json"), "utf8")) as { defaultCompanies: { slug: string; careers_url: string | null }[] }).defaultCompanies;
const candidates: Record<string, string[]> = flag("--candidates") ? JSON.parse(readFileSync(flag("--candidates")!, "utf8")) : {};
const only = flag("--only")?.split(",");

async function check(slug: string, url: string): Promise<Row> {
  const il = await fetchCareers(url, { israelOnly: true, budgetMs: 45_000 });
  if (!il.ok) return { slug, url, platform: il.platform, ok: false, total: 0, israel: 0, error: il.error ?? "failed" };
  const all = await fetchCareers(url, { israelOnly: false, budgetMs: 45_000 });
  return { slug, url, platform: il.platform, ok: true, total: all.ok ? all.jobs.length : il.jobs.length, israel: il.jobs.length, error: null };
}

async function main() {
  const rows: Row[] = [];
  for (const c of seed) {
    if (only && !only.includes(c.slug)) continue;
    const urls = [...new Set([c.careers_url, ...(candidates[c.slug] ?? [])].filter((u): u is string => !!u))];
    if (!urls.length) { rows.push({ slug: c.slug, url: null, platform: null, ok: false, total: 0, israel: 0, error: "no candidate URL" }); continue; }
    let best: Row | null = null;
    for (const url of urls) {
      const r = await check(c.slug, url);
      if (!args.includes("--json")) console.error(`  tried ${c.slug} ${url}: ${r.ok ? `ok ${r.platform} total=${r.total} israel=${r.israel}` : `error ${r.error}`}`);
      if (r.ok && (!best || !best.ok || r.israel > best.israel)) best = r;
      else if (!best) best = r;
      if (r.ok && r.israel > 0) break;
    }
    rows.push(best!);
  }
  if (args.includes("--json")) console.log(JSON.stringify(rows, null, 1));
  else for (const r of rows) console.log([r.slug, r.url ?? "-", r.platform ?? "-", r.ok ? "ok" : "fail", r.total, r.israel, r.error ?? ""].join("\t"));
}

main().catch((e) => { console.error(e); process.exit(1); });
