import { randomUUID } from "node:crypto";
import { AppWindow, Mail, MessageCircle, Smartphone } from "lucide-react";
import { PhoneVerify } from "@/components/app/PhoneVerify";
import { ChannelRow, PrefsGrid, Switch } from "@/components/app/PrefsGrid";
import { BackLink, PageTitle } from "@/components/shell/page";
import { Notice } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { channelsDict, communityDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { resolvePrefs } from "@/lib/notify/prefs";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { saveNotificationPrefs } from "@/server/actions/account";
import { smsAllowed } from "@/server/notify";
import { channelOffered, verifyChannels } from "@/server/notify/providers/select";
import { pendingPhoneVerification } from "@/server/notify/verify";
import { memberTitle } from "@/lib/member-titles";

// Notification settings (A12, CL-12 email part), ported from H/06-source-code/src/app/[locale]/app/account/notifications/page.tsx.
// SMS needs a verified phone (smsAllowed: verified through Twilio once SMS is real, decision 9), WhatsApp a phone number.
// M5 (task A2.1, A3, spec 6.2): the phone card verifies the number by a 6-digit code (PhoneVerify, server-side rows in
// B's verify.ts); ?verify=done|locked|expired shows the outcome after the redirect.
// Launch (11 Nov 2026): in production WhatsApp and SMS show only once they really send (channelOffered); hidden
// channels keep their stored values, so a member's choices are back as they were when the channel is connected.
const VERIFY_NOTICE = ["done", "locked", "expired"] as const;

export const generateMetadata = memberTitle((l) => communityDict[l].prefs.title);

export default async function NotificationSettings({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const v = await requireMember(locale);
  const S = shellDict[locale];
  const L = communityDict[locale].prefs;
  const q = await searchParams;
  const saved = sp(q.saved);
  const failed = sp(q.error);
  const C = channelsDict[locale];
  const verifyNotice = VERIFY_NOTICE.find((x) => x === sp(q.verify));
  const pending = await pendingPhoneVerification(v.id);
  const verified = !!v.phone_verified_at;
  const smsOk = smsAllowed({ phone: v.phone ?? null, phone_verified_at: v.phone_verified_at ?? null, phone_verified_via: v.phone_verified_via ?? null });
  const hasPhone = !!v.phone;
  const offer = { email: true, whatsapp: channelOffered("whatsapp"), sms: channelOffered("sms") };
  const prefs = resolvePrefs(v.notify_prefs);

  // The phone card leads only while a code is being entered or its result is shown (the page comes back with ?verify=)
  const phoneFirst = !!pending || !!sp(q.verify);
  const phoneCard = (
    <section className={phoneFirst ? "mb-2" : "mt-2"} id="phone">
      <h2 className={phoneFirst ? "list-label mt-0" : "list-label"}>{L.phone}</h2>
      <PhoneVerify locale={locale} C={C} P={L} phone={v.phone} verified={verified} reverify={verified && !smsOk} channels={verifyChannels()} nonce={randomUUID()}
        pending={pending ? { phone: pending.phone, simulatedCode: pending.simulatedCode } : null} />
    </section>
  );

  return (
    <div className="mx-auto max-w-2xl pb-28 lg:pb-0">
      <BackLink href={`/${locale}/app/account/settings`} label={S.acc.more} />
      <PageTitle title={L.title} sub={L.sub} />
      {saved && <div role="status" data-testid="prefs-saved"><Notice>{L.saved}</Notice></div>}
      {failed && <div role="alert" data-testid="prefs-error"><Notice tone="red">{L.notSaved}</Notice></div>}
      {verifyNotice && !pending && (
        <div role={verifyNotice === "done" ? "status" : "alert"} data-testid={`verify-${verifyNotice}`}>
          <Notice tone={verifyNotice === "done" ? "mint" : "red"}>{C.status[verifyNotice]}</Notice>
        </div>
      )}

      {phoneFirst && phoneCard}

      <form action={saveNotificationPrefs}>
        <input type="hidden" name="locale" value={locale} />
        {/* D101: the choices first (what reaches the member), then the channels, then the phone number; before, the
            phone card filled the first screen */}
        <h2 className={phoneFirst ? "list-label" : "list-label mt-0"}>{L.what}</h2>
        <PrefsGrid prefs={prefs} L={L} can={{ email: true, whatsapp: hasPhone, sms: smsOk }} show={offer} />
        <p className="mt-3 flex items-center gap-2 text-[14px] text-ink-2"><AppWindow className="h-4 w-4 shrink-0" aria-hidden />{L.inapp}</p>

        <h2 className="list-label">{L.channels}</h2>
        <div className="list">
          <ChannelRow icon={<Mail className="h-5 w-5" />} title={L.email} sub={<span dir="ltr">{v.email}</span>}>
            <Switch name="notify_email" label={L.email} on={v.notify_email !== false} />
          </ChannelRow>
          {offer.whatsapp && (
            // No off switch for WhatsApp since 17 Nov 2026 (PLAN D91, Mostafa: "the WhatsApp thing is very important"):
            // always on with a phone; a member who replied STOP turns it back on here, on purpose (the STOP is respected)
            <ChannelRow icon={<MessageCircle className="h-5 w-5" />} title={L.wa} sub={!hasPhone ? L.waNeeds : v.notify_whatsapp === false ? L.waStopped : `${L.waAlways}. ${L.waSub}`}>
              {hasPhone && v.notify_whatsapp === false
                ? <button name="wa_on" value="1" className="btn btn-secondary btn-sm min-h-11 shrink-0" data-testid="wa-on">{L.waOn}</button>
                : <span className="badge badge-mint shrink-0" data-testid="wa-always" aria-hidden>{hasPhone ? "✓" : "-"}</span>}
            </ChannelRow>
          )}
          {offer.sms && (
            <ChannelRow icon={<Smartphone className="h-5 w-5" />} title={L.sms} sub={smsOk ? L.smsSub : L.smsNeeds}>
              <Switch name="notify_sms" label={L.sms} on={!!v.notify_sms && smsOk} disabled={!smsOk} />
            </ChannelRow>
          )}
        </div>


        {/* "An example WhatsApp message": only where WhatsApp is offered */}
        {offer.whatsapp && (
          <section className="mt-6 rounded-[20px] bg-sky p-4 sm:p-5" aria-label={L.preview}>
            <p className="text-[14px] font-bold text-ink-2">{L.preview}</p>
            <div className="mt-3 max-w-sm rounded-[20px] rounded-ss-[6px] bg-white p-3.5 text-[14px] leading-6 text-ink shadow-sm">
              {L.previewMsg} <span className="break-all text-navy underline" dir="ltr">mashbak.org/app/activity</span>
              <span className="mt-1 block text-end text-[12px] text-ink-2" dir="ltr">09:41</span>
            </div>
          </section>
        )}

        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-white/95 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:static lg:mt-6 lg:border-0 lg:bg-transparent lg:p-0">
          <SubmitButton className="btn btn-primary btn-lg w-full lg:w-auto">{L.save}</SubmitButton>
        </div>
      </form>

      {!phoneFirst && phoneCard}
    </div>
  );
}
