"use server";

import { revalidatePath } from "next/cache";
import { isBlockedCompany } from "@/lib/blocked-companies";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { AddCompanySchema, JobSchema, OutcomeSchema, ReferralSchema, RespondReferralSchema } from "@/lib/schemas/job";
import { flag, formInput, uuid } from "@/lib/schemas/shared";
import { requireMember } from "@/lib/session";
import type { CvChoice } from "@/lib/types";
import { hit } from "@/server/auth/rate-limit";
import { normalizeJobUrl } from "@/server/careers";
import { syncCompany } from "@/server/careers/sync";
import { withViewer } from "@/server/db";
import { onReferralRequested, onReferralResponded } from "@/server/notify/hooks";
import { backPath, withFlags } from "./back";

// Jobs, referrals and companies (M3 workstream A1, tasks A1.5 and A1.6; M4 workstream A2, tasks A2.5 and A2.6), ported
// from the reference actions (H/06-source-code/src/app/actions.ts lines 241 to 320). Each one: zod parse, requireMember, repo call, hook after the
// write committed (never throws into the flow), revalidate, redirect. `back` is accepted only inside /<locale>/app/.

const LocaleField = z.enum(locales).catch(defaultLocale);
const loc = (f: FormData): Locale => LocaleField.parse(String(f.get("locale") ?? ""));

const back = (f: FormData, locale: Locale, fallback: string) => backPath(f, locale, "app", fallback);
const done = () => revalidatePath("/", "layout");

/** Hooks never throw by contract; this keeps a user flow alive even if one does. */
async function safely(p: Promise<void>) {
  try { await p; } catch (e) { console.error(JSON.stringify({ severity: "ERROR", message: "notify hook failed", error: String(e) })); }
}

/** The open job (any source) whose link is one of these URLs, read as the viewer under RLS. Not exported (see matchCompany). */
async function openJobByUrl(viewerId: string, urls: string[]): Promise<string | null> {
  const { rows } = await withViewer(viewerId, (c) =>
    c.query<{ id: string }>("select id from jobs where external_url = any($1::text[]) and is_open order by created_at limit 1", [[...new Set(urls)]]));
  return rows[0]?.id ?? null;
}

/** A company whose name, Arabic or Hebrew name, or alias equals the text (case-insensitive). Not exported: a "use server" export is callable from clients. */
async function matchCompany(viewerId: string, text: string) {
  const t = text.trim().toLowerCase();
  const list = await repo.listCompanies({ viewerId, q: text.trim() });
  return list.find((c) => c.name.toLowerCase() === t || c.aliases.includes(t) || c.name_ar?.toLowerCase() === t || c.name_he?.toLowerCase() === t) ?? null;
}

// ---------- jobs ----------
export async function createJob(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const r = JobSchema.safeParse(formInput(f));
  if (!r.success) redirect(`/${locale}/app/jobs/new?error=${encodeURIComponent(String(r.error.issues[0]?.path[0] ?? "form"))}`);
  const j = r.data;
  // M4 review C8: one spelling per link (lowercase host, no fragment, no tracking parameters, no trailing slash), saved
  // and looked up; the raw spelling is looked up too, for links saved before normalisation.
  const external = j.external_url ? normalizeJobUrl(j.external_url) : null;
  // Shared from a link (decision 7): the same open job is never posted twice; the member lands on it instead.
  if (j.external_url && external) {
    const existing = await openJobByUrl(v.id, [external, j.external_url]);
    if (existing) redirect(`/${locale}/app/jobs/${existing}?exists=1`);
  }
  // Companies Mashbak does not list (weapons, lib/blocked-companies.ts): their jobs are not shared here either.
  if (isBlockedCompany({ names: [j.company], urls: [j.apply_url, j.external_url] })) redirect(`/${locale}/app/jobs/new?error=blocked`);
  const company = await matchCompany(v.id, j.company);
  // Q27 A: member jobs publish immediately; admins moderate afterwards.
  const id = await repo.createJob(v.id, {
    title: j.title, company: company?.name ?? j.company, company_id: company?.id ?? null, city: j.city, location: j.location,
    job_type: j.job_type, work_mode: j.work_mode, is_managerial: j.is_managerial, description: j.description,
    requirements: j.requirements, apply_url: j.apply_url ?? external, source: j.source, external_url: external,
  });
  done();
  redirect(`/${locale}/app/jobs/${id}?posted=1`);
}

const ToggleSchema = z.object({ id: uuid, open: flag });
export async function toggleJob(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const r = ToggleSchema.safeParse(formInput(f));
  if (!r.success) redirect(back(f, locale, `/${locale}/app/jobs`));
  await repo.setJobOpen(r.data.id, v.id, r.data.open);
  done();
  redirect(back(f, locale, `/${locale}/app/jobs/${r.data.id}`));
}

