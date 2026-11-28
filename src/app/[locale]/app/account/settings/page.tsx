import { Bell, Shield, Trash2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { BackLink, Chevron, PageTitle } from "@/components/shell/page";
import { Notice } from "@/components/ui";
import { Dialog, SubmitButton } from "@/components/ui/client";
import { communityDict, fmt } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { fmtDate } from "@/lib/format";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { cancelAccountDeletion, requestAccountDeletion } from "@/server/actions/account";
import { memberTitle } from "@/lib/member-titles";

// More settings (product decision 10 Nov 2026): the less frequent account controls, one step below the account hub.
// Notification settings (A12), the privacy policy, and the deletion request (Q31) with its confirmation dialog and,
// once made, its dates and "Cancel the request". Moved unchanged from account/page.tsx.

const DAY = 86_400_000;

function LinkRow({ href, icon, label }: { href: string; icon: ReactNode; label: string }) {
  return (
    <Link href={href} className="row">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-sky text-navy" aria-hidden>{icon}</span>
      <span className="min-w-0 flex-1 text-[16px] text-ink">{label}</span>
      <Chevron />
    </Link>
  );
}


export const generateMetadata = memberTitle((l) => shellDict[l].acc.more);

export default async function AccountSettings({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const S = shellDict[locale];
  const D = communityDict[locale].account;
  const A = S.acc;
  const v = await requireMember(locale);
  const deletion = sp((await searchParams).deletion);
  const b = `/${locale}/app`;
  const requestedAt = v.deletion_requested_at ?? null;
  const day = (iso: string) => fmtDate(iso, locale, { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`${b}/account`} label={S.account} />
      <PageTitle title={A.more} />
      {(deletion === "requested" || deletion === "cancelled") && <div role="status" data-testid="deletion-notice"><Notice>{D.notices[deletion]}</Notice></div>}

      <div className="list">
        <LinkRow href={`${b}/account/notifications`} icon={<Bell className="h-[18px] w-[18px]" />} label={A.notifications} />
        <LinkRow href={`/${locale}/policy`} icon={<Shield className="h-[18px] w-[18px]" />} label={A.privacy} />
      </div>

      <section className="mt-8 rounded-[20px] bg-white p-4 ring-1 ring-line sm:p-5" data-testid="deletion">
        <h2 className="flex items-center gap-2 text-[16px] font-bold text-ink"><Trash2 className="h-4 w-4 text-mist" aria-hidden />{D.deletion.title}</h2>
        {requestedAt ? (
          <>
            <p className="mt-2 text-[14px] leading-6 text-ink-2" data-testid="deletion-requested">
              {fmt(D.deletion.requested, { date: day(requestedAt), until: day(new Date(Date.parse(requestedAt) + 30 * DAY).toISOString()) })}
            </p>
            <form action={cancelAccountDeletion} className="mt-3"><input type="hidden" name="locale" value={locale} />
              <SubmitButton className="btn btn-outline w-full sm:w-auto">{D.deletion.cancel}</SubmitButton>
            </form>
          </>
        ) : (
          <>
            <p className="mt-2 text-[14px] leading-6 text-ink-2">{D.deletion.body}</p>
            <div className="mt-3">
              <Dialog trigger={D.deletion.request} triggerClass="btn w-full bg-white text-danger ring-1 ring-line hover:bg-danger-soft sm:w-auto" title={D.deletion.confirmTitle}>
                <p className="text-[16px] leading-7 text-ink-2">{D.deletion.confirmBody}</p>
                <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse sm:justify-start">
                  <form action={requestAccountDeletion}><input type="hidden" name="locale" value={locale} />
                    <SubmitButton className="btn w-full bg-danger text-white hover:bg-danger-deep sm:w-auto">{D.deletion.request}</SubmitButton>
                  </form>
                  <form method="dialog"><button className="btn btn-outline w-full sm:w-auto">{D.deletion.keep}</button></form>
                </div>
              </Dialog>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
