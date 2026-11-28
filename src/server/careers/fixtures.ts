import "server-only";
import fs from "node:fs";
import path from "node:path";
import { assertPublicUrl, type Fetcher, type FetchResponse } from "./safe-fetch";

// Fixture fetcher for tests and e2e (docs/plans/M4.md decision 9): answers from <dir>/index.json, which maps
// "<METHOD> <url>" to an entry { file, status?, contentType?, bodyIncludes? } or a list of them (the first whose
// bodyIncludes is absent or found in the request body wins, e.g. Workday pages by offset). Unknown URLs answer 404.
// Files must resolve inside <dir> (no path traversal). The URL rules of the real fetcher still apply.

export interface FixtureEntry { file?: string; status?: number; contentType?: string; bodyIncludes?: string }
type Index = Record<string, FixtureEntry | FixtureEntry[]>;

/** A relative directory is looked up from INIT_CWD and PWD first (the standalone server chdirs into .next/standalone),
 *  then the current directory. turbopackIgnore keeps the fixtures out of the traced standalone output. */
export function fixtureRoot(dir: string): string {
  if (path.isAbsolute(dir)) return path.resolve(dir);
  const bases = [process.env.INIT_CWD, process.env.PWD, process.cwd()].filter((b): b is string => !!b);
  for (const b of bases) {
    const p = path.resolve(/*turbopackIgnore: true*/ b, dir);
    if (fs.existsSync(path.join(/*turbopackIgnore: true*/ p, "index.json"))) return p;
  }
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), dir);
}

/** The absolute file path for a fixture name, or null when it would leave the fixture directory. */
export function fixturePath(root: string, file: string): string | null {
  const p = path.resolve(/*turbopackIgnore: true*/ root, file);
  return p.startsWith(root + path.sep) ? p : null;
}

export function fixtureFetcher(dir: string): Fetcher {
  const root = fixtureRoot(dir);
  return async (url, init = {}): Promise<FetchResponse> => {
    const u = assertPublicUrl(url);
    const method = init.method ?? "GET";
    let index: Index = {};
    try { index = JSON.parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ root, "index.json"), "utf8")) as Index; } catch { /* no index: everything 404 */ }
    const raw = index[`${method} ${u.toString()}`] ?? index[`${method} ${url}`];
    const list = raw ? (Array.isArray(raw) ? raw : [raw]) : [];
    const hit = list.find((e) => !e.bodyIncludes || (init.body ?? "").includes(e.bodyIncludes));
    if (!hit) return { status: 404, url: u.toString(), headers: {}, text: "" };
    let text = "";
    if (hit.file) {
      const p = fixturePath(root, hit.file);
      if (!p) throw new Error("blocked");
      text = fs.readFileSync(p, "utf8");
    }
    if (init.maxBytes !== undefined && Buffer.byteLength(text) > init.maxBytes) throw new Error("too_large");
    const contentType = hit.contentType ?? (hit.file?.endsWith(".html") ? "text/html; charset=utf-8" : "application/json");
    return { status: hit.status ?? 200, url: u.toString(), headers: { "content-type": contentType }, text };
  };
}
