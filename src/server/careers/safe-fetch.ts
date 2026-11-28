import "server-only";
import dns from "node:dns";
import https from "node:https";
import net from "node:net";
import { Readable } from "node:stream";
import zlib from "node:zlib";
import { CAREERS_FIXTURES } from "@/lib/env";
import { fixtureFetcher } from "./fixtures";

// SSRF-safe fetching for admin- and member-entered careers and job URLs (docs/plans/M4.md decision 9): https on port 443
// only, blocked hostnames, connect-time address check against a net.BlockList (defeats DNS rebinding), at most 5
// re-validated redirects, no cookies, gzip and br, size and time caps.

export interface FetchInit { method?: "GET" | "POST"; headers?: Record<string, string>; body?: string; timeoutMs?: number; maxBytes?: number }
export interface FetchResponse { status: number; url: string; headers: Record<string, string>; text: string }
/** Rejects with Error("blocked" | "timeout" | "too_large" | "redirects"). */
export type Fetcher = (url: string, init?: FetchInit) => Promise<FetchResponse>;

export const USER_AGENT = "Mozilla/5.0 (compatible; MashbakJobsBot/1.0; +https://mashbak.org)";
const TIMEOUT_MS = 15_000;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_REDIRECTS = 5;

const blocked = new net.BlockList();
for (const [a, p] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 4], ["240.0.0.0", 4],
  // M4 review C10: 6to4 relay anycast and the documentation ranges
  ["192.88.99.0", 24], ["192.0.2.0", 24], ["198.51.100.0", 24], ["203.0.113.0", 24],
] as const) blocked.addSubnet(a, p, "ipv4");
blocked.addAddress("::", "ipv6");
blocked.addAddress("::1", "ipv6");
for (const [a, p] of [
  ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["64:ff9b::", 96],
  // M4 review C10: ranges that embed or translate to an IPv4 address (6to4, Teredo, SIIT IPv4-translated, local-use NAT64),
  // deprecated site-local, discard-only and documentation. No public careers site is reached through them.
  ["2002::", 16], ["2001::", 32], ["::ffff:0:0:0", 96], ["64:ff9b:1::", 48], ["fec0::", 10], ["100::", 64], ["2001:db8::", 32],
] as const) blocked.addSubnet(a, p, "ipv6");

