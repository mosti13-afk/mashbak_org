import "server-only";
import type { SyncedJobRow } from "@/lib/data/repo";
import type { JobPreview, JobType, WorkMode } from "@/lib/types";
import { fetcher as defaultFetcher, type Fetcher, type FetchInit } from "./safe-fetch";

// Careers engine (spec 7.3, D2, CL-7; docs/plans/M4.md decision 3), ported from the reference lib/careers/index.ts:
// detection, 7 adapters, the Israel filter (with the Illinois fix), the management heuristic and job-from-link. Changes:
// every network call goes through an injected Fetcher (SSRF-safe by default), per-request timeout 15 s inside a
// per-call budget, at most 400 jobs, titles 200 and descriptions 6000 characters. Nothing here throws to the caller.
// M4 review: no backtracking-prone regex over fetched pages (HTML capped at 2 MB, forward-only scans, C1); every
// posting field is coerced and one unreadable posting is skipped, never the whole sync (C6); imported job links are
// http(s) only (C5); member-shared links are normalised (normalizeJobUrl, C8); a sync that hit the 400 cap is
// "truncated" so nothing is closed (C7).

export type Platform = "workday" | "greenhouse" | "lever" | "smartrecruiters" | "ashby" | "comeet" | "jsonld";
export interface SyncedJob extends SyncedJobRow { posted_at: string | null }
/** truncated: the source had more postings than were read (400 cap), so jobs missing from this result must not be closed. */
export interface FetchResult { ok: boolean; platform: Platform | null; jobs: SyncedJob[]; error?: string; company?: string | null; truncated?: boolean }

const MAX = 400;
const REQUEST_MS = 15_000;
const DESC = 6000;
/** C1: at most this much of a fetched HTML page is ever scanned. */
const MAX_HTML = 2 * 1024 * 1024;
/** C1: at most this much raw markup is read for one text field (a description is 6000 characters after stripping). */
const STRIP_IN = 200_000;

// ---------- Israel filter (decision 3: the reference matched "IL" case-insensitively, so Illinois passed) ----------
const ISRAEL_NAME = /israel|ישראל|إسرائيل|اسرائيل/i;
const ISRAEL_CODE = /\b(IL|ISR)\b/; // case-sensitive country codes
const CITY_LATIN = "tel[\\s-]?aviv|haifa|jerusalem|yokneam|herzliya|herzlia|petah|petach|ra'?anana|netanya|be'?er[\\s-]?sheva|beer[\\s-]?sheva|rehovot|kfar[\\s-]?saba|ramat[\\s-]?gan|hod[\\s-]?hasharon|caesarea|nazareth|airport city|matam|modiin|modi'in|rosh ha'?ayin|holon|or yehuda|yakum|migdal ha'?emek|karmiel|kiryat|nesher|lod|ashdod|ashkelon|sderot|omer|hadera|nahariya|bnei brak|bne brak|givatayim|rishon|sakhnin|umm al[\\s-]?fahm|tira|taibe|tayibe|shefa[\\s-]?amr|kafr qasim|kfar qasim|rahat";
const CITY = new RegExp(`(?:^|[^a-z])(?:${CITY_LATIN})(?![a-z])|תל אביב|חיפה|ירושלים|יקנעם|הרצליה|פתח תקווה|רעננה|נתניה|באר שבע|רחובות|כפר סבא|רמת גן|נצרת|קיסריה|حيفا|القدس|الناصرة`, "i");
const USA = /united states|\bU\.?S\.?A\.?$|,\s*US$|,\s*USA$/i;
const US_ZIP = /\b\d{5}(?:-\d{4})?\b/; // Israeli postal codes have 7 digits
const NEUTRAL = /^(?:remote|hybrid|on[\s-]?site|anywhere|work from home|wfh)$/i;

/** Israeli locations (or no location, reference behaviour). "Chicago, IL, United States" and "Chicago, IL" fail, "IL" alone passes.
 *  A bare IL/ISR code counts only when it is the whole location, apart from remote/hybrid words (C3); after an Israeli
 *  city or the country name the location already passed. */
