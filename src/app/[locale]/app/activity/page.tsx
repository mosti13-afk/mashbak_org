import Link from "next/link";
import guidance from "@/i18n/messages/guidance.json";
import { ConnectionItem, NotificationList, ReferralItem, type ActivityCopy } from "@/components/app/ActivityList";
import { EmptyState, PageTitle, SectionTabs } from "@/components/shell/page";
import { SubmitButton } from "@/components/ui/client";
import { communityDict, memberDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { num } from "@/lib/settings";
import { markNotificationsRead } from "@/server/actions/community";
import { memberTitle } from "@/lib/member-titles";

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
  const q = sp((await searchParams).tab);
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

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={S.activity} />
      <SectionTabs items={[
        { href: b, label: S.needsYou, active: tab === "needs", count: nIn },
        { href: `${b}?tab=sent`, label: S.sent, active: tab === "sent" },
        { href: `${b}?tab=updates`, label: S.updates, active: tab === "updates", count: unread },
      ]} />

      {tab === "updates" ? (
        notes.length === 0 ? <EmptyState title={M.requests.empty} /> : (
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
