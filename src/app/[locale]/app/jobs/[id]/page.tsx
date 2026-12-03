import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { localeOf } from "@/lib/member-titles";
import { langOf } from "@/lib/text-lang";
import { CheckCircle2, Clock, ExternalLink, FileText, MessageSquareText, Undo2, Users, XCircle } from "lucide-react";
import guidance from "@/i18n/messages/guidance.json";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReferralBox, type InsiderView } from "@/components/app/ReferralBox";
import { BackLink, EmptyState } from "@/components/shell/page";
import { Avatar, Notice } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/ui/client";
import extra from "@/i18n/messages/member-extra.json";
import jobExtra from "@/i18n/messages/job-page.json";
import { CompanyLogo, companyName, helpedCount } from "@/components/v2";
import { careersDict, fmt, memberDict, opportunitiesDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { displayName, fmtDate, fmtRelative } from "@/lib/format";
import { insiderSignal, rotateInsiders } from "@/lib/insiders";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import type { Insider, ReferralOutcome, ReferralWithRequester } from "@/lib/types";
import { requestReferral, respondReferral, setReferralOutcome, toggleJob, withdrawReferral } from "@/server/actions/jobs";
import { jobDescription } from "@/server/job-description";
import { MashbakniMark } from "@/components/app/MashbakniButton";

/** The job's text, read from the job's own page the first time when the careers list had none (PLAN D91); streamed, so
 *  the rest of the page does not wait for it. */
async function JobText({ j, title, empty, more }: { j: Parameters<typeof jobDescription>[0] & { requirements: string | null }; title: string; empty: string; more: string }) {
  const text = await jobDescription(j);
  // A long text opens on request (no script: a checkbox); a short one is shown whole
  const long = (text?.length ?? 0) + (j.requirements?.length ?? 0) > 900;
  // D116 (UI-16): no text at all, no empty box (the page then goes straight to the people who can help)
  if (!text && !j.requirements) return null;
  return (
    <section className="mt-6 rounded-[20px] border border-line bg-white p-5" data-testid="job-text">
      <h2 className="font-bold text-ink">{title}</h2>
      {text || j.requirements ? (
        <>
          {/* Long texts open on request; the first lines are always there */}
          <div className={long ? "relative mt-3 max-h-[22rem] overflow-hidden has-[:checked]:max-h-none" : "mt-3"}>
            {long && <input id={`more-${j.id}`} type="checkbox" className="peer sr-only" />}
            {text && <p className="whitespace-pre-line break-words text-[16px] leading-7 text-ink-2" dir="auto">{text}</p>}
            {j.requirements && <p className="mt-3 whitespace-pre-line break-words text-[16px] leading-7 text-ink-2" dir="auto">{j.requirements}</p>}
            {long && <label htmlFor={`more-${j.id}`} className="absolute inset-x-0 bottom-0 flex min-h-16 cursor-pointer items-end justify-center bg-gradient-to-t from-white via-white/90 to-transparent pb-1 text-[14px] font-bold text-navy peer-checked:hidden">{more}</label>}
          </div>
        </>
      ) : <p className="mt-2 text-[16px] leading-7 text-ink-2">{empty}</p> /* kept for a text that arrives empty after trimming */}
    </section>
  );
}

// Job detail with insiders (A4, A5, M3, M4 entry point), ported from H/06-source-code/src/app/[locale]/app/jobs/[id]/page.tsx.
// Poster first, then insiders in fair rotation (context = job id); the ReferralBox with the CV choice (Q25 B); my
// request status card (sent, accepted with the note and the outcome, declined, withdrawn); the poster's view lists the
// requests with accept and decline forms and CV links (/api/cv/referral/<id>, A3). "Ask the community" opens a new ask prefilled with the job (M4 decision 1).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OUTCOMES: ReferralOutcome[] = ["interview", "offer", "hired", "no_news", "rejected"];

/** One read of the job per request, shared by the title and the page (A11Y-02: the title is the job and its company) */
const loadJob = cache((id: string, viewerId: string) => (UUID.test(id) ? repo.getJob(id, viewerId) : Promise.resolve(null)));
export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const locale = await localeOf(params);
  const v = await requireMember(locale);
  const j = await loadJob((await params).id, v.id);
  return j ? { title: `${j.title} · ${j.company_ref?.name ?? j.company}` } : notFound();
}