export function inIsrael(loc: unknown): boolean {
  const l = (typeof loc === "string" ? loc : "").trim();
  if (!l) return true;
  if (ISRAEL_NAME.test(l) || CITY.test(l)) return true;
  if (!ISRAEL_CODE.test(l) || USA.test(l) || US_ZIP.test(l)) return false;
  const parts = l.split(/\s+[-\u2013]\s+|[,;|/()]+/).map((p) => p.trim()).filter(Boolean);
  return parts.some((p) => p === "IL" || p === "ISR") && parts.every((p) => p === "IL" || p === "ISR" || NEUTRAL.test(p));
}

// ---------- management heuristic (reference) ----------
const MANAGER = /\b(manager|head of|director|lead|vp|vice president|chief|team lead|group lead)\b|מנהל|ראש צוות|ראש קבוצה|مدير|قائد/i;
// "Product/Project/Account Manager" are usually individual-contributor roles unless they also say group/head/director/lead
const IC_MANAGER = /\b(product|project|program|account|key account|customer success|success|partner|community|office|case|sales|marketing operations)\s+manager\b/i;
const SENIOR_MGMT = /\b(group|head|director|vp|vice president|chief|lead|leader|managers)\b|ראש|מנהל.? קבוצה|قائد|مدير قسم/i;
export function looksManagerial(title: string): boolean {
  // The role itself, not a word in brackets ("Engineer (Endpoint Privilege Manager)"); "Principal" is a level, not a
  // management role (UX review 13 Nov 2026, item 19).
  const t = title.replace(/\([^)]*\)/g, " ");
  return MANAGER.test(t) && (!IC_MANAGER.test(t) || SENIOR_MGMT.test(t.replace(IC_MANAGER, "")));
}

/** C6: fetched JSON is untrusted; anything that is not a string (or a number) reads as "". */
const str = (x: unknown): string => (typeof x === "string" ? x : typeof x === "number" && Number.isFinite(x) ? String(x) : "");
/** A posting id, or "" (never "undefined"; C11). */
const idOf = (x: unknown): string => str(x).trim();
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : []);
const iso = (x: unknown): string | null => {
  if (typeof x !== "number" && typeof x !== "string") return null;
  const d = new Date(x);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

const entities = (s: string) => s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&amp;/g, "&");
/** Drops <style> and <script> blocks with forward-only scans (C1); an unclosed block drops the rest of the text. */
function dropBlocks(s: string): string {
  const open = /<(style|script)\b/gi;
  let out = "";
  let i = 0;
  for (;;) {
    open.lastIndex = i;
    const m = open.exec(s);
    if (!m) return out + s.slice(i);
    out += `${s.slice(i, m.index)} `;
    const close = new RegExp(`</${m[1]}\\s*>`, "gi");
    close.lastIndex = m.index + m[0].length;
    const c = close.exec(s);
    if (!c) return out;
    i = c.index + c[0].length;
  }
}
/** Markup to plain text. Linear in its input, which is capped (C1); non-strings read as "" (C6). */
const strip = (html?: unknown) => entities(dropBlocks(str(html).slice(0, STRIP_IN)).replace(/<br\s*\/?>|<\/p>|<\/li>/gi, "\n").replace(/<[^<>]+>/g, " "))
  .replace(/[ \t]+/g, " ").replace(/\n(?:[^\S\n]*\n){2,}/g, "\n\n").trim();
