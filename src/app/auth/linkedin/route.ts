import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import { LINKEDIN_COOKIE, LINKEDIN_COOKIE_MAX_AGE, linkedinAuthorizeUrl, linkedinEnabled, linkedinRedirectUri } from "@/server/auth/linkedin";
import { hit } from "@/server/auth/rate-limit";
import { sessionCookieOptions } from "@/server/auth/token";
import { clientIp } from "@/server/request";

// Starts LinkedIn sign-in (docs/plans/M2.md decision 3): state and nonce in a short-lived httpOnly cookie, then
// LinkedIn's authorization page. Without configuration it goes back to the login page.
export async function GET(req: NextRequest) {
  const l = req.nextUrl.searchParams.get("locale") ?? "";
  const locale = isLocale(l) ? l : defaultLocale;
  if (!linkedinEnabled()) redirect(`/${locale}/login`);
  if (!(await hit(`linkedin:ip:${await clientIp()}`, 20, 60 * 60))) redirect(`/${locale}/login?error=rate`);
  const state = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  (await cookies()).set(LINKEDIN_COOKIE, `${state}.${nonce}.${locale}`, { ...sessionCookieOptions(), path: "/auth", maxAge: LINKEDIN_COOKIE_MAX_AGE });
  redirect(linkedinAuthorizeUrl({ state, nonce, redirectUri: linkedinRedirectUri() }));
}
