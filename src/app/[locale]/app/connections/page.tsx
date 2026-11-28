import { ChevronLeft, MessageCircle } from "lucide-react";
import Link from "next/link";
import { BackLink, EmptyState, PageTitle } from "@/components/shell/page";
import { Avatar } from "@/components/ui";
import { memberDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { displayName, waLink } from "@/lib/format";
import { waOpening } from "@/lib/wa-opening";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import type { ConnectionWithPeople } from "@/lib/types";
import type { Locale } from "@/i18n/config";
import { memberTitle } from "@/lib/member-titles";

// My network (A7, M5, Q26), ported from H/06-source-code/src/app/[locale]/app/connections/page.tsx:
// accepted chats with one tap to WhatsApp (only when the other member shares the phone). Pending requests are
// answered in Activity; a row here leads to them.

function Person({ c, locale, href }: { c: ConnectionWithPeople; locale: Locale; href: string }) {
  const name = displayName(c.other, locale);
  return (
    <Link href={href} className="flex min-w-0 flex-1 items-center gap-3">
      <Avatar src={c.other.avatar_url} name={name} size={46} />
      <span className="min-w-0">
        <span className="row-title block truncate">{name}</span>
        <span className="row-sub block truncate" dir="auto">{[c.other.headline, c.other.company].filter(Boolean).join(" · ")}</span>
      </span>
    </Link>
  );
}


export const generateMetadata = memberTitle((l) => shellDict[l].acc.network);

export default async function Connections({ params }: LocaleParams) {
  const { locale, t } = await pageLocale(params);
  const S = shellDict[locale];
  const T = t.app.connections;
  const R = memberDict[locale].requests; // the names of the Activity tabs the two rows lead to
  const v = await requireMember(locale);
  const all = await repo.listConnections(v.id);
  const accepted = all.filter((c) => c.status === "accepted");
  const incoming = all.filter((c) => c.status === "pending" && c.direction === "incoming");
  const outgoing = all.filter((c) => c.status === "pending" && c.direction === "outgoing");
  const b = `/${locale}/app`;
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`${b}/account`} label={S.account} />
      <PageTitle title={S.acc.network} />
      {accepted.length + incoming.length + outgoing.length === 0 ? (
        <EmptyState title={T.empty} action={<Link href={`${b}/members`} className="btn btn-primary">{S.members}</Link>} />
      ) : (
        <>
          {/* Requests waiting for an answer live in Activity (site review, 13 Nov 2026: this page showed them a second
              time, with a second pair of main buttons). One row leads there. */}
          {incoming.length + outgoing.length > 0 && (
            <div className="list mb-4" data-testid="network-pending">
              {incoming.length > 0 && (
                <Link href={`${b}/activity`} className="row">
                  <span className="row-title min-w-0 flex-1">{R.incoming}</span>
                  <span className="dot" dir="ltr">{incoming.length}</span>
                  <ChevronLeft className="h-5 w-5 shrink-0 text-mist rtl:rotate-0 ltr:rotate-180" aria-hidden />
                </Link>
              )}
              {outgoing.length > 0 && (
                <Link href={`${b}/activity?tab=sent`} className="row">
                  <span className="row-title min-w-0 flex-1">{R.sent}</span>
                  <span className="badge badge-amber shrink-0" dir="ltr">{outgoing.length}</span>
                  <ChevronLeft className="h-5 w-5 shrink-0 text-mist rtl:rotate-0 ltr:rotate-180" aria-hidden />
                </Link>
              )}
            </div>
          )}

          <section>
            <h2 className="list-label mt-0">{T.accepted}</h2>
            {accepted.length === 0 ? <p className="px-1 text-[14px] text-ink-2">{T.empty}</p> : (
              <div className="list" data-testid="network-accepted">
                {accepted.map((c) => (
                  <div key={c.id} className="row">
                    <Person c={c} locale={locale} href={`${b}/members/${c.other.id}`} />
                    {c.phone ? (
                      <a href={waLink(c.phone, waOpening(locale, v, c.other, c.direction === "outgoing"))} target="_blank" rel="noopener noreferrer" aria-label={T.whatsapp} data-testid="wa-link"
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#25D366] text-navy-deep hover:bg-[#1ebe5a]"><MessageCircle className="h-5 w-5" aria-hidden /></a>
                    ) : <span className="t-small max-w-[40%] shrink-0 text-end">{T.noPhone}</span>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