const typeOf = (s?: unknown): JobType => {
  const t = str(s).toLowerCase();
  return /part/.test(t) ? "part_time" : /contract|temporary|temp/.test(t) ? "contract" : /freelance/.test(t) ? "freelance" : "full_time";
};
const modeOf = (s?: unknown): WorkMode | undefined => {
  const t = str(s).toLowerCase();
  return /remote|telecommute/.test(t) ? "remote" : /hybrid/.test(t) ? "hybrid" : t ? "onsite" : undefined;
};
const finish = (j: SyncedJob): SyncedJob => {
  const title = strip(j.title).slice(0, 200);
  return {
    ...j, title, external_id: idOf(j.external_id).slice(0, 300), url: str(j.url), location: str(j.location).trim().slice(0, 500) || null,
    posted_at: typeof j.posted_at === "string" ? j.posted_at : null,
    description: typeof j.description === "string" ? j.description.slice(0, DESC) : null,
    is_managerial: typeof j.is_managerial === "boolean" ? j.is_managerial : looksManagerial(title),
  };
};
/** Maps the postings of an API answer; a posting that cannot be read is skipped, never the whole sync (C6). */
function each<T>(list: unknown, fn: (x: T) => SyncedJob | null): SyncedJob[] {
  if (!Array.isArray(list)) return [];
  const out: SyncedJob[] = [];
  for (const x of list) {
    if (!x || typeof x !== "object") continue;
    try {
      const j = fn(x as T);
      if (j) out.push(j);
    } catch { /* skip this posting */ }
  }
  return out;
}
/** The URL when it is http(s), else null (C5: no javascript:, data: or other schemes from imported data). */
const httpUrl = (u: unknown): string | null => {
  try {
    const x = new URL(str(u).trim());
    return x.protocol === "https:" || x.protocol === "http:" ? x.toString() : null;
  } catch {
    return null;
  }
};

const TRACKING = /^(?:utm_.*|gh_src|lever-source|lever-origin|fbclid|gclid)$/i;
/** One spelling per job link (C8): lowercase host, no fragment, no tracking parameters, no trailing slash. Not a URL: trimmed as is. */
export function normalizeJobUrl(raw: string): string {
  const s = String(raw ?? "").trim();
  let u: URL;
  try { u = new URL(s); } catch { return s; }
  u.hash = "";
  const drop = [...u.searchParams.keys()].filter((k) => TRACKING.test(k));
  for (const k of drop) u.searchParams.delete(k);
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "") || "/";
  const out = u.toString();
  return out.length <= Math.max(s.length, 600) ? out : s;
}

// ---------- network through the injected fetcher, inside a budget ----------
class Net {
  private readonly deadline: number;
  constructor(private readonly f: Fetcher, budgetMs: number) { this.deadline = Date.now() + Math.max(0, budgetMs); }
  async text(url: string, init: FetchInit = {}): Promise<string> {
    const left = this.deadline - Date.now();
    if (left <= 0) throw new Error("time budget exceeded");
    // C2: the budget holds even when a fetcher ignores timeoutMs (the safe fetcher honours it; this is the backstop).
    const ms = Math.min(REQUEST_MS, left);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, ko) => { timer = setTimeout(() => ko(new Error("timeout")), ms + 1_000); });
    const r = await Promise.race([this.f(url, { ...init, timeoutMs: ms }), late]).finally(() => clearTimeout(timer));
    if (r.status < 200 || r.status >= 300) throw new Error(`${r.status} (${hostOf(url)})`);
    return r.text;
  }
  async json<T>(url: string, init: FetchInit = {}): Promise<T> {
    const t = await this.text(url, init);
    try { return JSON.parse(t) as T; } catch { throw new Error(`invalid JSON (${hostOf(url)})`); }
  }
  /** C1: only the first 2 MB of a page is ever parsed. */
  async html(url: string) { return (await this.text(url, { headers: { accept: "text/html" } })).slice(0, MAX_HTML); }
}
const hostOf = (u: string) => { try { return new URL(u).host; } catch { return "?"; } };

