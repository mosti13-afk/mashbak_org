"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales } from "@/i18n/config";
import { requireAdmin } from "@/lib/session";
import { enqueueEventStep, setAutoFlow } from "@/server/notify/event-wa";
import { EVENT_STEPS } from "@/server/notify/event-wa-rules";

// Event WhatsApp messages with buttons (PLAN D84): the admin sends one step now, or turns the automatic flow on or off.

const LocaleField = z.enum(locales).catch(defaultLocale);
const StepForm = z.object({
  id: z.uuid(),
  step: z.enum(EVENT_STEPS),
  seats: z.coerce.number().int().min(1).max(200).optional(),
  hours: z.coerce.number().int().min(1).max(168).optional(),
});
const AutoForm = z.object({ id: z.uuid(), on: z.enum(["0", "1"]) });

export async function sendEventStepAction(f: FormData): Promise<void> {
  const locale = LocaleField.parse(String(f.get("locale") ?? ""));
  const v = await requireAdmin(locale);
  const r = StepForm.safeParse({ id: f.get("id"), step: f.get("step"), seats: f.get("seats") || undefined, hours: f.get("hours") || undefined });
  if (!r.success) redirect(`/${locale}/admin/events?error=1`);
  const { id, step, seats, hours } = r.data;
  const res = await enqueueEventStep(id, step, v.id, { limit: step === "seat_offer" ? seats ?? 1 : undefined, deadlineHours: hours });
  revalidatePath(`/${locale}/admin/events/${id}`);
  redirect(`/${locale}/admin/events/${id}?tab=attendance&wa=${res.queued + res.simulated}`);
}

export async function autoFlowAction(f: FormData): Promise<void> {
  const locale = LocaleField.parse(String(f.get("locale") ?? ""));
  const v = await requireAdmin(locale);
  const r = AutoForm.safeParse({ id: f.get("id"), on: f.get("on") });
  if (!r.success) redirect(`/${locale}/admin/events?error=1`);
  await setAutoFlow(r.data.id, r.data.on === "1", v.id);
  revalidatePath(`/${locale}/admin/events/${r.data.id}`);
  redirect(`/${locale}/admin/events/${r.data.id}?tab=attendance&saved=1`);
}
