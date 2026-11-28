"use client";

import clsx from "clsx";
import { BadgeCheck } from "lucide-react";
import { useActionState, useState } from "react";
import { Notice } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import type { Locale } from "@/i18n/config";
import type { ChannelsDict, CommunityDict } from "@/i18n/member";
import { cancelPhoneVerify, confirmPhoneVerify, startPhoneVerify, type PhoneVerifyState } from "@/server/actions/verify";

/* Phone number and verification card (A3, spec 6.2; docs/plans/M5.md task A2.1), ported from
   H/06-source-code/src/app/[locale]/app/account/notifications/page.tsx (the phone card). Two steps: the number with a
   channel choice (WhatsApp first, only among channels the code can go out on; none when there is one) and "Send
   verification code"; then the 6-digit code with "Confirm number" and "Cancel".
   In simulated mode the code is shown in the sand box. Both forms run through useActionState and keep what the member
   typed when the server refuses (lesson f); every rendered start form carries its own nonce (lesson a). */

type Props = {
  locale: Locale;
  C: ChannelsDict;
  P: CommunityDict["prefs"];
  phone: string | null;
  verified: boolean;
  /** Verified by simulation while SMS is real: offer "Verify again" (decision 9). */
  reverify: boolean;
  /** Channels the code can go out on (verifyChannels), WhatsApp first; with one channel there is no choice to make. */
  channels: readonly ("whatsapp" | "sms")[];
  pending: { phone: string; simulatedCode: string | null } | null;
  nonce: string;
};

export function PhoneVerify(props: Props) {
  return props.pending ? <CodeStep {...props} pending={props.pending} /> : <StartStep {...props} />;
}

function StartStep({ locale, C, P, phone, verified, reverify, channels, nonce }: Props) {
  const [state, action] = useActionState(startPhoneVerify, {} satisfies PhoneVerifyState);
  const n = state.n ?? 0;
  const open = !verified || reverify || !!state.error;
  return (
    <div className="rounded-[20px] bg-white p-4 ring-1 ring-line sm:p-5" data-testid="phone-card">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block break-words font-bold text-ink" dir="ltr" style={{ textAlign: "start" }} data-testid="phone-number">{phone || "-"}</span>
          <span className="block text-[14px] leading-5 text-ink-2">{P.phoneSub}</span>
        </span>
        <span className={clsx("badge shrink-0", verified ? "badge-mint" : "badge-gray")} data-testid="phone-badge">
          {verified && <BadgeCheck className="h-3.5 w-3.5" aria-hidden />}{verified ? P.verified : P.notVerified}
        </span>
      </div>
      {reverify && <p className="mt-3 text-[14px] leading-5 text-ink-2" data-testid="reverify-hint">{P.smsNeeds}</p>}
      <details className="mt-4" open={open}>
        <summary className={clsx("flex min-h-11 cursor-pointer list-none items-center text-[14px] font-bold text-navy [&::-webkit-details-marker]:hidden", !verified && "hidden")}>
          {reverify ? C.reverify : C.change}
        </summary>
        <StartForm key={n} locale={locale} C={C} P={P} action={action} state={state} phone={state.phone ?? phone ?? ""} channels={channels} nonce={nonce} />
      </details>
    </div>
  );
}

function StartForm({ locale, C, P, action, state, phone, channels, nonce }: {
  locale: Locale; C: ChannelsDict; P: CommunityDict["prefs"]; action: (f: FormData) => void; state: PhoneVerifyState; phone: string;
  channels: Props["channels"]; nonce: string;
}) {
  // A refused submit remounts this form (key): a fresh nonce, so "Send verification code" can be tried again (lesson a).
  const [formNonce] = useState(() => (state.n ? crypto.randomUUID() : nonce));
  const channel = state.channel && channels.includes(state.channel) ? state.channel : channels[0];
  return (
    <form action={action} className="mt-3 space-y-4" data-testid="verify-start">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="nonce" value={formNonce} />
      {state.error && <div role="alert" data-testid="verify-error"><Notice tone="red">{C.status[state.error]}</Notice></div>}
      <label className="block">
        <span className="label">{P.phone}</span>
        <input name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={32} defaultValue={phone} dir="ltr"
          placeholder="+972 5X XXX XXXX" className="input" aria-invalid={state.error === "invalid" || undefined} />
      </label>
      {channels.length < 2 ? <input type="hidden" name="channel" value={channel} /> : <fieldset>
        <legend className="label">{C.via}</legend>
        <div className="flex w-full gap-1 rounded-xl bg-haze p-1">
          {channels.map((val) => (
            <label key={val} className="flex h-11 flex-1 cursor-pointer items-center justify-center rounded-[10px] px-3 text-[16px] text-ink-2 has-[:checked]:bg-white has-[:checked]:font-bold has-[:checked]:text-navy has-[:checked]:shadow-[0_1px_2px_rgb(6_42_64/0.08)] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-navy">
              <input type="radio" name="channel" value={val} defaultChecked={val === channel} className="sr-only" />
              {val === "whatsapp" ? P.wa : P.sms}
            </label>
          ))}
        </div>
      </fieldset>}
      <SubmitButton className="btn btn-outline w-full sm:w-auto">{C.send}</SubmitButton>
    </form>
  );
}

function CodeStep({ locale, C, pending }: Props & { pending: NonNullable<Props["pending"]> }) {
  const [state, action] = useActionState(confirmPhoneVerify, {} satisfies PhoneVerifyState);
  return (
    <>
      <div className="rounded-[20px] bg-white p-4 ring-1 ring-line sm:p-5" data-testid="phone-card">
        <form key={state.n ?? 0} action={action} className="space-y-4" data-testid="verify-code">
          <input type="hidden" name="locale" value={locale} />
          <p className="text-[16px] leading-6 text-ink-2">{C.codeSent} <b dir="ltr" className="inline-block text-ink">{pending.phone}</b></p>
          {pending.simulatedCode && (
            <p className="rounded-xl bg-sand px-4 py-3 text-[14px] leading-6 text-sand-ink" data-testid="sim-code">
              {C.sim} <b dir="ltr" className="inline-block tracking-widest">{pending.simulatedCode}</b>
            </p>
          )}
          {state.error && <div role="alert" data-testid="verify-error"><Notice tone="red">{C.status[state.error]}</Notice></div>}
          <label className="block">
            <span className="label">{C.code}</span>
            <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9٠-٩۰-۹ ]{6,12}" maxLength={12}
              defaultValue={state.code ?? ""} dir="ltr" className="input h-14 text-center text-[22px] tracking-[0.4em]" aria-invalid={!!state.error || undefined} />
          </label>
          <SubmitButton className="btn btn-primary w-full sm:w-auto">{C.confirm}</SubmitButton>
        </form>
      </div>
      <form action={cancelPhoneVerify} className="mt-2">
        <input type="hidden" name="locale" value={locale} />
        <button className="h-11 px-1 text-[14px] text-ink-2 hover:text-navy">{C.cancel}</button>
      </form>
    </>
  );
}
