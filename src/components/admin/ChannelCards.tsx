import { CheckCircle2, CircleAlert, FlaskConical, Mail, MessageCircle, CirclePause, ShieldCheck, Smartphone, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import type { AdminDict } from "@/i18n/admin";
import { AI_PROVIDER } from "@/lib/env";
import type { ChannelState } from "@/server/notify";

/* Channel status cards (D3, D8, CL-15; docs/plans/M5.md decision 18), ported from the overview cards of
   H/06-source-code/src/app/[locale]/admin/notifications/page.tsx. Each card shows the real state: on (provider name),
   allowlist (configured, review site), simulated, off; Mashbakni shows on, paused (monthly cap reached), fake (test
   answers) or off. A setup hint follows whenever the channel is not fully on; Mashbakni's names the selected provider
   (AI_PROVIDER, D41): the Anthropic API key, or the Vertex AI project and role. */

export type AiState = "on" | "paused" | "fake" | "off";
type L = AdminDict["notifications"];
type Card = { key: string; icon: ReactNode; label: string; state: ChannelState | AiState; provider: string; hint: string };

export function ChannelCards({ L, st, ai }: { L: L; st: Record<"email" | "whatsapp" | "sms" | "verify", ChannelState>; ai: AiState }) {
  const cls = "h-5 w-5";
  const cards: Card[] = [
    { key: "email", icon: <Mail className={cls} />, label: L.email, state: st.email, provider: "Microsoft 365", hint: L.emailHint },
    { key: "whatsapp", icon: <MessageCircle className={cls} />, label: L.wa, state: st.whatsapp, provider: "Meta", hint: L.waHint },
    { key: "sms", icon: <Smartphone className={cls} />, label: L.sms, state: st.sms, provider: "Twilio", hint: L.smsHint },
    { key: "verify", icon: <CheckCircle2 className={cls} />, label: L.verify, state: st.verify, provider: "Twilio Verify", hint: L.verifyHint },
    { key: "ai", icon: <Sparkles className={cls} />, label: L.ai, state: ai, provider: "Claude", hint: AI_PROVIDER === "anthropic" ? L.aiHintAnthropic : L.aiHint },
  ];
  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0" aria-label={L.overview} data-testid="channel-cards">
      {cards.map((c) => (
        <div key={c.key} className="card p-5" data-testid={`channel-${c.key}`} data-state={c.state}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint-soft text-navy" aria-hidden>{c.icon}</span>
            <p className="min-w-0 flex-1 break-words font-bold">{c.label}</p>
            <StateBadge L={L} state={c.state} provider={c.provider} />
          </div>
          {c.state === "allowlist" && <p className="mt-3 text-xs leading-5 text-ink-2">{L.allowlistHint}</p>}
          {c.state === "simulated" && <p className="mt-3 text-xs leading-5 text-ink-2">{L.simHint}</p>}
          {c.state === "fake" && <p className="mt-3 text-xs leading-5 text-ink-2">{L.fakeHint}</p>}
          {c.state === "paused" && <p className="mt-3 text-xs leading-5 text-ink-2">{L.pausedHint}</p>}
          {c.state !== "on" && c.state !== "paused" && <p className="mt-2 break-words text-xs leading-5 text-ink-2">{c.hint}</p>}
        </div>
      ))}
    </section>
  );
}

function StateBadge({ L, state, provider }: { L: L; state: ChannelState | AiState; provider: string }) {
  const icon = "h-3.5 w-3.5";
  switch (state) {
    case "on": return <span className="badge badge-mint"><CheckCircle2 className={icon} aria-hidden /><span dir="ltr">{provider}</span></span>;
    case "allowlist": return <span className="badge badge-amber"><ShieldCheck className={icon} aria-hidden />{L.allowlist}</span>;
    case "simulated": return <span className="badge badge-amber"><FlaskConical className={icon} aria-hidden />{L.sim}</span>;
    case "fake": return <span className="badge badge-amber"><FlaskConical className={icon} aria-hidden />{L.fake}</span>;
    case "paused": return <span className="badge badge-amber"><CirclePause className={icon} aria-hidden />{L.paused}</span>;
    case "off": return <span className="badge badge-gray"><CircleAlert className={icon} aria-hidden />{L.off}</span>;
    default: {
      const never: never = state; // lesson k: unknown states do not fall through
      throw new Error(`unknown channel state ${String(never)}`);
    }
  }
}
