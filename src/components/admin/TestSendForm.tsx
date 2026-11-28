"use client";

import { Mail, MessageCircle, Smartphone } from "lucide-react";
import { useActionState, useState } from "react";
import { Field, Notice } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import type { AdminDict } from "@/i18n/admin";
import { localeMeta, locales, type Locale } from "@/i18n/config";
import { sendTestMessage, type TestMessageState, type TestMessageValues } from "@/server/actions/admin";

/* "Send a test" on every channel (D3, CL-15; docs/plans/M5.md decision 18), ported from the test card of
   H/06-source-code/src/app/[locale]/admin/notifications/page.tsx. The channel radio switches the recipient field between
   an email address (with the template to preview) and a phone number (WhatsApp: the broadcast template; SMS: the short
   text). No confirm dialog: Enter submits the form normally. useActionState keeps what was typed when the server refuses
   (lesson f); each rendered form carries its own nonce, so a double submit sends once (lesson a). */

type Channel = "email" | "whatsapp" | "sms";
const CHANNELS: Channel[] = ["email", "whatsapp", "sms"];
const ICON = { email: Mail, whatsapp: MessageCircle, sms: Smartphone } as const;

type Props = { locale: Locale; L: AdminDict["notifications"]; templates: readonly string[]; email: string; nonce: string };

export function TestSendForm(props: Props) {
  const [state, action] = useActionState(sendTestMessage, {} satisfies TestMessageState);
  return <Fields key={state.n ?? 0} {...props} action={action} state={state} />;
}

function Fields({ locale, L, templates, email, nonce, action, state }: Props & { action: (f: FormData) => void; state: TestMessageState }) {
  const v: TestMessageValues = state.values ?? { channel: "email", to: email, template: templates[0] ?? "", lang: locale };
  const [channel, setChannel] = useState<Channel>(CHANNELS.find((c) => c === v.channel) ?? "email");
  // A refused send remounts the form (key) with a fresh nonce so it can be sent again.
  const [formNonce] = useState(() => (state.n ? crypto.randomUUID() : nonce));
  const [to, setTo] = useState<Record<Channel, string>>({
    email: v.channel === "email" ? v.to : email,
    whatsapp: v.channel === "whatsapp" ? v.to : "",
    sms: v.channel === "sms" ? v.to : "",
  });
  const phone = channel !== "email";
  return (
    <form action={action} className="card space-y-3 p-5" data-testid="test-send">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="nonce" value={formNonce} />
      <h2 className="font-bold">{L.test}</h2>
      {state.result && state.result !== "sent" && state.result !== "simulated" && state.result !== "duplicate" && (
        <div data-testid="test-error"><Notice tone="red">{L.testErrors[state.result]}</Notice></div>
      )}
      {/* UI-05 (16 Nov 2026): a fieldset is min-content wide by default, so the switch pushed out of its card on a
          phone; min-w-0 lets it shrink, and a long channel name wraps instead of being cut */}
      <fieldset className="min-w-0">
        <legend className="label">{L.channel}</legend>
        <div className="flex w-full gap-1 rounded-[14px] bg-haze p-1">
          {CHANNELS.map((c) => {
            const Icon = ICON[c];
            return (
              <label key={c} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] px-1.5 py-1 text-center text-[14px] leading-5 text-ink-2 has-[:checked]:bg-white has-[:checked]:font-bold has-[:checked]:text-navy has-[:checked]:shadow-[0_1px_2px_rgb(6_42_64/0.08)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-navy">
                <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => setChannel(c)} className="sr-only" />
                <Icon className="h-4 w-4 shrink-0 max-sm:hidden" aria-hidden /><span className="min-w-0 break-words">{L.channels[c]}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2 [&>*]:min-w-0">
        {!phone && (
          <Field label={L.template}>
            <select name="template" defaultValue={v.template} className="select" dir="ltr">{templates.map((k) => <option key={k} value={k}>{k}</option>)}</select>
          </Field>
        )}
        <Field label={L.lang}>
          <select name="lang" defaultValue={v.lang} className="select">{locales.map((l) => <option key={l} value={l}>{localeMeta[l].label}</option>)}</select>
        </Field>
      </div>
      {phone ? (
        <Field label={L.testPhone}>
          <input key="phone" name="to" type="tel" inputMode="tel" autoComplete="off" required maxLength={32} value={to[channel]}
            onChange={(e) => setTo((t) => ({ ...t, [channel]: e.target.value }))} placeholder="+972 5X XXX XXXX" className="input" dir="ltr"
            aria-invalid={state.result === "invalid" || undefined} aria-describedby="test-phone-hint" />
          <span id="test-phone-hint" className="mt-1 block text-xs leading-5 text-ink-2">{L.testPhoneHint}</span>
        </Field>
      ) : (
        <Field label={L.testTo}>
          <input key="email" name="to" type="email" inputMode="email" autoComplete="email" required maxLength={254} value={to.email}
            onChange={(e) => setTo((t) => ({ ...t, email: e.target.value }))} className="input" dir="ltr" aria-invalid={state.result === "invalid" || undefined} />
        </Field>
      )}
      <SubmitButton className="btn btn-outline">{L.test}</SubmitButton>
    </form>
  );
}
