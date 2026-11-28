import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Locale } from "@/i18n/config";
import { SITE_URL } from "@/lib/env";
import { resolvePrefs, type NotifyPrefs } from "@/lib/notify/prefs";
import { withService } from "@/server/db";
import { TEMPLATE_CATEGORY, type TemplateKey } from "./templates";

// Signed one-click unsubscribe links for the optional messages and broadcast email (docs/plans/M4.md decision 13). Token:
// base64url("<member>.<category>") + "." + base64url(first 16 bytes of HMAC-SHA256), keyed with
// HMAC(SESSION_SECRET, "mashbak-unsubscribe-v1"); no expiry. Rotating SESSION_SECRET invalidates old links, which
// then fall back to the notification settings page.
// No expiry on purpose (review D9c): a one-click unsubscribe link in an old digest or broadcast must keep working
// (RFC 8058, mailbox providers); the token only turns an email category off, so a leaked link cannot do more.

export type UnsubCategory = "digest" | "news";
const CATEGORIES: readonly UnsubCategory[] = ["digest", "news"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function key(): Buffer {
  const secret = process.env.SESSION_SECRET ?? "";
  if (!secret) throw new Error("SESSION_SECRET missing");
  return createHmac("sha256", secret).update("mashbak-unsubscribe-v1").digest();
}
const sign = (payload: string) => createHmac("sha256", key()).update(payload).digest().subarray(0, 16);

export function unsubscribeToken(memberId: string, category: UnsubCategory): string {
  const payload = `${memberId}.${category}`;
  return `${Buffer.from(payload).toString("base64url")}.${sign(payload).toString("base64url")}`;
}

/** null when malformed or the signature does not match (timing-safe compare). */
export function readUnsubscribeToken(token: string): { memberId: string; category: UnsubCategory } | null {
  try {
    if (typeof token !== "string" || token.length > 200) return null;
    const parts = token.split(".");
    if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]+$/.test(parts[1])) return null;
    const payload = Buffer.from(parts[0], "base64url").toString("utf8");
    const given = Buffer.from(parts[1], "base64url");
    const expected = sign(payload);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const [memberId, category, extra] = payload.split(".");
    if (extra !== undefined || !UUID.test(memberId ?? "") || !CATEGORIES.includes(category as UnsubCategory)) return null;
    return { memberId: memberId.toLowerCase(), category: category as UnsubCategory };
  } catch {
    return null;
  }
}

/** ${SITE_URL}/${locale}/unsubscribe?t= (the confirmation page). */
export function unsubscribeUrl(memberId: string, category: UnsubCategory, locale: Locale): string {
  return `${SITE_URL.replace(/\/$/, "")}/${locale}/unsubscribe?t=${unsubscribeToken(memberId, category)}`;
}

/** ${SITE_URL}/api/unsubscribe?t= (RFC 8058 one-click endpoint, for the List-Unsubscribe header). */
export function unsubscribeApiUrl(memberId: string, category: UnsubCategory): string {
  return `${SITE_URL.replace(/\/$/, "")}/api/unsubscribe?t=${unsubscribeToken(memberId, category)}`;
}

/** Service pool: writes the resolved preferences with <category>.email = false. true when the member exists. */
export async function applyUnsubscribe(memberId: string, category: UnsubCategory): Promise<boolean> {
  if (!UUID.test(memberId) || !CATEGORIES.includes(category)) return false;
  return withService(async (c) => {
    const row = (await c.query<{ notify_prefs: NotifyPrefs | null }>("select notify_prefs from profiles where id = $1 for update", [memberId])).rows[0];
    if (!row) return false;
    const prefs = resolvePrefs(row.notify_prefs);
    prefs[category].email = false;
    await c.query("update profiles set notify_prefs = $2::jsonb where id = $1", [memberId, JSON.stringify(prefs)]);
    console.log(JSON.stringify({ severity: "INFO", message: `unsubscribed ${category} email`, memberId }));
    return true;
  });
}

/**
 * The unsubscribe category of a template: "digest" for the optional messages (the weekly email, the two request
 * reminders and the monthly note), "news" for announcements; null for every other template (requests, answers,
 * events and account messages carry no unsubscribe link).
 */
export function unsubCategoryOf(template: string | null | undefined): UnsubCategory | null {
  const cat = template ? TEMPLATE_CATEGORY[template as TemplateKey] : undefined;
  return cat === "digest" || cat === "news" ? cat : null;
}
