import "server-only";
import { withService } from "@/server/db";
import { isBot } from "@/server/analytics";

// Email opens and clicks (PLAN D59, db/migrations/0016_email_signal.sql). The routes /api/e/o/<track> (1 px image) and
// /api/e/c/<track> (button link) call these. Only the first open and the first click of a message are kept, as two
// timestamps on its message_log row; no IP address and no user agent is stored. Requests without a user agent and
// from crawlers are not counted. Never throws: the image and the redirect are answered whatever happens here.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function mark(track: string, userAgent: string | null, sql: string): Promise<void> {
  if (!UUID.test(track) || isBot(userAgent)) return;
  try {
    await withService((c) => c.query(sql, [track.toLowerCase()]));
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "email signal write failed", error: e instanceof Error ? e.message : String(e) }));
  }
}

/** First open of a tracked email. */
export const recordOpen = (track: string, userAgent: string | null) =>
  mark(track, userAgent, "update message_log set opened_at = now() where track = $1 and opened_at is null");

/** First click on the button of a tracked email; a click also counts as an open (mail apps that block images). */
export const recordClick = (track: string, userAgent: string | null) =>
  mark(track, userAgent, "update message_log set clicked_at = coalesce(clicked_at, now()), opened_at = coalesce(opened_at, now()) where track = $1 and clicked_at is null");

/**
 * Where a tracked button leads: an internal page path with its locale (/ar/app/jobs), or "/" when the value is not one.
 * Only same-site paths pass, so the click route can never send a reader to another site.
 */
export function clickTarget(p: string | null | undefined): string {
  if (!p || p.length > 300 || p.includes("//") || p.includes("\\") || p.includes("..")) return "/";
  return /^\/(ar|en|he)(\/[A-Za-z0-9\-._~/?=&%#]*)?$/.test(p) ? p : "/";
}
