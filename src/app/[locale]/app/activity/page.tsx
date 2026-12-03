import { Briefcase, Check, FileText, MessageCircle } from "lucide-react";
import Link from "next/link";
import extra from "@/i18n/messages/member-extra.json";
import guidance from "@/i18n/messages/guidance.json";
import { ConnectionItem, NotificationList, ReferralItem, type ActivityCopy } from "@/components/app/ActivityList";
import { EmptyState, PageTitle, SectionTabs } from "@/components/shell/page";
import { SubmitButton } from "@/components/ui/client";
import { communityDict, fmt, memberDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { displayName, waLink } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { num } from "@/lib/settings";
import { markNotificationsRead } from "@/server/actions/community";
import { memberTitle } from "@/lib/member-titles";
import { waOpening } from "@/lib/wa-opening";

// Activity (A10, M4, M5, decision 18), ported from H/06-source-code/src/app/[locale]/app/activity/page.tsx:
// "Needs you" (incoming pending referral and chat requests), "Sent" (my requests with withdraw, outcome and WhatsApp),
// "Updates" (in-app notifications in the viewer's locale, mark all as read).

export const generateMetadata = memberTitle((l) => shellDict[l].activity);

export default async function Activity({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const M = memberDict[locale];
  const C = communityDict[locale];
  const S = shellDict[locale];
  const v = await requireMember(locale);
  const query = await searchParams;
  const q = sp(query.tab);
  const tab = q === "sent" || q === "updates" ? q : "needs";
  const [refs, cons, notes, settings] = await Promise.all([
    repo.listMyReferrals(v.id), repo.listConnections(v.id), repo.listNotifications(v.id), repo.getSettings(),
  ]);
  const b = `/${locale}/app/activity`;
  const incoming = { refs: refs.filter((r) => r.direction === "incoming" && r.status === "pending"), cons: cons.filter((c) => c.direction === "incoming" && c.status === "pending") };
  const sent = { refs: refs.filter((r) => r.direction === "outgoing"), cons: cons.filter((c) => c.direction === "outgoing") };
  const nIn = incoming.refs.length + incoming.cons.length;
  const unread = notes.filter((n) => !n.read_at).length;
  const list = tab === "sent" ? sent : incoming;
  const back = tab === "sent" ? `${b}?tab=sent` : b;
  const copy: ActivityCopy = { M, C, me: { full_name_ar: v.full_name_ar, full_name_en: v.full_name_en, headline: v.headline, company: v.company } };
  const cooldownDays = num(settings, "CONTACT_REQUEST_COOLDOWN_DAYS", 7);
  // D101: what comes right after a yes. The id in the address only picks one of the viewer's own accepted requests.
  const A = extra[locale].accepted;
  const justCon = cons.find((c) => c.id === sp(query.accepted) && c.direction === "incoming" && c.status === "accepted");
  const justRef = refs.find((r) => r.id === sp(query.referred) && r.direction === "incoming" && r.status === "accepted");

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={S.activity} />
      {justCon && (
        <section className="mb-5 rounded-[20px] bg-mint-soft p-4 sm:p-5" role="status" data-testid="accepted-next">
          <h2 className="flex items-center gap-2 text-[20px] font-bold leading-7 text-navy"><Check className="h-5 w-5 shrink-0 text-forest" aria-hidden />{fmt(A.conTitle, { name: displayName(justCon.other, locale) })}</h2>
          <p className="mt-1 text-[16px] leading-7 text-ink-2">{justCon.phone ? A.conBody : fmt(A.conNoPhone, { name: displayName(justCon.other, locale) })}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {justCon.phone && (
              <a href={waLink(justCon.phone, waOpening(locale, copy.me, justCon.other, false))} target="_blank" rel="noopener noreferrer" data-testid="accepted-wa" className="btn bg-[#25D366] text-navy-deep hover:bg-[#1ebe5a] max-sm:w-full">
                <MessageCircle className="h-4 w-4" aria-hidden />{M.requests.whatsapp}
              </a>
            )}
            <Link href={`/${locale}/app/members/${justCon.other.id}`} className="btn btn-ghost max-sm:w-full">{fmt(A.profile, { name: displayName(justCon.other, locale).split(/\s+/)[0] ?? "" })}</Link>
          </div>
        </section>
      )}
      {justRef && (
        <section className="mb-5 rounded-[20px] bg-mint-soft p-4 sm:p-5" role="status" data-testid="referred-next">
          <h2 className="flex items-center gap-2 text-[20px] font-bold leading-7 text-navy"><Check className="h-5 w-5 shrink-0 text-forest" aria-hidden />{fmt(A.refTitle, { name: displayName(justRef.requester, locale) })}</h2>
          <p className="mt-1 text-[16px] leading-7 text-ink-2">{A.refBody}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href={`/${locale}/app/jobs/${justRef.job.id}`} className="btn btn-outline max-sm:w-full"><Briefcase className="h-4 w-4" aria-hidden /><span className="min-w-0 truncate" dir="auto">{justRef.job.title}</span></Link>
            {(justRef.cv_file || justRef.cv_url) && (
              <a href={`/api/cv/referral/${justRef.id}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline max-sm:w-full"><FileText className="h-4 w-4" aria-hidden />{M.requests.cv}</a>
            )}
          </div>
        </section>
      )}
      <SectionTabs items={[
        { href: b, label: S.needsYou, active: tab === "needs", count: nIn },
        { href: `${b}?tab=sent`, label: S.sent, active: tab === "sent" },
        { href: `${b}?tab=updates`, label: S.updates, active: tab === "updates", count: unread },
      ]} />

      {tab === "updates" ? (
        notes.length === 0 ? <EmptyState title={M.requests.emptyUpdates} text={M.requests.emptyUpdatesSub} face="rest" /> : (
          <>
            {unread > 0 && (
              <form action={markNotificationsRead} className="mb-3 flex justify-end"><input type="hidden" name="locale" value={locale} />
                <SubmitButton className="btn btn-ghost btn-sm max-sm:h-11">{C.activity.markAllRead}</SubmitButton>
              </form>
            )}
            <NotificationList notes={notes} locale={locale} />
          </>
        )
      ) : list.refs.length + list.cons.length === 0 ? (
        <EmptyState title={tab === "needs" ? guidance[locale].hub.noWaiting.t : M.requests.empty} text={tab === "needs" ? guidance[locale].hub.noWaiting.p : guidance[locale].empty.requests}
          action={tab === "sent" ? <Link href={`/${locale}/app/companies`} className="btn btn-secondary">{guidance[locale].empty.findPeople}</Link> : undefined} />
      ) : (
        <ul className="list" data-testid={`activity-${tab}`}>
          {list.refs.map((r) => <ReferralItem key={r.id} r={r} locale={locale} back={back} copy={copy} />)}
          {list.cons.map((c) => <ConnectionItem key={c.id} c={c} locale={locale} back={back} copy={copy} cooldownDays={cooldownDays} />)}
        </ul>
      )}
    </div>
  );
}