export default async function JobPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const M = memberDict[locale];
  const O = opportunitiesDict[locale];
  const S = shellDict[locale];
  const v = await requireMember(locale);
  const { id } = await params;
  const q = await searchParams;
  if (!UUID.test(id)) notFound();
  const j = await loadJob(id, v.id);
  if (!j) notFound();
  const b = `/${locale}/app`;
  const here = `${b}/jobs/${j.id}`;
  const mine = j.posted_by === v.id;
  const [company, insidersRaw, requests] = await Promise.all([
    j.company_id ? repo.getCompany(j.company_id) : Promise.resolve(null),
    j.company_id ? repo.companyInsiders(j.company_id) : Promise.resolve([] as Insider[]),
    mine ? repo.listReferralsForJob(j.id) : Promise.resolve([] as ReferralWithRequester[]),
  ]);
  const cname = company ? companyName(company, locale) : j.company;
  const poster: Insider | null = j.posted_by && j.posted_by !== v.id && j.poster
    ? (insidersRaw.find((i) => i.id === j.posted_by) ?? { ...j.poster, pending: 0, accepted: 0, answered: 0, total: 0, last_asked: null })
    : null;
  const ordered = [...(poster ? [poster] : []), ...rotateInsiders(insidersRaw, { viewerId: v.id, context: j.id, exclude: poster ? [poster.id] : [] })];
  const stats = ordered.length ? await repo.memberStats(ordered.map((i) => i.id)) : {};
  const views: InsiderView[] = ordered.map((i) => {
    const h = helpedCount(stats[i.id]);
    return { id: i.id, name: displayName(i, locale), headline: i.headline, avatar: i.avatar_url, signal: M.job.signals[insiderSignal(i)], helped: h ? fmt(M.job.helped, { n: h }) : null, tag: poster && i.id === poster.id ? M.job.poster : null };
  });
  const my = j.my_referral;
  // R20: the person the request went to: the chosen insider (from the request itself, not today's rotation), the poster
  // for a request addressed to them, else the neutral fallback (company name, as the reference)
  const askedName = my?.insider ? displayName(my.insider, locale) : my?.to_poster && j.poster ? displayName(j.poster, locale) : cname;
  const apply = j.external_url || j.apply_url;
  const canAsk = !mine && j.is_open && (!my || my.status === "declined" || my.status === "withdrawn") && views.length > 0;
  const hidden = <><input type="hidden" name="locale" value={locale} /><input type="hidden" name="back" value={here} /></>;
  const meta = [j.location || j.city, t.app.jobs.modes[j.work_mode], t.app.jobs.types[j.job_type]].filter(Boolean).join(" · ");
  const error = sp(q.error);
  const errText = error === "duplicate" ? O.referral.errDuplicate : error === "closed" ? O.referral.errClosed
    : error === "invalid" ? O.referral.errInvalid : error === "msg" ? O.referral.errMsg : null;
  const cvHref = (r: { id: string; cv_file?: string | null; cv_url: string | null }) => (r.cv_file || r.cv_url ? `/api/cv/referral/${r.id}` : null);
  const JX = jobExtra[locale];

  return (
    <div>
      <BackLink href={`${b}/jobs`} label={S.jobs} />
      {sp(q.asked) && <Notice>{M.job.sent}</Notice>}
      {sp(q.posted) && <Notice>{M.jobs.posted}</Notice>}
      {sp(q.exists) && <Notice>{careersDict[locale].share.exists}</Notice>}
      {errText && <Notice tone="red">{errText}</Notice>}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-start [&>*]:min-w-0">
        <article>
          <div className="flex items-start gap-4">
            <CompanyLogo c={company ?? { name: j.company, name_ar: null, name_he: null }} size={64} className="rounded-xl" />
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-[20px] font-bold leading-snug text-navy-ink sm:text-[28px]" dir="auto" lang={langOf(j.title)}>{j.title}</h1>
              <p className="mt-1 text-[16px]">
                {company ? <Link href={`${b}/companies/${company.slug}`} className="font-bold text-navy hover:underline">{cname}</Link> : <span className="font-bold" dir="auto">{j.company}</span>}
              </p>
              <p className="t-small" dir="auto">{meta ? `${meta} · ` : ""}{fmtRelative(j.created_at, locale)}</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {j.is_managerial && <span className="badge badge-navy">{M.jobs.managerialTag}</span>}
            {j.source === "careers" && <span className="badge badge-gray">{M.jobs.fromCareers}</span>}
            {j.poster && <span className="badge badge-gray max-w-full truncate">{fmt(M.jobs.postedBy, { name: displayName(j.poster, locale) })}</span>}
            {!j.is_open && <span className="badge badge-red">{M.jobs.closed}</span>}
          </div>
          {/* What to do with the job (PLAN D91, Mostafa 17 Nov 2026: "read about it here, then decide ... go to the
              website or maybe make someone recommend it to me"): a referral from a member inside, Mashbakni, the site */}
          {/* D116 (UI-16): one main action, the others as quiet links beside it (three stacked buttons before) */}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center" data-testid="job-actions">
            {canAsk
              ? <a href="#referral" className="btn btn-primary w-full sm:w-auto"><Users className="h-4 w-4" aria-hidden />{JX.referral}</a>
              : apply && <a href={apply} target="_blank" rel="noopener noreferrer" className="btn btn-primary w-full sm:w-auto"><ExternalLink className="h-4 w-4" aria-hidden />{M.jobs.apply}</a>}
            <div className="flex flex-wrap items-center justify-center gap-x-5 sm:justify-start">
              <Link href={`${b}/mashbakni?q=${encodeURIComponent(JX.ask.replace("{title}", j.title).replace("{company}", cname))}`} className="inline-flex min-h-11 items-center gap-1.5 px-1 text-[14px] font-bold text-navy hover:underline" data-testid="job-ask-mashbakni">
                <MashbakniMark className="h-5 w-5" />{JX.askMashbakni}
              </Link>
              {canAsk && apply && <a href={apply} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 px-1 text-[14px] font-bold text-navy hover:underline"><ExternalLink className="h-4 w-4" aria-hidden />{M.jobs.apply}</a>}
            </div>
          </div>

          <Suspense fallback={<section className="mt-6 rounded-[20px] border border-line bg-white p-5" aria-busy="true"><h2 className="font-bold text-ink">{M.jobs.details}</h2><div className="mt-3 space-y-2" aria-hidden>{[0, 1, 2].map((k) => <span key={k} className="block h-4 rounded bg-sky" />)}</div></section>}>
            <JobText j={{ id: j.id, description: j.description, requirements: j.requirements, external_url: j.external_url ?? null, source: j.source, description_checked_at: j.description_checked_at }} title={M.jobs.details} empty={JX.noText} more={JX.more} />
          </Suspense>

          {mine && (
            <section className="mt-6" data-testid="poster-requests">
              {/* R2: a job an admin closed cannot be reopened by its poster (repo and RLS refuse it too) */}
              {j.closed_by_admin && !j.is_open ? (
                <p className="rounded-xl bg-sky px-4 py-3 text-[14px] leading-6 text-ink-2" data-testid="closed-by-admin">{O.jobs.closedByAdmin}</p>
              ) : (
                <form action={toggleJob}>{hidden}<input type="hidden" name="id" value={j.id} /><input type="hidden" name="open" value={j.is_open ? "0" : "1"} />
                  <SubmitButton className="btn btn-outline">{j.is_open ? M.jobs.close : M.jobs.reopen}</SubmitButton>
                </form>
              )}
              <h2 className="list-label">{M.job.requests}</h2>
              {requests.length ? (
                <div className="list">
                  {requests.map((r) => {
                    const rname = displayName(r.requester, locale);
                    const cv = cvHref(r);
                    const canRespond = r.status === "pending" && (r.insider_id == null || r.insider_id === v.id);
                    return (
                      <div key={r.id} className="space-y-3 p-4" data-referral-id={r.id}>
                        <div className="flex items-center gap-3">
                          <Link href={`${b}/members/${r.requester.id}`}><Avatar src={r.requester.avatar_url} name={rname} size={44} /></Link>
                          <span className="min-w-0 flex-1">
                            <Link href={`${b}/members/${r.requester.id}`} className="row-title block hover:underline">{rname}</Link>
                            <span className="row-sub block">{fmtRelative(r.created_at, locale)}</span>
                          </span>
                          <span className={`badge shrink-0 ${r.status === "accepted" ? "badge-mint" : r.status === "pending" ? "badge-amber" : "badge-gray"}`}>{M.requests[r.status]}</span>
                        </div>
                        <p className="bubble whitespace-pre-line break-words text-[14px] leading-6 text-ink-2" dir="auto">{r.message}</p>
                        {cv && <a href={cv} className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-navy hover:underline" data-testid="cv-link"><FileText className="h-4 w-4" />{M.requests.cv}</a>}
                        {canRespond && (
                          <form action={respondReferral} className="space-y-2">
                            {hidden}<input type="hidden" name="id" value={r.id} />
                            <label className="block"><span className="label">{M.requests.note}</span>
                              <textarea name="note" rows={2} maxLength={1200} placeholder={M.requests.notePh} className="textarea min-h-20" dir="auto" /></label>
                            <div className="flex gap-2">
                              <button name="accept" value="1" className="btn btn-primary flex-1 sm:flex-none">{M.requests.accept}</button>
                              <button name="accept" value="0" className="btn btn-outline flex-1 sm:flex-none">{M.requests.decline}</button>
                            </div>
                          </form>
                        )}
                        {r.insider_note && !canRespond && <p className="text-[14px] text-ink-2" dir="auto">{r.insider_note}</p>}
                      </div>
                    );
                  })}
                </div>
              ) : <EmptyState title={t.app.jobs.noRequests} />}
            </section>
          )}
        </article>

        {!mine && (
          <aside className="lg:sticky lg:top-8">
            {my && (
              <div className="mb-5 rounded-[20px] bg-white p-5 ring-1 ring-line" data-testid="my-request" data-status={my.status}>
                <p className="t-small">{M.job.status} · {fmt(O.referral.sentOn, { date: fmtDate(my.created_at, locale) })}</p>
                <p className="mt-1 flex items-start gap-2 font-bold text-ink">
                  {my.status === "pending" && <><Clock className="mt-0.5 h-5 w-5 shrink-0 text-sand-ink" />{fmt(M.job.waitingFor, { name: askedName })}</>}
                  {my.status === "accepted" && <><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-mint" />{fmt(M.job.acceptedBy, { name: askedName })}</>}
                  {my.status === "declined" && <><XCircle className="mt-0.5 h-5 w-5 shrink-0 text-mist" />{fmt(M.job.declinedBy, { name: askedName })}</>}
                  {my.status === "withdrawn" && <><Undo2 className="mt-0.5 h-5 w-5 shrink-0 text-mist" />{O.referral.withdrawn}</>}
                </p>
                {my.insider_note && <p className="bubble mt-3 whitespace-pre-line break-words text-[14px] leading-6 text-ink-2" dir="auto" data-testid="insider-note">{my.insider_note}</p>}
                {my.status === "pending" && (
                  <div className="mt-3">
                    <ConfirmButton action={withdrawReferral} fields={{ locale, back: here, id: my.id }} label={M.job.withdraw} title={extra[locale].confirm.withdrawTitle}
                      body={extra[locale].confirm.withdrawBody} cancel={extra[locale].confirm.keep} triggerClass="btn btn-ghost btn-sm h-11" confirmClass="btn btn-danger" />
                  </div>
                )}
                {my.status === "accepted" && (
                  <form action={setReferralOutcome} className="mt-4 space-y-2">{hidden}<input type="hidden" name="id" value={my.id} />
                    <label className="block"><span className="label">{M.requests.outcome}</span>
                      <select name="outcome" required defaultValue={my.outcome ?? ""} className="select">
                        <option value="" disabled />
                        {OUTCOMES.map((o) => <option key={o} value={o}>{M.requests.outcomes[o]}</option>)}
                      </select>
                    </label>
                    <span className="hint block">{M.requests.outcomeSub}</span>
                    <SubmitButton className="btn btn-secondary w-full sm:w-auto">{t.common.save}</SubmitButton>
                  </form>
                )}
                {my.status === "declined" && canAsk && <p className="mt-3 text-[14px] font-bold text-navy">{M.job.askAnother}</p>}
              </div>
            )}
            <h2 id="referral" className="mb-4 flex scroll-mt-20 items-center gap-2 px-1 t-h2"><Users className="h-5 w-5 shrink-0 text-mint" aria-hidden /><span className="min-w-0 break-words">{fmt(M.job.insidersTitle, { company: cname })}</span></h2>
            {views.length ? (
              <>
                {canAsk ? (
                  <ReferralBox action={requestReferral} locale={locale} jobId={j.id} insiders={views} cv={{ hasFile: !!v.cv_file, url: v.cv_url ?? null }} restore={!!errText} upload={{ text: guidance[locale].cv.uploadFirst, cta: guidance[locale].cv.open, href: `/${locale}/app/profile/edit/contact` }}
                    copy={{ choose: M.job.choose, message: M.job.message, messagePh: M.job.messagePh, showMore: M.job.showMore, send: t.app.jobs.requestReferral,
                      cvTitle: O.referral.cvTitle, cvFile: O.referral.cvFile, cvLink: O.referral.cvLink, cvNone: O.referral.cvNone, cvLinkLabel: M.job.cv, cvHint: M.job.cvHint }} />
                ) : (
                  <div className="list">{views.slice(0, 5).map((i) => (
                    <Link key={i.id} href={`${b}/members/${i.id}`} className="row">
                      <Avatar src={i.avatar} name={i.name} size={40} />
                      <span className="min-w-0 flex-1"><span className="row-title block">{i.name}</span>{i.headline && <span className="row-sub block" dir="auto">{i.headline}</span>}</span>
                    </Link>
                  ))}</div>
                )}
              </>
            ) : (
              <div className="mt-3 rounded-[20px] border border-dashed border-line bg-white p-5">
                <p className="text-[16px] text-ink-2">{fmt(M.job.none, { company: cname })}</p>
                <p className="t-small">{M.job.noneSub}</p>
                <Link href={`${b}/asks/new?kind=ask&title=${encodeURIComponent(`${j.title} @ ${cname}`.slice(0, 140))}`} className="btn btn-secondary mt-4 max-sm:w-full"><MessageSquareText className="h-4 w-4" aria-hidden />{M.job.askCommunity}</Link>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
