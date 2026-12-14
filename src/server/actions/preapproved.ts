"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { parsePreapproved } from "@/lib/preapproved";
import { requireAdmin } from "@/lib/session";
import { onApplicationReviewed } from "@/server/notify/hooks";

// Auto-accept list (PLAN D123, Mostafa 14 Dec 2026): admins paste the emails and phones of people they invite; an
// application from one of them is accepted at once (server/actions/apply.ts, migration 0054). Admins only.

const loc = (f: FormData): Locale => {
  const l = String(f.get("locale") ?? "");
  return isLocale(l) ? l : defaultLocale;
};
const AddSchema = z.object({
  list: z.string().max(40_000),
  note: z.string().trim().max(200).optional().transform((v) => v || null),
});

/** Adds the pasted contacts. Redirects with ?added=<new>&invalid=<unreadable lines>&accepted=<pending applications accepted now>. */
export async function addPreapproved(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const page = `/${locale}/admin/applications/auto-accept`;
  const r = AddSchema.safeParse({ list: String(f.get("list") ?? ""), note: f.get("note") ?? undefined });
  if (!r.success) redirect(`${page}?error=1`);
  const { entries, invalid } = parsePreapproved(r.data.list);
  const added = await repo.addPreapproved(entries, r.data.note);
  // Pending applications that already match are accepted now, each with the usual welcome (once: it is no longer pending)
  const accepted = await repo.approveListedPending();
  for (const app of accepted) {
    // Code only: the error detail can carry the applicant's personal data (as in apply.ts)
    await onApplicationReviewed(app, "approved", null).catch((e) =>
      console.error(JSON.stringify({ severity: "ERROR", message: "preapproved welcome failed", code: (e as { code?: string })?.code ?? null })));
  }
  if (accepted.length) revalidatePath("/", "layout");
  redirect(`${page}?added=${added}&invalid=${invalid}&accepted=${accepted.length}`);
}

export async function removePreapproved(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const id = z.uuid().safeParse(f.get("id"));
  if (id.success) await repo.removePreapproved(id.data);
  redirect(`/${locale}/admin/applications/auto-accept`);
}
