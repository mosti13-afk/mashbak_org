import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import { requireAdmin } from "@/lib/session";
import { sessionCookieOptions } from "@/server/auth/token";
import { calendarAuthorizeUrl, calendarConfigured, GCAL_COOKIE } from "@/server/calendar/google";

// Shared calendar invites (PLAN D85): an admin starts Google's consent page for the calendar account. The state and
// the locale ride in a short-lived httpOnly cookie on the callback's path.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const l = req.nextUrl.searchParams.get("locale") ?? "";
  const locale = isLocale(l) ? l : defaultLocale;
  await requireAdmin(locale);
  if (!calendarConfigured()) redirect(`/${locale}/admin/events?calendar=setup`);
  const state = randomBytes(32).toString("base64url");
  (await cookies()).set(GCAL_COOKIE, `${state}.${locale}`, { ...sessionCookieOptions(), path: "/api/admin/calendar", maxAge: 10 * 60 });
  redirect(calendarAuthorizeUrl(state));
}
