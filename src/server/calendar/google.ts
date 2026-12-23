import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { decodeJwt } from "jose";
import { SITE_URL } from "@/lib/env";
import { withService } from "@/server/db";
import type { CalendarAttendee } from "./rules";

// Google Calendar for the shared invites (PLAN D85). The site acts for one Google account (GCAL_ACCOUNT,
// mashbak@co-impact.org.il) through OAuth: someone who can sign in as that account approves calendar access once
// (Admin > Events), the refresh token is kept encrypted in calendar_auth, and the sync uses short-lived access tokens.
// Enabled only when GCAL_CLIENT_ID and GCAL_CLIENT_SECRET exist (the OAuth client "Mashbak calendar" in mashbak-514315).

const AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
export const GCAL_SCOPE = "https://www.googleapis.com/auth/calendar.events";
export const GCAL_COOKIE = "mb_gcal";

const clientId = () => process.env.GCAL_CLIENT_ID ?? "";
const clientSecret = () => process.env.GCAL_CLIENT_SECRET ?? "";
export const calendarAccount = () => (process.env.GCAL_ACCOUNT || "mashbak@co-impact.org.il").toLowerCase();
export const calendarConfigured = () => Boolean(clientId() && clientSecret() && process.env.SESSION_SECRET);
export const calendarRedirectUri = () => `${SITE_URL.replace(/\/$/, "")}/api/admin/calendar/callback`;

