import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { buildCsp, newNonce, NONCE_HEADER } from "@/lib/csp";
import { indexable } from "@/lib/indexing";
import { PATH_HEADER, safeNext } from "@/server/actions/back";
import { SESSION_COOKIE, SESSION_REFRESH_UNDER, sessionCookieOptions, signSessionToken, verifySessionToken } from "@/server/auth/token";

// Locale prefix and cookie, staging gate, noindex outside production, a fast redirect of anonymous
// visitors away from /app and /admin, the session cookie refresh, and the per-request CSP nonce (lib/csp.ts). Never an authorization decision
// (layouts do that).

const LOCALE_COOKIE = "mb_locale";
const APP_EVENT = /^\/(?:ar|en|he)\/app\/events\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const YEAR = 60 * 60 * 24 * 365;

/* Arabic is the default for every new visitor (product decision 10 Nov 2026); the browser language is not consulted.
   A visitor who picks another language keeps it through the cookie. */
function detectLocale(req: NextRequest): Locale {
  const fromCookie = req.cookies.get(LOCALE_COOKIE)?.value;
  return isLocale(fromCookie) ? fromCookie : defaultLocale;
}

/** Member and admin areas are never indexed, in any environment (docs/plans/M2.md decision 7). */
export function isPrivateArea(pathname: string): boolean {
  const [, first = "", area = ""] = pathname.split("/");
  return isLocale(first) && (area === "app" || area === "admin");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function basicAuthOk(req: NextRequest, expected: string): boolean {
  const header = req.headers.get("authorization") ?? "";
  if (!header.startsWith("Basic ")) return false;
  try {
    return safeEqual(atob(header.slice(6)), expected);
  } catch {
    return false;
  }
}

function route(req: NextRequest, nonce: string): NextResponse {
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/api/") || pathname.startsWith("/auth/")) return NextResponse.next();
  const [, first = "", area = ""] = pathname.split("/");
  if (!isLocale(first)) {
    const locale = detectLocale(req);
    const url = req.nextUrl.clone();
    url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
    url.search = search;
    // The old site's addresses had no language (/about, /our_programs) and Google still lists them (site review,
    // 13 Nov 2026). A visitor without a language cookie always goes to Arabic, so that move is permanent (308) and
    // search engines replace the address. The root and visitors with a language cookie keep the temporary redirect:
    // their destination depends on the cookie, and a browser must not remember it.
    const permanent = pathname !== "/" && !req.cookies.has(LOCALE_COOKIE);
    const res = NextResponse.redirect(url, permanent ? 308 : 307);
    // Browsers keep a 308 for as long as they like; one hour is enough, so a later language choice still takes effect.
    if (permanent) res.headers.set("Cache-Control", "private, max-age=3600");
    res.cookies.set(LOCALE_COOKIE, locale, { path: "/", maxAge: YEAR, sameSite: "lax" });
    return res;
  }
  // A shared member-app event link opened without a session (WhatsApp, LinkedIn and other crawlers, a visitor) goes to
  // the public event page, which has the event's own title, description and photo, and keeps the way back after
  // sign-in (review 16 Nov 2026, SEO-02). Only a plain GET of /<locale>/app/events/<uuid> with no query of its own (a
  // survey link, ?survey=, still goes to sign-in and comes back to the survey); tracking parameters do not count.
  if (area === "app" && req.method === "GET" && !req.cookies.has(SESSION_COOKIE)) {
    const m = APP_EVENT.exec(pathname);
    if (m && [...req.nextUrl.searchParams.keys()].every((k) => /^(utm_\w+|fbclid|gclid|igshid|ref)$/i.test(k))) {
      const url = req.nextUrl.clone();
      url.pathname = `/${first}/events/${m[1]}`;
      // ?from=app: an event the public page cannot show (a closed group's) sends the member to sign-in and back
      url.search = "?from=app";
      return NextResponse.redirect(url, 307);
    }
  }
  // A server action posted after the session ended (A11Y-12) is not redirected here: a redirect answer to a form post
  // reached the page as an unreadable reply and showed the generic error. requireMember answers it with a real
  // navigation to sign-in (?expired=1) that comes back to the page.
  if ((area === "app" || area === "admin") && !req.cookies.has(SESSION_COOKIE) && !req.headers.has("next-action")) {
    const url = req.nextUrl.clone();
    url.pathname = `/${first}/login`;
    url.search = "";
    // R23: come back to the requested page (a scanned check-in QR keeps its code) after sign-in
    const next = safeNext(`${pathname}${search}`, first);
    if (next) url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }
  // Next.js reads the nonce from the request's CSP header and puts it on its own scripts.
  const csp = buildCsp(nonce, process.env.NODE_ENV === "development");
  const h = new Headers(req.headers);
  h.set(NONCE_HEADER, nonce);
  h.set("Content-Security-Policy", csp);
  if (area === "app" || area === "admin") h.set(PATH_HEADER, `${pathname}${search}`);
  const res = NextResponse.next({ request: { headers: h } });
  res.headers.set("Content-Security-Policy", csp);
  if (req.cookies.get(LOCALE_COOKIE)?.value !== first) {
    res.cookies.set(LOCALE_COOKIE, first, { path: "/", maxAge: YEAR, sameSite: "lax" });
  }
  return res;
}

/**
 * Re-signs a valid session cookie once less than SESSION_REFRESH_UNDER remains (same sub and sv, so a revoked
 * session stays revoked: getViewer compares sv with users.session_version on every request).
 */
async function refreshSession(req: NextRequest, res: NextResponse): Promise<void> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return;
  const claims = await verifySessionToken(token);
  if (!claims || claims.exp - Math.floor(Date.now() / 1000) >= SESSION_REFRESH_UNDER) return;
  res.cookies.set(SESSION_COOKIE, await signSessionToken(claims.sub, claims.sv), sessionCookieOptions());
}

export async function proxy(req: NextRequest) {
  const gate = process.env.STAGING_BASIC_AUTH;
  const { pathname } = req.nextUrl;
  // /api/unsubscribe: RFC 8058 one-click posts from mail providers carry no credentials (docs/plans/M4.md decision 13).
  // /api/webhooks/: Meta cannot send basic auth; the route checks X-Hub-Signature-256 itself (docs/plans/M5.md decision 8).
  // /api/e/: the open image and button link of an email are loaded by mail apps, which carry no credentials (PLAN D59).
  if (
    gate && pathname !== "/api/health" && !pathname.startsWith("/api/cron/") && pathname !== "/api/unsubscribe" &&
    !pathname.startsWith("/api/webhooks/") && !pathname.startsWith("/api/e/") && !basicAuthOk(req, gate)
  ) {
    return new NextResponse("Authentication required", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Mashbak staging", charset="UTF-8"' },
    });
  }
  // Malformed percent-encoding (e.g. /app/companies/%E0%A4%A) makes Next's production server fail while decoding
  // route params, before any page code runs (review finding R26): answer 404 here instead of a 500.
  try {
    decodeURIComponent(pathname);
  } catch {
    return new NextResponse("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const res = route(req, newNonce());
  await refreshSession(req, res);
  if (!indexable(req.headers.get("host") ?? req.nextUrl.host) || isPrivateArea(pathname)) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"] };
