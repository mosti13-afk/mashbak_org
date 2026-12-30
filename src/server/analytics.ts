import "server-only";
import { isLocale } from "@/i18n/config";
import { withService } from "@/server/db";

// Cookieless analytics (docs/plans/M2.md decision 5, PLAN D13, Q32). One counter row per day (Asia/Jerusalem), event,
// path, locale, referrer host and device. No IP, cookie, user id or user agent is stored or read beyond the device
// class. Writes go through the owner pool (analytics_daily has no insert policy for the app role).

export type AnalyticsEvent = "page_view" | "application_started" | "application_step2" | "application_step3" | "application_submitted";

const BOT = /bot|crawl|spider|slurp|preview|lighthouse|headless/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRIVATE = new Set(["app", "admin"]);

/** Distinct referrer domains stored per day; later new ones count as "other". */
export const REFERRER_DAILY_CAP = 200;

export const isBot = (ua: string | null | undefined): boolean => !ua?.trim() || BOT.test(ua);
export const deviceOf = (ua: string | null | undefined): "mobile" | "desktop" => (/Mobi|Android|iPhone|iPad/.test(ua ?? "") ? "mobile" : "desktop");

/** Calendar day in Asia/Jerusalem, YYYY-MM-DD. */
export const jerusalemDay = (now = new Date()): string => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(now);

/** Public pages counted under their own path (review R14); any other public path counts as /other. */
const PUBLIC_PAGES = new Set([
  "/", "/about", "/contact", "/application", "/apply", "/policy", "/privacy", "/terms", "/accessibility", "/faq", "/events", "/our_programs",
  "/programs", "/login", "/how-many-clicks", "/snake", "/attending",
]);
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

/**
 * Public path to count, with the locale in its own field: query and hash dropped, trailing slash removed,
 * /events/<uuid> as /events/[id]. Only known public pages keep their path (a program page keeps its slug, checked
 * against programs when recorded); anything else is /other, so a visitor cannot add unbounded rows (review R14).
 * null for member, admin and API paths.
 */
export function normalizePath(raw: string): { path: string; locale: string; slug?: string } | null {
  let p = (raw || "/").split(/[?#]/)[0].trim();
  if (!p.startsWith("/")) {
    try {
      p = new URL(p).pathname;
    } catch {
      return null;
    }
  }
  const parts = p.split("/").filter(Boolean);
  let locale = "";
  if (isLocale(parts[0])) locale = parts.shift()!;
  if (parts[0] === "api" || parts[0] === "auth" || PRIVATE.has(parts[0] ?? "")) return null;
  const path = `/${parts.join("/")}`;
  if (PUBLIC_PAGES.has(path)) return { path, locale };
  if (parts.length === 2 && parts[0] === "events" && UUID.test(parts[1])) return { path: "/events/[id]", locale };
  if (parts.length === 2 && parts[0] === "our_programs" && SLUG.test(parts[1])) return { path, locale, slug: parts[1] };
  return { path: "/other", locale };
}

/** Second-level labels under a country code that are part of the public suffix (co.il, ac.uk, com.au...). */
const SECOND_LEVEL = new Set(["co", "com", "org", "net", "ac", "gov", "edu", "muni", "k12", "ne", "or", "go"]);

/** The registrable domain of a host (news.google.co.il -> google.co.il); IP addresses -> "ip". */
export function registrableDomain(host: string): string {
  if (/^\d+(\.\d+){3}$/.test(host) || host.includes(":")) return "ip";
  const labels = host.split(".").filter(Boolean);
  if (labels.length <= 2) return labels.join(".");
  const tld = labels[labels.length - 1];
  const sld = labels[labels.length - 2];
  const keep = tld.length === 2 && SECOND_LEVEL.has(sld) ? 3 : 2;
  return labels.slice(-keep).join(".");
}

/**
 * The referrer's registrable domain (lowercase; google.com for www.google.com and news.google.com), or "" when absent,
 * unreadable or our own host (review R14: bounded by domain, not by every subdomain or path).
 */
export function referrerHost(referrer: string | null | undefined, ownHost?: string | null): string {
  if (!referrer) return "";
  try {
    const u = new URL(referrer);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    if (ownHost && u.host.toLowerCase() === ownHost.toLowerCase()) return "";
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!/^[a-z0-9.:-]+$/.test(host)) return "other";
    return registrableDomain(host).slice(0, 100);
  } catch {
    return "";
  }
}

/**
 * Never throws. path is the full pathname (with locale); the IP is never read. The bot filter applies when the caller
 * passes a user agent (the beacon route always does); server-side events such as application_submitted may omit it.
 */
export async function recordEvent(e: { event: AnalyticsEvent; path: string; referrer?: string | null; userAgent?: string | null; host?: string | null; now?: Date }): Promise<void> {
  try {
    if (e.userAgent !== undefined && isBot(e.userAgent)) return;
    const n = normalizePath(e.path);
    if (!n) return;
    // A program page counts under its slug only when the program exists; a new referrer domain only while the day
    // has fewer than REFERRER_DAILY_CAP of them (review R14).
    await withService((c) =>
      c.query(
        `insert into analytics_daily (day, event, path, locale, referrer_host, device, views)
         select $1, $2,
                case when $7::text is null or exists (select 1 from programs where slug = $7) then $3 else '/other' end,
                $4,
                case when $5 = '' or exists (select 1 from analytics_daily where day = $1 and referrer_host = $5)
                       or (select count(distinct referrer_host) from analytics_daily where day = $1) < $8 then $5 else 'other' end,
                $6, 1
         on conflict (day, event, path, locale, referrer_host, device) do update set views = analytics_daily.views + 1`,
        [jerusalemDay(e.now), e.event, n.path, n.locale, referrerHost(e.referrer, e.host), deviceOf(e.userAgent), n.slug ?? null, REFERRER_DAILY_CAP],
      ),
    );
  } catch (err) {
    console.error(JSON.stringify({ severity: "ERROR", message: "analytics write failed", error: err instanceof Error ? err.message : String(err) }));
  }
}
