import Link from "next/link";
import { StackTable } from "@/components/admin/StackTable";
import { EmptyState } from "@/components/shell/page";
import type { AdminDict } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";
import { fmtDate, fmtTime } from "@/lib/format";
import type { CampaignSummary } from "@/server/notify/campaign";

/* Past WhatsApp sends (PLAN D79, D86): one row per send with its counts from message_log, and how many people wrote
   back (linked to the Conversations tab). Every message is also in the send log (template wa_campaign). */
export function CampaignHistory({ rows, locale, L, inboxHref }: { rows: CampaignSummary[]; locale: Locale; L: AdminDict["notifications"]["campaign"]; inboxHref: string }) {
  const C = L.cols;
  return (
    <section className="space-y-3" data-testid="campaign-history">
      <div>
        <h2 className="font-bold">{L.history}</h2>
        <p className="mt-0.5 text-xs text-ink-2">{L.repliesHint}</p>
      </div>
      <StackTable
        cols={[C.when, C.template, C.total, C.sent, C.delivered, C.read, C.replies, C.failed, C.pending]}
        empty={<EmptyState title={L.historyEmpty} />}
        rows={rows.map((r) => ({
          key: r.batch,
          cells: [
            <time key="w" dateTime={r.created_at} className="whitespace-nowrap text-ink-2">{fmtDate(r.created_at, locale)} {fmtTime(r.created_at, locale)}</time>,
            <code key="t" className="break-all text-xs" dir="ltr">{r.template}</code>,
            <span key="n" dir="ltr">{r.total}{r.simulated ? ` (${r.simulated} sim)` : ""}</span>,
            <span key="s" dir="ltr">{r.sent}</span>,
            <span key="d" dir="ltr">{r.delivered}</span>,
            <span key="r" dir="ltr">{r.read}</span>,
            r.replies ? <Link key="re" href={inboxHref} className="font-bold text-navy underline-offset-2 hover:underline" dir="ltr" data-testid="campaign-replies">{r.replies}</Link> : <span key="re" dir="ltr">0</span>,
            <span key="f" dir="ltr" className={r.failed ? "font-bold text-[#8f1e18]" : undefined}>{r.failed}</span>,
            <span key="p" dir="ltr">{r.pending}</span>,
          ],
        }))}
      />
    </section>
  );
}
