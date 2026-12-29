"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { defaultLocale, isLocale, type Locale } from "@/i18n/config";
import { repo } from "@/lib/data";
import { isApprovedKey } from "@/lib/dropdowns";
import { formObject, ReviewApplicationSchema } from "@/lib/schemas/admin";
import { ApplicationSchema, applicationFromForm, toApplicationInput } from "@/lib/schemas/application";
import { requireAdmin } from "@/lib/session";
import { recordEvent } from "@/server/analytics";
import { canSignInAsMember } from "@/server/auth/gate";
import { hit } from "@/server/auth/rate-limit";
import { safeAreaPath } from "@/server/actions/back";
import { onApplicationReviewed, onApplicationSubmitted } from "@/server/notify/hooks";
import { clientIp } from "@/server/request";

// Joining (docs/plans/M2.md tasks A2.2 and A2.3), ported from H/06-source-code/src/app/actions.ts
// submitApplication and reviewApplication.

const loc = (f: FormData): Locale => {
  const l = String(f.get("locale") ?? "");
  return isLocale(l) ? l : defaultLocale;
};

// Abuse controls (decision 8)
// 28 Nov 2026: 200 an hour per address (was 5). People who decide to join at one event share the venue's address; the
// per-email limit, the honeypot and the day cap on mail below still hold.
const LIMIT_IP = { hits: 200, windowSec: 60 * 60 };
const LIMIT_EMAIL = { hits: 3, windowSec: 24 * 60 * 60 };
/** Security review 11 Nov: per-IP limits do not hold back a client with many addresses, so the mail an application
 *  sends (to the typed address and to each admin) has an overall day cap; past it the application is still stored and
 *  admins see it in the admin area. Same idea as the contact auto-reply cap (review R12). */
// 28 Nov 2026: 2,000 (was 200). The 500 existing members all apply through this form, most of them on launch day, and
// the 201st would have had no confirmation while the page says one was sent. Admin alerts no longer count for much here:
// they go out at most once an hour (notify/hooks.ts).
const MAIL_DAILY = { hits: 2000, windowSec: 24 * 60 * 60 };
/** Free-text lists whose new values become suggestions for admins (bug report #7); at most these 3 per submission. */
const SUGGEST = [["CITY", "city"], ["ORGANIZATION", "company"], ["WORK_SECTOR", "sector"], ["WORK_SECTOR", "sector_2"], ["WORK_SECTOR", "sector_3"]] as const;

