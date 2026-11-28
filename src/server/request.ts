import "server-only";
import { isIP } from "node:net";
import { headers } from "next/headers";

/** The 8 hextets of a valid IPv6 address (a trailing dotted IPv4 part becomes two hextets). */
function hextets(ip: string): number[] {
  let s = ip.toLowerCase();
  const dotted = s.match(/(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (dotted) {
    const o = dotted[1].split(".").map(Number);
    s = s.slice(0, -dotted[1].length) + `${((o[0] << 8) | o[1]).toString(16)}:${((o[2] << 8) | o[3]).toString(16)}`;
  }
  const [head, tail] = s.split("::");
  const h = head ? head.split(":") : [];
  const t = tail === undefined ? null : tail ? tail.split(":") : [];
  const parts = t === null ? h : [...h, ...Array(8 - h.length - t.length).fill("0"), ...t];
  return parts.map((x) => parseInt(x || "0", 16));
}

/**
 * The rate-limit bucket of a client address: IPv4 as it is, IPv6 by its /64 (one subscriber's network; security review
 * 11 Nov: counting each full IPv6 address let one client rotate through 2^64 of them), an IPv4-mapped IPv6 address as
 * its IPv4 address. Anything else is kept as given.
 */
export function addressBucket(raw: string): string {
  const s = raw.trim();
  const ip = s.replace(/^\[|\]$/g, "").replace(/%.*$/, "");
  const v = isIP(ip);
  if (v === 4) return ip;
  if (v !== 6) return s;
  const x = hextets(ip);
  if (x.slice(0, 5).every((n) => n === 0) && x[5] === 0xffff) return `${x[6] >> 8}.${x[6] & 255}.${x[7] >> 8}.${x[7] & 255}`;
  return `${x.slice(0, 4).map((n) => n.toString(16)).join(":")}::/64`;
}

/** The client for per-IP rate limits: the last X-Forwarded-For entry (Cloud Run appends the real client; earlier
 *  entries are client-controlled), as its addressBucket. */
export async function clientIp(): Promise<string> {
  const last = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return last ? addressBucket(last) : "unknown";
}

/** Route handlers: true when Origin (or Referer) has the same host as the request. */
export function sameOrigin(req: Request): boolean {
  const host = req.headers.get("host");
  const from = req.headers.get("origin") ?? req.headers.get("referer");
  if (!host || !from) return false;
  try { return new URL(from).host === host; } catch { return false; }
}
