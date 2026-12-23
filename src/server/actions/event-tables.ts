"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales } from "@/i18n/config";
import { assignTables, lockSeat, moveSeat, resizeTable, seatAtDoor, showTables } from "@/lib/data/pg/event-tables";
import { CheckinSchema } from "@/lib/schemas/admin-ops";
import { MAX_SEATS, MAX_TABLES } from "@/lib/tables";
import { requireAdmin, requireMember } from "@/lib/session";

// Table numbers at an event (PLAN D127). Spreading and showing are form posts that come back to the tab; moving, locking
// and resizing answer with data, so the admin stays at the table they were looking at.

const LocaleField = z.enum(locales).catch(defaultLocale);
const Id = z.uuid();
const Seats = z.coerce.number().int().min(1).max(MAX_SEATS);
const Count = z.coerce.number().int().min(1).max(MAX_TABLES);

async function adminEvent(f: FormData) {
  const locale = LocaleField.parse(String(f.get("locale") ?? ""));
  await requireAdmin(locale);
  const id = Id.safeParse(f.get("id"));
  if (!id.success) redirect(`/${locale}/admin/events?error=1`);
  return { id: id.data, back: `/${locale}/admin/events/${id.data}?tab=tables` };
}

export async function assignTablesAction(f: FormData): Promise<void> {
  const { id, back } = await adminEvent(f);
  const mode = z.enum(["new", "again", "rest"]).safeParse(f.get("mode"));
  const seats = Seats.safeParse(f.get("seats"));
  const count = f.get("count") ? Count.safeParse(f.get("count")) : null;
  if (!mode.success || (mode.data === "new" && (!seats.success || count?.success === false))) redirect(`${back}&t=error`);
  const r = await assignTables(id, mode.data === "new" ? { mode: "new", seats: seats.data!, count: count?.data ?? null } : { mode: mode.data })
    .catch(() => ({ ok: false, seated: 0, left: 0 }));
  revalidatePath("/", "layout");
  redirect(r.ok ? `${back}&seated=${r.seated}` : `${back}&t=error`);
}

export async function showTablesAction(f: FormData): Promise<void> {
  const { id, back } = await adminEvent(f);
  const ok = await showTables(id, f.get("on") === "1");
  revalidatePath("/", "layout");
  redirect(ok ? back : `${back}&t=error`);
}

const Change = z.discriminatedUnion("do", [
  z.object({ do: z.literal("move"), reg: z.uuid(), to: z.number().int().min(1).max(MAX_TABLES).nullable() }),
  z.object({ do: z.literal("lock"), reg: z.uuid(), on: z.boolean() }),
  z.object({ do: z.literal("resize"), no: z.number().int().min(1).max(MAX_TABLES), seats: z.number().int().min(0).max(MAX_SEATS) }),
]);
export type TableChange = z.infer<typeof Change>;

/** One change to one person or one table. */
export async function changeTable(input: { locale: string; eventId: string; change: TableChange }): Promise<"ok" | "full" | "taken" | "error"> {
  await requireAdmin(LocaleField.parse(input?.locale));
  const id = Id.safeParse(input.eventId);
  const c = Change.safeParse(input.change);
  if (!id.success || !c.success) return "error";
  const d = c.data;
  const r = d.do === "move" ? await moveSeat(id.data, d.reg, d.to)
    : d.do === "lock" ? ((await lockSeat(id.data, d.reg, d.on)) ? "ok" : "not_found")
    : await resizeTable(id.data, d.no, d.seats);
  revalidatePath("/", "layout");
  return r === "not_found" ? "error" : r;
}

/** Someone at the door without a table gets a free place. The database admits an admin or this event's door helpers. */
export async function giveTable(input: { locale: string; eventId: string; reg?: string; code?: string }): Promise<{ no: number } | { no: null; full: boolean }> {
  await requireMember(LocaleField.parse(input?.locale));
  const id = Id.safeParse(input.eventId);
  const reg = Id.safeParse(input.reg);
  const code = CheckinSchema.safeParse({ event_id: input.eventId, code: input.code });
  if (!id.success || (!reg.success && !code.success)) return { no: null, full: false };
  const n = await seatAtDoor(id.data, reg.success ? { reg: reg.data } : { code: code.data!.code });
  return n ? { no: n } : { no: null, full: n === 0 };
}
