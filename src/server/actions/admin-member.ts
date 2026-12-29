"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { toE164 } from "@/lib/phone";
import { requireAdmin } from "@/lib/session";
import { editMember } from "@/server/admin/member-detail";

// Admin > Members > one member: correct names, email and phone (PLAN D90, ADM-09). Audited as member.update with the
// names of the fields that changed.

const LocaleField = z.enum(locales).catch(defaultLocale);
const Fields = z.object({
  id: z.string().uuid(),
  full_name_ar: z.string().trim().max(120),
  full_name_en: z.string().trim().max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().trim().max(40),
});

export async function adminEditMember(f: FormData): Promise<void> {
  const locale: Locale = LocaleField.parse(String(f.get("locale") ?? ""));
  const admin = await requireAdmin(locale);
  const r = Fields.safeParse(Object.fromEntries(["id", "full_name_ar", "full_name_en", "email", "phone"].map((k) => [k, String(f.get(k) ?? "")])));
  if (!r.success) {
    const id = z.string().uuid().safeParse(f.get("id"));
    redirect(id.success ? `/${locale}/admin/members/${id.data}?error=1` : `/${locale}/admin/members?error=1`);
  }
  const d = r.data;
  const page = `/${locale}/admin/members/${d.id}`;
  if (!d.full_name_ar && !d.full_name_en) redirect(`${page}?error=1`);
  const phone = d.phone ? toE164(d.phone) : null;
  if (d.phone && !phone) redirect(`${page}?error=phone`);
  const res = await editMember(admin.id, d.id, { full_name_ar: d.full_name_ar, full_name_en: d.full_name_en, email: d.email, phone });
  if (res.result === "not_found") redirect(`/${locale}/admin/members?error=1`);
  if (res.result === "email_taken") redirect(`${page}?error=email`);
  if (res.result === "phone_taken") redirect(`${page}?error=phone_taken`);
  revalidatePath("/", "layout");
  redirect(`${page}?saved=1`);
}