// ---------- detection ----------
export function detect(raw: string): { platform: Platform; key: string; host?: string } | null {
  let u: URL;
  try { u = new URL(String(raw).trim()); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const h = u.hostname.toLowerCase();
  const parts = u.pathname.split("/").filter(Boolean);
  if (h.endsWith(".myworkdayjobs.com")) {
    const site = parts.filter((p) => !/^[a-z]{2}-[A-Z]{2}$/.test(p) && p !== "job" && p !== "details")[0];
    return site ? { platform: "workday", key: site, host: u.host } : null;
  }
  if (h === "greenhouse.io" || h.endsWith(".greenhouse.io")) {
    const token = h.startsWith("boards-api") ? parts[2] : parts[0] === "embed" ? u.searchParams.get("for") ?? "" : parts[0];
    return token ? { platform: "greenhouse", key: token } : null;
  }
  if (h === "jobs.lever.co" || h === "api.lever.co") {
    const key = h === "api.lever.co" ? parts[2] : parts[0];
    return key ? { platform: "lever", key } : null;
  }
  if (h === "smartrecruiters.com" || h.endsWith(".smartrecruiters.com")) {
    const id = h.startsWith("api.") ? parts[2] : parts[0];
    return id ? { platform: "smartrecruiters", key: id } : null;
  }
  if (h === "jobs.ashbyhq.com") return parts[0] ? { platform: "ashby", key: parts[0] } : null;
  if (h === "comeet.com" || h.endsWith(".comeet.com") || h === "comeet.co" || h.endsWith(".comeet.co")) return { platform: "comeet", key: u.toString() };
  return { platform: "jsonld", key: u.toString() };
}

// ---------- adapters ----------
type Paged = { jobs: SyncedJob[]; truncated: boolean };
type WorkdayPosting = { title?: unknown; externalPath?: unknown; locationsText?: unknown; bulletFields?: unknown; timeType?: unknown };
async function workday(n: Net, host: string, site: string, filter: boolean): Promise<Paged> {
  const tenant = host.split(".")[0];
  const api = `https://${host}/wday/cxs/${tenant}/${site}/jobs`;
  const out: SyncedJob[] = [];
  for (let offset = 0; offset < MAX; offset += 20) {
    const data = await n.json<{ total?: unknown; jobPostings?: unknown } | null>(api, {
      method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: filter ? "Israel" : "" }),
    });
    const list = Array.isArray(data?.jobPostings) ? data.jobPostings : [];
    out.push(...each<WorkdayPosting>(list, (p) => {
      const path = str(p.externalPath);
      if (!str(p.title) || !path) return null;
      // C11: an empty first bullet field falls back to the path (|| not ??).
      return finish({
        external_id: idOf(strings(p.bulletFields)[0]) || path, title: str(p.title), url: `https://${host}/${site}${path}`,
        location: str(p.locationsText) || null, posted_at: null, job_type: typeOf(p.timeType),
      });
    }));
    const total = typeof data?.total === "number" ? data.total : 0;
    if (list.length < 20 || (total && offset + 20 >= total)) return { jobs: out, truncated: false };
  }
  return { jobs: out, truncated: true };
}

