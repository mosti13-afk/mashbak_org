import { notFound } from "next/navigation";
import { isLocale } from "@/i18n";
import { repo } from "@/lib/data";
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

export async function GET(_req: Request, ctx: { params: Promise<{ locale: string; id: string }> }): Promise<Response> {
  const { locale, id } = await ctx.params;
  if (!isLocale(locale) || !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await requireAdmin(locale);
  const att = await repo.listAttendees(id);
  const rows = att.filter((a) => a.status !== "cancelled")
    .map((a) => [displayName(a.member, locale), a.member.email, a.status, a.checked_in_at ?? "", a.created_at].map(cell).join(","));
  const body = "﻿" + ["name,email,status,checked_in,registered_at", ...rows].join("\r\n") + "\r\n";
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="registrations-${id}.csv"`,
      "cache-control": "no-store",
    },
  });
}
