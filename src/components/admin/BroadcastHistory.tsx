import { StackTable } from "@/components/admin/StackTable";
import { EmptyState } from "@/components/shell/page";
import type { AdminDict } from "@/i18n/admin";
import { fmtA } from "@/i18n/admin";
import type { Locale } from "@/i18n/config";
import { fmtDate, fmtTime } from "@/lib/format";
import type { BroadcastRow } from "@/lib/types";

/* Broadcast history, newest 20 (D12; docs/plans/M4.md decision 11, task A1.4): title, audience, channels, recipients,
   sender, date, status and email progress from message_log by batch. Stacked cards below lg, a table from lg. */
export function BroadcastHistory({ rows, locale, L, audienceLabel }: {
  rows: BroadcastRow[]; locale: Locale; L: AdminDict["notifications"]; audienceLabel: (a: string) => string;
}) {
  const channel = (c: string) => (c === "email" ? L.channels.email : c === "whatsapp" ? L.channels.whatsapp : L.inappShort);
  return (
    <section aria-labelledby="broadcast-history" data-testid="broadcast-history">
      <h2 id="broadcast-history" className="mb-3 font-bold">{L.history}</h2>
      <StackTable
        cols={[L.bTitle, L.audience, L.hChannels, L.hRecipients, L.hBy, L.hDate, L.status]}
        empty={<EmptyState title={L.historyEmpty} />}
        rows={rows.map((r) => {
          const e = r.email;
          const total = e.pending + e.sent + e.simulated + e.failed;
          return {
            key: r.id,
            cells: [
              <div key="t" className="min-w-0">
                <p className="break-words font-bold text-ink" dir="auto">{r.title}</p>
                <p className="mt-0.5 line-clamp-2 break-words text-xs text-ink-2" dir="auto">{r.body}</p>
              </div>,
              <span key="a" className="break-words" dir="auto">{audienceLabel(r.audience)}</span>,
              <span key="c" className="flex flex-wrap gap-1">{(["inapp", ...r.channels.filter((c) => c !== "inapp")]).map((c) => <span key={c} className="badge badge-gray">{channel(c)}</span>)}</span>,
              <span key="n" dir="ltr">{r.recipients}</span>,
              <span key="b" className="break-words" dir="auto">{r.created_by_name ?? "-"}</span>,
              <time key="d" dateTime={r.created_at} className="whitespace-nowrap text-ink-2">{fmtDate(r.created_at, locale, { day: "numeric", month: "short", year: "numeric" })} <span dir="ltr">{fmtTime(r.created_at, locale)}</span></time>,
              <div key="s" className="space-y-1">
                <span className={`badge ${r.status === "enqueued" ? "badge-mint" : "badge-amber"}`}>{L.bStatuses[r.status]}</span>
                {total > 0 && (
                  <p className="text-xs text-ink-2">
                    {fmtA(L.emailProgress, { sent: e.sent + e.simulated, n: total })}
                    {e.failed > 0 && <> · <span className="text-[#8f1e18]">{fmtA(L.emailFailed, { n: e.failed })}</span></>}
                  </p>
                )}
              </div>,
            ],
          };
        })}
      />
    </section>
  );
}
