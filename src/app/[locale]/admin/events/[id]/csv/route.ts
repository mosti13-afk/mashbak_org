import { notFound } from "next/navigation";
import { isLocale } from "@/i18n";
import { repo } from "@/lib/data";
import { eventTables } from "@/lib/data/pg/event-tables";
import { displayName } from "@/lib/format";
import { requireAdmin } from "@/lib/session";

// Registrations as CSV (D4): UTF-8 with a BOM so Excel shows Arabic and Hebrew names. Cells that start with a formula
// character are prefixed with ' (CSV injection).
export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

/** ?by=table: the seated list in table order, for printing (PLAN D127). */
export async function GET(req: Request, ctx: { params: Promise<{ locale: string; id: string }> }): Promise<Response> {
  const { locale, id } = await ctx.params;
  if (!isLocale(locale) || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await requireAdmin(locale);
  const byTable = new URL(req.url).searchParams.get("by") === "table";
  const [att, seating] = await Promise.all([repo.listAttendees(id), eventTables(id)]);
  const tableOf = new Map(seating.guests.map((g) => [g.id, g.table_no]));
  const rows = byTable
    ? att.filter((a) => a.status === "registered" || a.status === "attended")
      .map((a) => ({ no: tableOf.get(a.id) ?? null, name: displayName(a.member, locale) ?? "", company: a.member.company }))
      .sort((a, z) => (a.no ?? Infinity) - (z.no ?? Infinity) || a.name.localeCompare(z.name, locale))
      .map((a) => [a.no ?? "", a.name, a.company].map(cell).join(","))
    : att.filter((a) => a.status !== "cancelled")
      .map((a) => [displayName(a.member, locale), a.member.email, a.status, a.checked_in_at ?? "", a.created_at, tableOf.get(a.id) ?? ""].map(cell).join(","));
  const body = "﻿" + [byTable ? "table,name,company" : "name,email,status,checked_in,registered_at,table", ...rows].join("\r\n") + "\r\n";
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${byTable ? "tables" : "registrations"}-${id}.csv"`,
      "cache-control": "no-store",
    },
  });
}
