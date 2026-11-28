import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { defaultLocale, isLocale } from "@/i18n/config";
import { requireAdmin } from "@/lib/session";
import { connectCalendar, GCAL_COOKIE } from "@/server/calendar/google";

// Google's answer to the consent page (PLAN D85): checks the state, keeps the access for the calendar account only,
// and goes back to Admin > Events with the result.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const jar = await cookies();
  const [state = "", l = ""] = (jar.get(GCAL_COOKIE)?.value ?? "").split(".");
  jar.delete({ name: GCAL_COOKIE, path: "/api/admin/calendar" });
  const locale = isLocale(l) ? l : defaultLocale;
  const admin = await requireAdmin(locale);
  const q = req.nextUrl.searchParams;
  const got = q.get("state") ?? "";
  const code = q.get("code") ?? "";
  const same = state.length > 0 && got.length === state.length && timingSafeEqual(Buffer.from(got), Buffer.from(state));
  if (!same || !code || code.length > 2048) redirect(`/${locale}/admin/events?calendar=failed`);
  const result = await connectCalendar(code, admin.id);
  redirect(`/${locale}/admin/events?calendar=${result}`);
}