// ---------- referrals (spec 7.5, decision 4) ----------
export async function requestReferral(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const input = formInput(f);
  const jobPath = uuid.safeParse(input.job_id).success ? `/${locale}/app/jobs/${input.job_id}` : `/${locale}/app/jobs`;
  const r = ReferralSchema.safeParse(input);
  if (!r.success) {
    const field = r.error.issues[0]?.path[0];
    redirect(`${jobPath}?error=${field === "message" ? "msg" : "invalid"}#ask`);
  }
  const { job_id, insider_id, message, cv, cv_url } = r.data;
  const choice: CvChoice = cv === "link" && cv_url ? { kind: "link", url: cv_url } : cv === "file" ? { kind: "file" } : { kind: "none" };
  const { result, id } = await repo.requestReferral({ jobId: job_id, viewerId: v.id, insiderId: insider_id, message, cv: choice });
  if (result !== "ok") redirect(`${jobPath}?error=${result}#ask`);
  // R22: the new id comes from the write itself; no second read that could fail after the referral was saved
  if (id) await safely(onReferralRequested(id));
  done();
  redirect(`${jobPath}?asked=1`);
}

export async function respondReferral(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const to = back(f, locale, `/${locale}/app/activity`);
  const r = RespondReferralSchema.safeParse(formInput(f));
  if (!r.success) redirect(to);
  const ok = await repo.respondReferral(r.data.id, v.id, r.data.accept, r.data.note);
  if (ok) await safely(onReferralResponded(r.data.id));
  done();
  redirect(ok && r.data.accept ? withFlags(`/${locale}/app/activity`, { referred: r.data.id }) : to);
}

const IdSchema = z.object({ id: uuid });
export async function withdrawReferral(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const to = back(f, locale, `/${locale}/app/activity?tab=sent`);
  const r = IdSchema.safeParse(formInput(f));
  if (r.success) await repo.withdrawReferral(r.data.id, v.id);
  done();
  redirect(to);
}

export async function setReferralOutcome(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const to = back(f, locale, `/${locale}/app/activity?tab=sent`);
  const r = OutcomeSchema.safeParse(formInput(f));
  if (r.success) await repo.referralOutcome(r.data.id, v.id, r.data.outcome);
  done();
  redirect(to);
}

// ---------- companies (M2 story) ----------
const FollowSchema = z.object({ company_id: uuid, on: flag });
export async function followCompany(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const r = FollowSchema.safeParse(formInput(f));
  if (r.success) await repo.followCompany(v.id, r.data.company_id, r.data.on);
  done();
  redirect(back(f, locale, `/${locale}/app/companies`));
}

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);

export async function addCompany(f: FormData): Promise<void> {
  const locale = loc(f);
  const v = await requireMember(locale);
  const r = AddCompanySchema.safeParse(formInput(f));
  if (!r.success) redirect(`/${locale}/app/companies?error=${r.error.issues[0]?.path[0] === "careers_url" ? "careers" : "add"}`);
  const { name, website, sector, mine, careers_url } = r.data;
  if (isBlockedCompany({ names: [name], urls: [website, careers_url] })) redirect(`/${locale}/app/companies?error=blocked`);
  let company: { id: string; name: string; slug: string } | null = await matchCompany(v.id, name);
  if (!company) {
    // Decision 6: at most 3 companies with a careers page link per member per 24 h (each one starts an import).
    if (careers_url && v.role !== "admin" && !(await hit(`company:add:${v.id}`, 3, 86400))) redirect(`/${locale}/app/companies?error=rate`);
    // Slugs stay ASCII like the admin form ([a-z0-9-]); Arabic or Hebrew names get a generated one.
    let slug = slugify(name);
    if (slug.length < 2 || (await repo.getCompany(slug))) slug = `${slug || "c"}-${Date.now().toString(36)}`;
    // M4 review default: admin approves member careers links. A member-added careers page is saved with sync off and
    // imports nothing until an admin turns sync on in admin/companies; an admin's own addition imports at once.
    const approved = v.role === "admin";
    const id = await repo.upsertCompany({ slug, name, website, sector, careers_url, aliases: [name.toLowerCase()], location_filter: "israel", sync_enabled: approved }, v.id);
    const created = await repo.getCompany(id);
    // First import inline with a short budget; otherwise the next daily run picks it up. Never breaks the flow.
    if (approved && created?.careers_url) {
      await syncCompany(created, { budgetMs: 15_000 })
        .catch((e) => console.error(JSON.stringify({ severity: "ERROR", message: "member company sync failed", error: String(e) })));
    }
    company = created;
  }
  if (company && mine) await repo.updateProfile(v.id, { company: company.name, company_id: company.id });
  done();
  redirect(company ? `/${locale}/app/companies/${company.slug}` : `/${locale}/app/companies`);
}
