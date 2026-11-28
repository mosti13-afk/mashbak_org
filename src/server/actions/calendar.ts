"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales } from "@/i18n/config";
import { requireAdmin } from "@/lib/session";
import { disconnectCalendar } from "@/server/calendar/google";

// Shared calendar invites (PLAN D85): an admin disconnects the Google account. Calendar events already sent stay.
const LocaleField = z.enum(locales).catch(defaultLocale);

export async function disconnectCalendarAction(f: FormData): Promise<void> {
  const locale = LocaleField.parse(String(f.get("locale") ?? ""));
  const v = await requireAdmin(locale);
  await disconnectCalendar(v.id);
  revalidatePath(`/${locale}/admin/events`);
  redirect(`/${locale}/admin/events?calendar=off`);
}