/** The 8 hextets of an IPv6 address (a trailing dotted IPv4 part becomes two hextets). */
function hextets(ip: string): number[] | null {
  let s = ip.toLowerCase();
  const dotted = s.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (dotted) {
    const o = dotted[1].split(".").map(Number);
    s = s.slice(0, -dotted[1].length) + `${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  const [head, tail] = s.split("::");
  const h = head ? head.split(":") : [];
  const t = tail !== undefined ? (tail ? tail.split(":") : []) : null;
  const parts = t === null ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return parts.length === 8 ? parts.map((x) => parseInt(x || "0", 16)) : null;
}

/** The IPv4 address inside an IPv4-mapped (::ffff:a.b.c.d) or IPv4-compatible (::a.b.c.d) IPv6 address, else null. */
function embeddedV4(ip: string): string | null {
  const x = hextets(ip);
  if (!x || x.slice(0, 5).some((n) => n !== 0) || (x[5] !== 0xffff && x[5] !== 0)) return null;
  if (x[5] === 0 && x[6] === 0) return null; // ::, ::1 and friends are handled by the IPv6 list
  return `${x[6] >> 8}.${x[6] & 255}.${x[7] >> 8}.${x[7] & 255}`;
}

/** true for every address a careers fetch must never reach (private, loopback, link-local, metadata, multicast, reserved) and for anything that is not an IP. */
export function isBlockedAddress(ip: string): boolean {
  const s = ip.trim().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const v = net.isIP(s);
  if (v === 4) return blocked.check(s, "ipv4");
  if (v === 6) {
    if (blocked.check(s, "ipv6")) return true;
    const v4 = embeddedV4(s);
    return v4 ? net.isIP(v4) !== 4 || blocked.check(v4, "ipv4") : false;
  }
  return true;
}

const fail = (code: "blocked" | "timeout" | "too_large" | "redirects") => new Error(code);

/** Scheme, port and hostname rules; throws Error("blocked"). */
export function assertPublicUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(String(raw).trim()); } catch { throw fail("blocked"); }
  if (u.protocol !== "https:" || (u.port !== "" && u.port !== "443") || u.username || u.password) throw fail("blocked");
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host) throw fail("blocked");
  if (net.isIP(host)) { if (isBlockedAddress(host)) throw fail("blocked"); return u; }
  if (host === "localhost" || /\.(internal|local|localhost)$/.test(host) || !host.includes(".")) throw fail("blocked");
  return u;
}

// ---------- transport (injectable for tests) ----------
type Address = { address: string; family: number };
export type Resolve = (host: string) => Promise<Address[]>;
export interface RawResponse { status: number; headers: Record<string, string>; body: AsyncIterable<Buffer | string> }
export type Transport = (u: URL, o: { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal; resolve: Resolve }) => Promise<RawResponse>;

const systemResolve: Resolve = (host) =>
  new Promise((ok, ko) => dns.lookup(host, { all: true, verbatim: true }, (e, a) => (e ? ko(e) : ok(a))));

/** Resolves, then refuses when ANY address is blocked (checked again on every connect, so DNS rebinding gains nothing). */
export function guardedResolve(resolve: Resolve): Resolve {
  return async (host) => {
    const list = net.isIP(host) ? [{ address: host, family: net.isIP(host) }] : await resolve(host);
    if (!list.length || list.some((a) => isBlockedAddress(a.address))) throw fail("blocked");
    return list;
  };
}

const httpsTransport: Transport = (u, o) =>
  new Promise((ok, ko) => {
    const lookup = ((host: string, opts: { all?: boolean }, cb: (e: Error | null, a: string | Address[], f?: number) => void) => {
      o.resolve(host).then((list) => (opts?.all ? cb(null, list) : cb(null, list[0].address, list[0].family)), (e) => cb(e as Error, ""));
    }) as unknown as net.LookupFunction;
    const req = https.request(u, { method: o.method, headers: o.headers, signal: o.signal, lookup, agent: false }, (res) => {
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) headers[k.toLowerCase()] = Array.isArray(v) ? v.join(", ") : String(v);
      ok({ status: res.statusCode ?? 0, headers, body: res });
    });
    req.on("error", ko);
    req.end(o.body);
  });

async function readBody(r: RawResponse, maxBytes: number): Promise<string> {
  const enc = (r.headers["content-encoding"] ?? "").toLowerCase().trim();
  let stream: AsyncIterable<Buffer | string> = r.body;
  if (enc === "gzip" || enc === "x-gzip" || enc === "deflate" || enc === "br") {
    const z = enc === "br" ? zlib.createBrotliDecompress() : enc === "deflate" ? zlib.createInflate() : zlib.createGunzip();
    stream = Readable.from(r.body).pipe(z);
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of stream) {
    const b = typeof c === "string" ? Buffer.from(c) : c;
    size += b.length;
    if (size > maxBytes) {
      (r.body as Partial<Readable>).destroy?.();
      throw fail("too_large");
    }
    chunks.push(b);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** A Fetcher with injectable DNS and transport (tests); the default export below uses the system resolver and node:https. */
export function createSafeFetch(deps: { resolve?: Resolve; transport?: Transport } = {}): Fetcher {
  const resolve = guardedResolve(deps.resolve ?? systemResolve);
  const transport = deps.transport ?? httpsTransport;
  return async (url, init = {}) => {
    const timeoutMs = Math.max(1, init.timeoutMs ?? TIMEOUT_MS);
    const maxBytes = init.maxBytes ?? MAX_BYTES;
    const ac = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ac.abort(); }, timeoutMs);
    let method = init.method ?? "GET";
    let body = init.body;
    let u = assertPublicUrl(url);
    const aborted = new Promise<never>((_, ko) => ac.signal.addEventListener("abort", () => ko(fail("timeout")), { once: true }));
    aborted.catch(() => {});
    try {
      for (let hop = 0; ; hop++) {
        const headers: Record<string, string> = {
          "user-agent": USER_AGENT, accept: "application/json, text/html;q=0.9", "accept-encoding": "gzip, br",
          ...Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])),
        };
        delete headers.cookie;
        delete headers.authorization;
        if (body === undefined) delete headers["content-type"];
        const r = await Promise.race([transport(u, { method, headers, body, signal: ac.signal, resolve }), aborted]);
        const loc = r.headers.location;
        if ([301, 302, 303, 307, 308].includes(r.status) && loc) {
          (r.body as Partial<Readable>).destroy?.();
          if (hop >= MAX_REDIRECTS) throw fail("redirects");
          u = assertPublicUrl(new URL(loc, u).toString());
          if (r.status === 303 || ((r.status === 301 || r.status === 302) && method === "POST")) { method = "GET"; body = undefined; }
          continue;
        }
        const text = await Promise.race([readBody(r, maxBytes), aborted]);
        return { status: r.status, url: u.toString(), headers: r.headers, text };
      }
    } catch (e) {
      if (timedOut) throw fail("timeout");
      throw e;
    } finally {
      clearTimeout(timer);
    }
  };
}

export const safeFetch: Fetcher = createSafeFetch();

/** safeFetch, or the fixture fetcher when CAREERS_FIXTURES is set (test and local only). */
export function fetcher(): Fetcher {
  return CAREERS_FIXTURES ? fixtureFetcher(CAREERS_FIXTURES) : safeFetch;
}