type GreenhouseJob = { id?: unknown; title?: unknown; absolute_url?: unknown; location?: { name?: unknown } | null; updated_at?: unknown; content?: unknown; company_name?: unknown };
const fromGreenhouse = (j: GreenhouseJob): SyncedJob | null => {
  const id = idOf(j.id);
  return id ? finish({
    external_id: id, title: str(j.title), url: str(j.absolute_url), location: str(j.location?.name) || null, posted_at: str(j.updated_at) || null,
    description: strip(entities(str(j.content).slice(0, STRIP_IN))),
  }) : null;
};
async function greenhouse(n: Net, token: string): Promise<{ jobs: SyncedJob[]; company: string | null }> {
  const data = await n.json<{ jobs?: unknown } | null>(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs?content=true`);
  const list = Array.isArray(data?.jobs) ? (data.jobs as (GreenhouseJob | null)[]) : [];
  return { jobs: each<GreenhouseJob>(list, fromGreenhouse), company: str(list[0]?.company_name) || null };
}

type LeverPosting = { id?: unknown; text?: unknown; hostedUrl?: unknown; createdAt?: unknown; descriptionPlain?: unknown; workplaceType?: unknown;
  categories?: { location?: unknown; commitment?: unknown; allLocations?: unknown } | null };
const fromLever = (j: LeverPosting): SyncedJob | null => {
  const id = idOf(j.id);
  return id && str(j.text) ? finish({
    external_id: id, title: str(j.text), url: str(j.hostedUrl), location: strings(j.categories?.allLocations).join(", ") || str(j.categories?.location) || null,
    posted_at: typeof j.createdAt === "number" ? iso(j.createdAt) : null, description: str(j.descriptionPlain),
    job_type: typeOf(j.categories?.commitment), work_mode: modeOf(j.workplaceType),
  }) : null;
};
async function lever(n: Net, company: string): Promise<SyncedJob[]> {
  return each<LeverPosting>(await n.json<unknown>(`https://api.lever.co/v0/postings/${encodeURIComponent(company)}?mode=json`), fromLever);
}

type SrPosting = { id?: unknown; name?: unknown; releasedDate?: unknown; location?: { city?: unknown; country?: unknown; remote?: unknown; fullLocation?: unknown } | null; typeOfEmployment?: { label?: unknown } | null };
async function smartrecruiters(n: Net, id: string, filter: boolean): Promise<Paged> {
  const out: SyncedJob[] = [];
  for (let offset = 0; offset < MAX; offset += 100) {
    const data = await n.json<{ totalFound?: unknown; content?: unknown } | null>(
      `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(id)}/postings?limit=100&offset=${offset}${filter ? "&country=il" : ""}`);
    const list = Array.isArray(data?.content) ? data.content : [];
    out.push(...each<SrPosting>(list, (j) => {
      const pid = idOf(j.id);
      return pid ? finish({
        external_id: pid, title: str(j.name), url: `https://jobs.smartrecruiters.com/${encodeURIComponent(id)}/${encodeURIComponent(pid)}`,
        location: str(j.location?.fullLocation) || [str(j.location?.city), str(j.location?.country)].filter(Boolean).join(", ") || null,
        posted_at: str(j.releasedDate) || null, job_type: typeOf(j.typeOfEmployment?.label), work_mode: j.location?.remote === true ? "remote" : undefined,
      }) : null;
    }));
    const total = typeof data?.totalFound === "number" ? data.totalFound : 0;
    if (list.length < 100 || offset + 100 >= total) return { jobs: out, truncated: false };
  }
  return { jobs: out, truncated: true };
}

type AshbyJob = { id?: unknown; title?: unknown; jobUrl?: unknown; location?: unknown; publishedAt?: unknown; employmentType?: unknown; isRemote?: unknown; descriptionPlain?: unknown; secondaryLocations?: unknown };
async function ashby(n: Net, name: string): Promise<SyncedJob[]> {
  const data = await n.json<{ jobs?: unknown } | null>(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(name)}`);
  return each<AshbyJob>(data?.jobs, (j) => {
    const id = idOf(j.id);
    const more = Array.isArray(j.secondaryLocations) ? j.secondaryLocations.map((x) => str((x as { location?: unknown } | null)?.location)) : [];
    return id ? finish({
      external_id: id, title: str(j.title), url: str(j.jobUrl), location: [str(j.location), ...more].filter(Boolean).join(", ") || null,
      posted_at: str(j.publishedAt) || null, job_type: typeOf(j.employmentType), work_mode: j.isRemote === true ? "remote" : undefined, description: str(j.descriptionPlain),
    }) : null;
  });
}

type LdJob = { "@type"?: unknown; title?: unknown; name?: unknown; url?: unknown; identifier?: unknown; datePosted?: unknown; description?: unknown;
  employmentType?: unknown; jobLocationType?: unknown; hiringOrganization?: { name?: unknown } | null; jobLocation?: unknown };
function ldLocation(l: unknown): string | null {
  const arr = Array.isArray(l) ? l : l ? [l] : [];
  const names = arr.slice(0, 50).map((x) => {
    const a = (x as { address?: { addressLocality?: unknown; addressRegion?: unknown; addressCountry?: unknown } | null } | null)?.address;
    if (!a || typeof a !== "object") return str((x as { name?: unknown } | null)?.name);
    const country = typeof a.addressCountry === "string" ? a.addressCountry : str((a.addressCountry as { name?: unknown } | null)?.name);
    return [str(a.addressLocality), str(a.addressRegion), country].filter(Boolean).join(", ");
  }).filter(Boolean);
  return names.length ? names.join(" | ") : null;
}
function ldBlocks(html: string): LdJob[] {
  const out: LdJob[] = [];
  const walk = (node: unknown, depth: number): void => {
    if (!node || typeof node !== "object" || depth > 8 || out.length >= 1000) return;
    if (Array.isArray(node)) { node.forEach((x) => walk(x, depth + 1)); return; }
    const o = node as Record<string, unknown>;
    const t = o["@type"];
    if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) out.push(o as LdJob);
    for (const k of ["@graph", "itemListElement", "item", "mainEntity"]) if (o[k]) walk(o[k], depth + 1);
  };
  // C1: forward-only scans; an opening tag is at most 2000 characters and stops at the next "<", an unclosed block ends the scan.
  const open = /<script\b([^<>]{0,2000})>/gi;
  const close = /<\/script\s*>/gi;
  for (let m = open.exec(html); m; m = open.exec(html)) {
    if (!/\btype\s*=\s*["']?application\/ld\+json/i.test(m[1])) continue;
    close.lastIndex = open.lastIndex;
    const c = close.exec(html);
    if (!c) break;
    try { walk(JSON.parse(html.slice(open.lastIndex, c.index).trim()), 0); } catch { /* skip malformed block */ }
    open.lastIndex = c.index + c[0].length;
  }
  return out;
}
function fromLd(j: LdJob, pageUrl: string): SyncedJob {
  const id = typeof j.identifier === "object" && j.identifier ? idOf((j.identifier as { value?: unknown }).value) : idOf(j.identifier);
  let url = pageUrl;
  try { if (str(j.url)) url = new URL(str(j.url), pageUrl).toString(); } catch { /* keep the page URL */ }
  const kinds = Array.isArray(j.employmentType) ? strings(j.employmentType).join(" ") : j.employmentType;
  return finish({
    external_id: id || url, title: str(j.title) || str(j.name), url, location: ldLocation(j.jobLocation) ?? (str(j.jobLocationType) ? "Remote" : null),
    posted_at: str(j.datePosted) || null, description: strip(j.description), job_type: typeOf(kinds), work_mode: str(j.jobLocationType) ? "remote" : undefined,
  });
}
const fromLdBlocks = (blocks: LdJob[], url: string) => each<LdJob>(blocks, (b) => { const j = fromLd(b, url); return j.title ? j : null; });

async function jsonld(n: Net, url: string): Promise<{ jobs: SyncedJob[]; company: string | null }> {
  const blocks = ldBlocks(await n.html(url));
  return { jobs: fromLdBlocks(blocks, url), company: str(blocks[0]?.hiringOrganization?.name) || null };
}

/** The JSON array assigned to COMPANY_POSITIONS_DATA, found with indexOf scans (C1), or null. */
function comeetData(html: string): string | null {
  const name = "COMPANY_POSITIONS_DATA";
  const k = html.indexOf(name);
  if (k < 0) return null;
  const eq = /\s*=\s*\[/y;
  eq.lastIndex = k + name.length;
  if (!eq.exec(html)) return null;
  const start = eq.lastIndex - 1;
  const end = html.indexOf("];", start);
  return end < 0 ? null : html.slice(start, end + 1);
}

type ComeetPosition = { uid?: unknown; name?: unknown; location?: { name?: unknown; city?: unknown; country?: unknown } | null; url_comeet_hosted_page?: unknown; url_active_page?: unknown;
  time_updated?: unknown; employment_type?: unknown; workplace_type?: unknown };
async function comeet(n: Net, url: string): Promise<SyncedJob[]> {
  const html = await n.html(url);
  const raw = comeetData(html);
  if (raw) {
    let list: unknown = [];
    try { list = JSON.parse(raw); } catch { throw new Error(`invalid JSON (${hostOf(url)})`); }
    return each<ComeetPosition>(list, (p) => {
      const id = idOf(p.uid);
      return id ? finish({
        external_id: id, title: str(p.name), url: str(p.url_active_page) || str(p.url_comeet_hosted_page) || url,
        location: str(p.location?.name) || [str(p.location?.city), str(p.location?.country)].filter(Boolean).join(", ") || null,
        posted_at: str(p.time_updated) || null, job_type: typeOf(p.employment_type), work_mode: modeOf(p.workplace_type),
      }) : null;
    });
  }
  return fromLdBlocks(ldBlocks(html), url);
}

/** Fetches all open jobs from a careers URL. With israelOnly (default), keeps jobs located in Israel (or with no location). */
export async function fetchCareers(url: string, o: { israelOnly?: boolean; fetcher?: Fetcher; budgetMs?: number } = {}): Promise<FetchResult> {
  const d = detect(url);
  if (!d || !/^https:\/\//i.test(url.trim())) return { ok: false, platform: null, jobs: [], error: "invalid URL" };
  const filter = o.israelOnly !== false;
  const n = new Net(o.fetcher ?? defaultFetcher(), o.budgetMs ?? 60_000);
  try {
    let jobs: SyncedJob[] = [];
    let company: string | null = null;
    let truncated = false;
    switch (d.platform) {
      case "workday": ({ jobs, truncated } = await workday(n, d.host!, d.key, filter)); break;
      case "greenhouse": ({ jobs, company } = await greenhouse(n, d.key)); break;
      case "lever": jobs = await lever(n, d.key); break;
      case "smartrecruiters": ({ jobs, truncated } = await smartrecruiters(n, d.key, filter)); break;
      case "ashby": jobs = await ashby(n, d.key); break;
      case "comeet": jobs = await comeet(n, d.key); break;
      case "jsonld": ({ jobs, company } = await jsonld(n, d.key)); break;
    }
    // C5: a job link that is not http(s) falls back to the careers page (ATS links are otherwise kept exactly as given).
    const page = httpUrl(url) ?? url.trim();
    const seen = new Set<string>();
    jobs = jobs
      .map((j) => ({ ...j, url: httpUrl(j.url) ?? page }))
      .filter((j) => j.title && j.external_id && !seen.has(j.external_id) && seen.add(j.external_id))
      .filter((j) => !filter || inIsrael(j.location));
    if (jobs.length > MAX) truncated = true;
    return { ok: true, platform: d.platform, jobs: jobs.slice(0, MAX), company, truncated };
  } catch (e) {
    return { ok: false, platform: d.platform, jobs: [], error: String((e as Error)?.message ?? e).slice(0, 300) };
  }
}

/** The attributes of one tag's inside, read by a forward-only scan (C1). The first of a repeated attribute wins. */
function tagAttrs(tag: string): Record<string, string> {
  const a: Record<string, string> = {};
  const n = tag.length;
  const ws = (ch: string) => ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f";
  let i = 0;
  while (i < n) {
    while (i < n && (ws(tag[i]) || tag[i] === "/")) i++;
    let j = i;
    while (j < n && !ws(tag[j]) && tag[j] !== "/" && tag[j] !== "=") j++;
    const name = tag.slice(i, j).toLowerCase();
    i = j;
    while (i < n && ws(tag[i])) i++;
    let value = "";
    if (tag[i] === "=") {
      i++;
      while (i < n && ws(tag[i])) i++;
      const q = tag[i];
      if (q === '"' || q === "'") {
        const e = tag.indexOf(q, i + 1);
        value = tag.slice(i + 1, e < 0 ? n : e);
        i = e < 0 ? n : e + 1;
      } else {
        let k = i;
        while (k < n && !ws(tag[k])) k++;
        value = tag.slice(i, k);
        i = k;
      }
    } else if (!name) {
      i++; // a stray character: move on
    }
    if (name && !(name in a)) a[name] = value;
  }
  return a;
}
/** <meta property|name=... content=...> values by lowercase key (first wins), from at most 500 tags of at most 2000 characters (C1). */
function metaTags(html: string): Map<string, string> {
  const out = new Map<string, string>();
  const tag = /<meta\b([^<>]{0,2000})>/gi;
  let count = 0;
  for (let m = tag.exec(html); m && count < 500; m = tag.exec(html), count++) {
    const a = tagAttrs(m[1]);
    const key = (a.property || a.name || "").toLowerCase();
    if (key && a.content && !out.has(key)) out.set(key, a.content);
  }
  return out;
}

const toPreview = (j: SyncedJob, url: string, company: string | null): JobPreview => ({
  title: j.title, company: company ? company.slice(0, 120) : null, location: j.location ? j.location.slice(0, 120) : null,
  description: j.description ? j.description.slice(0, DESC) : null, url,
  ...(j.job_type ? { job_type: j.job_type } : {}), ...(j.work_mode ? { work_mode: j.work_mode } : {}), is_managerial: !!j.is_managerial,
});

/** Reads a single job page (an ATS job link or any site publishing JobPosting data) to prefill "share a job". */
export async function fetchJobFromLink(url: string, o: { fetcher?: Fetcher; budgetMs?: number } = {}): Promise<JobPreview | null> {
  try {
    const d = detect(url);
    if (!d || !/^https:\/\//i.test(url.trim())) return null;
    const n = new Net(o.fetcher ?? defaultFetcher(), o.budgetMs ?? 12_000);
    const u = new URL(url.trim());
    if (d.platform === "greenhouse") {
      const id = u.pathname.match(/jobs\/(\d+)/)?.[1] ?? u.searchParams.get("gh_jid");
      if (id) {
        const j = await n.json<GreenhouseJob | null>(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(d.key)}/jobs/${id}`);
        const job = j && typeof j === "object" ? fromGreenhouse(j) : null;
        return job ? toPreview(job, url, str(j?.company_name) || null) : null;
      }
    }
    if (d.platform === "lever") {
      const id = u.pathname.split("/").filter(Boolean)[1];
      if (id) {
        const j = await n.json<LeverPosting | null>(`https://api.lever.co/v0/postings/${encodeURIComponent(d.key)}/${encodeURIComponent(id)}`);
        const job = j && typeof j === "object" ? fromLever(j) : null;
        return job ? toPreview({ ...job, location: str(j?.categories?.location) || job.location }, url, null) : null;
      }
    }
    if (d.platform === "workday") {
      const tenant = u.host.split(".")[0];
      const path = u.pathname.replace(/^\/[a-z]{2}-[A-Z]{2}/, "").replace(`/${d.key}`, "");
      const j = await n.json<{ jobPostingInfo?: { title?: unknown; jobDescription?: unknown; location?: unknown; jobReqId?: unknown; timeType?: unknown; startDate?: unknown; externalUrl?: unknown } | null; hiringOrganization?: { name?: unknown } | null } | null>(
        `https://${u.host}/wday/cxs/${tenant}/${d.key}${path}`);
      const p = j?.jobPostingInfo;
      if (p && str(p.title)) {
        return toPreview(finish({ external_id: idOf(p.jobReqId) || url, title: str(p.title), url, location: str(p.location) || null, posted_at: str(p.startDate) || null, description: strip(p.jobDescription), job_type: typeOf(p.timeType) }), url, str(j?.hiringOrganization?.name) || null);
      }
      return null;
    }
    const html = await n.html(url);
    const b = ldBlocks(html).find((x) => str(x.title) || str(x.name));
    if (b) return toPreview(fromLd(b, url), url, str(b.hiringOrganization?.name) || null);
    const metas = metaTags(html);
    const meta = (prop: string) => metas.get(prop) || undefined;
    const title = meta("og:title") ?? /<title\b[^<>]{0,200}>([^<]{1,2000})/i.exec(html)?.[1];
    const desc = meta("og:description") ?? meta("description");
    const site = meta("og:site_name");
    return title && strip(title)
      ? toPreview(finish({ external_id: url, title, url, location: null, posted_at: null, description: desc ? strip(desc) : null }), url, site ? strip(site) : null)
      : null;
  } catch {
    return null;
  }
}