/** Application form (P7, V3, CL-5). Redirects to ?ok=1 or ?error=1|age|dup|member|phone|rate. */
export async function submitApplication(f: FormData) {
  const locale = loc(f);
  // PLAN D122: an application from the conference card keeps ?for=conference on the way back, so a corrected form
  // still carries it
  const page = `/${locale}/application`;
  const p = f.get("came_for") === "conference" ? `${page}?for=conference&` : `${page}?`;
  // Honeypot: bots fill hidden fields; they see the success page and nothing is stored
  if (String(f.get("website") ?? "").trim()) redirect(`${p}ok=1`);
  if (!(await hit(`apply:ip:${await clientIp()}`, LIMIT_IP.hits, LIMIT_IP.windowSec))) redirect(`${p}error=rate`);

  const parsed = ApplicationSchema.safeParse(applicationFromForm(f));
  if (!parsed.success) {
    if (parsed.error.issues.some((i) => i.path[0] === "date_of_birth" && i.message === "under_18")) redirect(`${p}error=age`);
    // Paths only: the values are personal data
    console.warn(JSON.stringify({ severity: "WARNING", message: "application invalid", paths: parsed.error.issues.map((i) => i.path.join(".")) }));
    redirect(`${p}error=1`);
  }
  const a = parsed.data;
  if (!(await hit(`apply:email:${a.email}`, LIMIT_EMAIL.hits, LIMIT_EMAIL.windowSec))) redirect(`${p}error=rate`);

  const lists = await repo.listDropdowns().catch(() => []);
  const input = toApplicationInput(a, locale);
  // Only an approved REFERRAL_SOURCE key is kept (the select offers nothing else)
  if (!isApprovedKey(lists, "REFERRAL_SOURCE", input.referral_source)) input.referral_source = null;

  let created: "ok" | "duplicate" | "phone";
  try {
    created = await repo.createApplication(input);
  } catch (e) {
    // Code and constraint only: the error detail can carry the applicant's personal data (review R16, R19).
    const err = e as { code?: string; constraint?: string };
    console.error(JSON.stringify({ severity: "ERROR", message: "createApplication failed", code: err?.code ?? null, constraint: err?.constraint ?? null }));
    redirect(`${p}error=1`);
  }
  // Decision 9 counts an existing profile as a duplicate too: an active member, and since D115 an accepted applicant who
  // has not signed in yet, is pointed to sign-in, while a pending application (or a pending or suspended profile) keeps
  // the "under review" message, also when the lookup fails.
  if (created === "duplicate") redirect(`${p}error=${(await canSignInAsMember(a.email).catch(() => false)) ? "member" : "dup"}`);
  if (created === "phone") redirect(`${p}error=phone`);

  const known = new Set(lists.map((d) => `${d.type}:${d.key}`));
  for (const [type, field] of SUGGEST) {
    const v = input[field];
    if (v && !known.has(`${type}:${v}`)) await repo.suggestDropdown(type, v).catch(() => undefined);
  }
  await recordEvent({ event: "application_submitted", path: page });
  // PLAN D123: an email or phone on the admins' auto-accept list is accepted at once and gets the usual welcome instead
  // of the "received" confirmation. Only the person who applied learns it, on their own confirmation page. A failure here
  // leaves the application pending for an admin, as before.
  const accepted = await repo.autoApproveListed(input.email).catch((e) => {
    console.error(JSON.stringify({ severity: "ERROR", message: "autoApproveListed failed", code: (e as { code?: string })?.code ?? null }));
    return null;
  });
  if (accepted) {
    if (await hit("apply:mail:all", MAIL_DAILY.hits, MAIL_DAILY.windowSec).catch(() => true)) await onApplicationReviewed(accepted.app, "approved", null);
    else console.error(JSON.stringify({ severity: "ERROR", message: "application mail day cap reached", cap: MAIL_DAILY.hits }));
    // Only an email entry says so on the page: a phone match shows the usual page (the welcome still goes out), so the
    // page never tells a visitor that a phone number is on the list
    redirect(`${page}?ok=${accepted.byEmail ? "accepted" : "1"}`);
  }
  // The application is stored: a counter error must not turn that into an error page (the mail then goes out)
  if (await hit("apply:mail:all", MAIL_DAILY.hits, MAIL_DAILY.windowSec).catch(() => true)) await onApplicationSubmitted(input);
  else console.error(JSON.stringify({ severity: "ERROR", message: "application mail day cap reached", cap: MAIL_DAILY.hits }));
  redirect(`${p}ok=1`);
}

/**
 * Admin review (D2): approve, reject or move back to pending; notifies the applicant unless "do not notify" (an
 * approval at once, a rejection one day later, PLAN D110), and only
 * when this call changed the status (a double click notifies once, review R17). Moving an application back to pending
 * while the email has another pending one redirects with ?error=dup.
 */
export async function reviewApplication(f: FormData) {
  const locale = loc(f);
  await requireAdmin(locale);
  const list = `/${locale}/admin/applications`;
  const parsed = ReviewApplicationSchema.safeParse(formObject(f));
  if (!parsed.success) redirect(list);
  const { id, status, note, reject_reason, silent } = parsed.data;
  // Back to the list the admin came from: only the applications page (with its query), checked after normalisation
  // by the shared validator (security review 11 Nov: a dot-segment path left the admin area)
  const asked = safeAreaPath(parsed.data.redirect, locale, ["admin"]);
  const back = asked && (asked === list || asked.startsWith(`${list}?`)) ? asked : list;
  const r = await repo.reviewApplication(id, status, note, reject_reason, !silent);
  if (r.result === "duplicate") redirect(`${back}${back.includes("?") ? "&" : "?"}error=dup`);
  // The welcome goes out at once. A rejection waits a day (PLAN D110): the repository set the time it is due, and the
  // reminders job sends it (sendDueRejections), unless the decision changes before then.
  if (r.result === "ok" && r.changed && status === "approved" && !silent) await onApplicationReviewed(r.app, status, null);
  revalidatePath("/", "layout");
  // Tell the admin it worked (product review 11 Nov 2026: the row just left the list without a word)
  redirect(r.result === "ok" && status !== "pending" ? `${back}${back.includes("?") ? "&" : "?"}done=${status}` : back);
}
