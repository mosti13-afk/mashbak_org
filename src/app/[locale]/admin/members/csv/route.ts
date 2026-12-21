import { notFound } from "next/navigation";
import { isLocale } from "@/i18n";
import { repo } from "@/lib/data";
import { requireAdmin } from "@/lib/session";

// Members as CSV (site review, 13 Nov 2026: the team needed the developer for any member list). The same filters as
// the Admin members page (q, status, role), so what is on screen is what is exported. UTF-8 with a BOM so Excel shows
// Arabic and Hebrew; cells that start with a formula character are prefixed with ' (CSV injection). Every export is
// written to the audit log with the number of rows and the filters, never the rows themselves.
export const dynamic = "force-dynamic";

const STATUSES = ["active", "suspended", "pending"];
const ROLES = ["member", "admin"];

const cell = (v: unknown) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export async function GET(req: Request, ctx: { params: Promise<{ locale: string }> }): Promise<Response> {
  const { locale } = await ctx.params;
  if (!isLocale(locale)) notFound();
  await requireAdmin(locale);
  const p = new URL(req.url).searchParams;
  const needle = (p.get("q") ?? "").trim().slice(0, 100).toLowerCase();
  const deletion = p.get("status") === "deletion";
  const status = STATUSES.find((s) => s === p.get("status")) ?? "";
  const role = ROLES.find((r) => r === p.get("role")) ?? "";
  const list = (await repo.listAllMembers()).filter((m) =>
    (!needle || [m.full_name_ar, m.full_name_en, m.email, m.company, m.headline].some((s) => s?.toLowerCase().includes(needle))) &&
    (!status || m.status === status) && (!role || m.role === role) && (!deletion || !!m.deletion_requested_at));
  const rows = list.map((m) =>
    [m.full_name_ar, m.full_name_en, m.email, m.phone, m.status, m.role, m.company, m.headline, m.sector, m.sector_2, m.sector_3, m.city, m.years_experience, m.created_at].map(cell).join(","));
  const body = "﻿" + ["name_ar,name_en,email,phone,status,role,company,headline,sector,sector_2,sector_3,city,years_experience,joined_at", ...rows].join("\r\n") + "\r\n";
  await repo.audit("members.export", { rows: list.length, ...(needle ? { q: true } : {}), ...(status || deletion ? { status: status || "deletion" } : {}), ...(role ? { role } : {}) }).catch(() => {});
  return new Response(body, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="mashbak-members-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
