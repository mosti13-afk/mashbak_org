"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { formInput, uuid } from "@/lib/schemas/shared";
import { requireAdmin } from "@/lib/session";
import { syncCompany } from "@/server/careers/sync";

// Admin "Sync now" (D2; docs/plans/M4.md decision 6), ported from the reference syncCompanyNow: runs the company's
// careers import inside the action (45 s budget), audits company.sync and redirects with the reference flags
// /<l>/admin/companies?at=<slug>&synced=<name>&n=<total>&new=<added>[&err=<message>]#<slug>.

const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(String(f.get("locale") ?? ""));
const IdSchema = z.object({ id: uuid });

export async function syncCompanyNow(f: FormData): Promise<void> {
  const locale = loc(f);
  await requireAdmin(locale);
  const base = `/${locale}/admin/companies`;
  const r = IdSchema.safeParse(formInput(f));
  const c = r.success ? await repo.getCompany(r.data.id) : null;
  if (!c) redirect(`${base}?error=1`);
  const s = await syncCompany(c, { budgetMs: 45_000 });
  await repo.audit("company.sync", { id: c.id, added: s.added, updated: s.updated, closed: s.closed, ok: s.ok, ...(s.error ? { error: s.error.slice(0, 300) } : {}) }).catch(() => {});
  revalidatePath("/", "layout");
  const q = new URLSearchParams({ at: c.slug, synced: c.name, n: String(s.total), new: String(s.added) }); // at: the list opens on this company's page
  if (!s.ok) q.set("err", (s.error ?? "").slice(0, 300));
  redirect(`${base}?${q.toString()}#${c.slug}`);
}
