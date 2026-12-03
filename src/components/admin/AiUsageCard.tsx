import { Sparkles } from "lucide-react";
import type { AdminDict } from "@/i18n/admin";
import type { AiUsageSummary } from "@/lib/types";

/* Mashbakni usage this month (D8, Q21; docs/plans/M5.md decisions 11 and 18): month-to-date cost against the cap, a bar,
   messages today, requests this month, members who used it, and the month's refused and failed calls (flagged line). Costs in USD, Western digits, dir="ltr". */

const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const num = (n: number) => new Intl.NumberFormat("en-US").format(n);

/** flagged: refused and failed AI calls this month (aiStatus), shown so admins can review them. */
export function AiUsageCard({ L, s, flagged }: { L: AdminDict["notifications"]; s: AiUsageSummary | null; flagged?: { refused: number; failed: number } | null }) {
  if (!s) {
    return <section className="card p-5 text-sm text-ink-2" data-testid="ai-usage">{L.aiUnavailable}</section>;
  }
  const pct = s.capUsd > 0 ? Math.min(100, Math.round((s.costUsd / s.capUsd) * 100)) : 100;
  const stats: [string, string, string][] = [["today", L.aiToday, num(s.today)], ["calls", L.aiCalls, num(s.calls)], ["members", L.aiMembers, num(s.members)]];
  return (
    <section className="card p-5" data-testid="ai-usage" aria-labelledby="ai-usage-title">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint-soft text-navy" aria-hidden><Sparkles className="h-5 w-5" /></span>
        <h2 id="ai-usage-title" className="min-w-0 flex-1 font-bold">{L.aiUsage}</h2>
        {s.paused && <span className="badge badge-amber">{L.paused}</span>}
        <span className="text-xs text-ink-2" dir="ltr">{s.month}</span>
      </div>
      <p className="mt-4 text-sm text-ink-2">{L.aiCost}</p>
      <p className="text-xl font-bold text-ink" data-testid="ai-cost">
        {L.aiCostOf.split(/(\{cost\}|\{cap\})/).map((part, i) =>
          part === "{cost}" ? <span key={i} dir="ltr">{usd(s.costUsd)}</span> : part === "{cap}" ? <span key={i} dir="ltr">{usd(s.capUsd)}</span> : part)}
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-haze" role="progressbar" aria-label={L.aiCost} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className={`h-full rounded-full ${s.paused ? "bg-sand-ink" : "bg-mint"}`} style={{ width: `${pct}%` }} />
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2">
        {stats.map(([k, label, value]) => (
          <div key={k} className="min-w-0 rounded-xl bg-sky p-3" data-testid={`ai-${k}`}>
            <dt className="text-xs leading-4 text-ink-2">{label}</dt>
            <dd className="mt-1 text-[20px] font-bold text-ink" dir="ltr" style={{ textAlign: "start" }}>{value}</dd>
          </div>
        ))}
      </dl>
      {flagged && (
        <p className="mt-3 text-xs leading-5 text-ink-2" data-testid="ai-flagged">
          {L.aiFlagged.split(/(\{refused\}|\{failed\})/).map((part, i) =>
            part === "{refused}" ? <b key={i} dir="ltr" className="text-ink">{num(flagged.refused)}</b>
              : part === "{failed}" ? <b key={i} dir="ltr" className="text-ink">{num(flagged.failed)}</b> : part)}
        </p>
      )}
    </section>
  );
}
