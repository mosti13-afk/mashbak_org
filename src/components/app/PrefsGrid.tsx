import clsx from "clsx";
import { Mail, MessageCircle, Smartphone } from "lucide-react";
import type { ReactNode } from "react";
import type { CommunityDict } from "@/i18n/member";
import { ALWAYS_WHATSAPP, CATEGORIES, CHANNELS, type Category, type Channel } from "@/lib/notify/prefs";

// Notification settings controls (A12), ported from H/06-source-code/src/app/[locale]/app/account/notifications/page.tsx.
// Plain checkboxes inside one form, so the page works without JavaScript. Disabled channels (SMS without a verified
// phone, WhatsApp without a phone) are shown off and greyed; the server keeps their stored values (saveNotificationPrefs).

export function Switch({ name, on, disabled, label }: { name: string; on: boolean; disabled?: boolean; label: string }) {
  return (
    <span className="relative inline-flex shrink-0">
      <input type="checkbox" name={name} defaultChecked={on} disabled={disabled} aria-label={label} className="peer sr-only" />
      <span aria-hidden className="relative h-7 w-12 rounded-full bg-[#7d8d99] transition-colors after:absolute after:start-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-all peer-checked:bg-navy peer-checked:after:start-6 peer-disabled:opacity-40 peer-focus-visible:ring-2 peer-focus-visible:ring-navy peer-focus-visible:ring-offset-2" />
    </span>
  );
}

export function ChannelRow({ icon, title, sub, children }: { icon: ReactNode; title: string; sub: ReactNode; children: ReactNode }) {
  return (
    <label className="row cursor-pointer gap-3 py-3.5">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint-soft text-navy" aria-hidden>{icon}</span>
      <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold text-ink">{title}</span><span className="block text-[14px] leading-5 text-ink-2 [overflow-wrap:anywhere]">{sub}</span></span>
      {children}
    </label>
  );
}

export const CHANNEL_ICON: Record<Channel, ReactNode> = { email: <Mail className="h-4 w-4" />, whatsapp: <MessageCircle className="h-4 w-4" />, sms: <Smartphone className="h-4 w-4" /> };

/** Categories by channels: one chip per channel, checked from resolvePrefs (defaults from notification-preferences.json).
    `show` leaves out channels not offered at all (WhatsApp and SMS in production before they are connected); their
    chips are not posted, and saveNotificationPrefs keeps the stored values. */
export function PrefsGrid({ prefs, L, can, show }: { prefs: Record<Category, Record<Channel, boolean>>; L: CommunityDict["prefs"]; can: Record<Channel, boolean>; show?: Record<Channel, boolean> }) {
  return (
    <div className="list" data-testid="prefs-grid">
      {CATEGORIES.map((c) => (
        <fieldset key={c} className="min-w-0 px-4 py-4 sm:px-5">
          <legend className="sr-only">{L.cats[c][0]}</legend>
          <div className="sm:flex sm:items-center sm:gap-4">
            <div className="min-w-0 flex-1"><p className="text-[16px] font-bold text-ink">{L.cats[c][0]}</p><p className="text-[14px] leading-5 text-ink-2">{L.cats[c][1]}</p></div>
            <div className="mt-3 flex flex-wrap gap-2 sm:mt-0 sm:shrink-0">
              {CHANNELS.filter((ch) => show?.[ch] !== false).map((ch) => {
                // WhatsApp always carries the important messages (PLAN D91): shown on, not a choice
                const fixed = ch === "whatsapp" && can[ch] && ALWAYS_WHATSAPP.includes(c);
                return (
                  <label key={ch} title={fixed ? L.waAlways : undefined} data-fixed={fixed || undefined} className={clsx(
                    "inline-flex h-11 items-center gap-1.5 rounded-full border border-line px-3 text-[14px] text-ink-2 transition-colors has-[:checked]:border-navy has-[:checked]:bg-navy has-[:checked]:text-white has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy has-[:focus-visible]:ring-offset-2",
                    fixed ? "cursor-default" : "cursor-pointer",
                    !can[ch] && "cursor-not-allowed opacity-40",
                  )}>
                    <input type="checkbox" name={`${c}.${ch}`} defaultChecked={fixed || (prefs[c][ch] && can[ch])} disabled={!can[ch] || fixed} className="sr-only" />
                    <span aria-hidden>{CHANNEL_ICON[ch]}</span>{L.ch[ch]}{fixed && <span className="sr-only">{` (${L.waAlways})`}</span>}
                  </label>
                );
              })}
            </div>
          </div>
        </fieldset>
      ))}
    </div>
  );
}