// AES-256-GCM with a key derived from SESSION_SECRET: iv.tag.ciphertext, base64url
const key = () => createHash("sha256").update(`mashbak-gcal:${process.env.SESSION_SECRET ?? ""}`).digest();
export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}
export function unseal(sealed: string): string | null {
  try {
    const [iv, tag, body] = sealed.split(".").map((s) => Buffer.from(s, "base64url"));
    const d = createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(body), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function calendarAuthorizeUrl(state: string): string {
  const u = new URL(AUTHORIZE_URL);
  u.search = new URLSearchParams({
    response_type: "code", client_id: clientId(), redirect_uri: calendarRedirectUri(), scope: `openid email ${GCAL_SCOPE}`,
    access_type: "offline", prompt: "consent", include_granted_scopes: "false", login_hint: calendarAccount(), state,
  }).toString();
  return u.toString();
}

export type ConnectResult = "ok" | "wrong_account" | "no_calendar" | "failed";

/** Exchanges the code; keeps the refresh token only for GCAL_ACCOUNT with the calendar scope granted. */
export async function connectCalendar(code: string, adminId: string, fetchImpl: typeof fetch = fetch): Promise<ConnectResult> {
  try {
    const res = await fetchImpl(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: calendarRedirectUri(), client_id: clientId(), client_secret: clientSecret() }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return "failed";
    const t = (await res.json()) as { refresh_token?: string; id_token?: string; scope?: string };
    // The ID token comes straight from Google's token endpoint over TLS, so its claims are read without a signature check
    const email = typeof t.id_token === "string" ? String(decodeJwt(t.id_token).email ?? "").toLowerCase() : "";
    if (email !== calendarAccount()) return "wrong_account";
    const refresh = t.refresh_token;
    if (!refresh || !String(t.scope ?? "").split(" ").includes(GCAL_SCOPE)) return "no_calendar";
    await withService(async (c) => {
      await c.query(
        `insert into calendar_auth (id, account, refresh_token_enc, connected_by, connected_at, last_error) values (1, $1, $2, $3, now(), null)
         on conflict (id) do update set account = excluded.account, refresh_token_enc = excluded.refresh_token_enc,
           connected_by = excluded.connected_by, connected_at = now(), last_error = null`,
        [email, seal(refresh), adminId],
      );
      // Every upcoming published event with guests gets its calendar event on the next runs
      await c.query("update events set gcal_dirty = true where status = 'published' and ends_at > now()");
      await c.query("insert into audit_log (actor, action, detail) values ($1, 'calendar.connect', $2::jsonb)", [adminId, JSON.stringify({ account: email })]);
    });
    accessCache = null;
    return "ok";
  } catch {
    return "failed";
  }
}

export interface CalendarStatus { configured: boolean; account: string; connected: boolean; connectedAt: string | null; error: string | null; pending: number; failing: number }

export async function calendarStatus(): Promise<CalendarStatus> {
  return withService(async (c) => {
    const a = (await c.query<{ account: string; connected_at: Date; last_error: string | null }>("select account, connected_at, last_error from calendar_auth where id = 1")).rows[0];
    const n = (await c.query<{ pending: number; failing: number }>(
      "select count(*) filter (where gcal_dirty)::int as pending, count(*) filter (where gcal_error is not null)::int as failing from events where ends_at > now()")).rows[0];
    return {
      configured: calendarConfigured(), account: calendarAccount(), connected: !!a, connectedAt: a ? new Date(a.connected_at).toISOString() : null,
      error: a?.last_error ?? null, pending: n.pending, failing: n.failing,
    };
  });
}

export async function disconnectCalendar(adminId: string): Promise<void> {
  await withService(async (c) => {
    await c.query("delete from calendar_auth where id = 1");
    await c.query("insert into audit_log (actor, action, detail) values ($1, 'calendar.disconnect', '{}'::jsonb)", [adminId]);
  });
  accessCache = null;
}

let accessCache: { token: string; expiresAt: number } | null = null;

/** An access token for the connected account, or null (not connected, or access was withdrawn: noted in last_error). */
export async function accessToken(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  if (accessCache && accessCache.expiresAt > Date.now() + 60_000) return accessCache.token;
  if (!calendarConfigured()) return null;
  const row = (await withService((c) => c.query<{ refresh_token_enc: string }>("select refresh_token_enc from calendar_auth where id = 1"))).rows[0];
  const refresh = row ? unseal(row.refresh_token_enc) : null;
  if (!refresh) return null;
  const res = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh, client_id: clientId(), client_secret: clientSecret() }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !body.access_token) {
    const why = `token ${res.status}: ${String(body.error ?? "").slice(0, 80)}`;
    await withService((c) => c.query("update calendar_auth set last_error = $1 where id = 1", [why]));
    return null;
  }
  accessCache = { token: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return accessCache.token;
}

export interface GcalResult { ok: boolean; status: number; id?: string; error?: string }

export type CalendarRead = { ok: true; etag: string | null; attendees: CalendarAttendee[] } | { ok: false; status: number; error: string };

/** The calendar event as Google has it now, with each guest's answer. An event deleted at Google by hand reads as 410. */
export async function readCalendarEvent(eventId: string, fetchImpl: typeof fetch = fetch): Promise<CalendarRead> {
  const token = await accessToken(fetchImpl);
  if (!token) return { ok: false, status: 0, error: "not connected" };
  const res = await fetchImpl(`${API}/${encodeURIComponent(eventId)}`, {
    method: "GET", headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
    return { ok: false, status: res.status, error: `${res.status}: ${String(j.error?.message ?? "").slice(0, 200)}` };
  }
  // An unreadable answer must throw: going on without the guests would reset everyone's answer
  const j = (await res.json()) as { status?: string; etag?: string; attendees?: CalendarAttendee[] };
  if (j.status === "cancelled") return { ok: false, status: 410, error: "410: deleted" };
  return { ok: true, etag: j.etag ?? null, attendees: j.attendees ?? [] };
}

/** One Calendar API call for the primary calendar; sendUpdates=all, so guests get invitations, updates and cancellations.
 *  With an etag the change is refused (412) when the event changed since it was read, e.g. a guest just answered. */
export async function gcal(method: "POST" | "PATCH" | "DELETE", eventId: string | null, body: object | null, etag: string | null = null, fetchImpl: typeof fetch = fetch): Promise<GcalResult> {
  const token = await accessToken(fetchImpl);
  if (!token) return { ok: false, status: 0, error: "not connected" };
  const url = `${API}${eventId ? `/${encodeURIComponent(eventId)}` : ""}?sendUpdates=all`;
  const res = await fetchImpl(url, {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body ? { "content-type": "application/json" } : {}), ...(etag ? { "if-match": etag } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  if (res.ok || (method === "DELETE" && (res.status === 404 || res.status === 410))) {
    const j = method === "DELETE" ? {} : ((await res.json().catch(() => ({}))) as { id?: string });
    return { ok: true, status: res.status, id: (j as { id?: string }).id };
  }
  const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  return { ok: false, status: res.status, error: `${res.status}: ${String(j.error?.message ?? "").slice(0, 200)}` };
}
