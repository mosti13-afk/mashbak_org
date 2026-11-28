"use server";

import { z } from "zod";
import { defaultLocale, locales } from "@/i18n/config";
import { requireMember } from "@/lib/session";
import { completeTour } from "@/server/onboarding";

// The app tour (PLAN D91): called when the member finishes or skips it, so it does not open by itself again.
export async function finishTour(locale: string): Promise<void> {
  const v = await requireMember(z.enum(locales).catch(defaultLocale).parse(locale));
  if (!v.tour_done_at) await completeTour(v.id);
}
