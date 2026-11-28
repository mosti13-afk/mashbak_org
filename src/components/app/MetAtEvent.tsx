import { Check, Clock, Handshake, Settings2 } from "lucide-react";
import Link from "next/link";
import { requestConnection } from "@/app/actions";
import { Avatar } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import type { Locale } from "@/i18n";
import { tr } from "@/i18n/config";
import { fmt, memberDict } from "@/i18n/member";
import { repo } from "@/lib/data";
import { displayName, fmtDate } from "@/lib/format";
import { MET_WINDOW_DAYS, metPeerAction, metWindowOpen } from "@/lib/met";
import type { EventWithStats, MetPeer, Profile } from "@/lib/types";

/** «تعرّفت عليهم؟»: shown on the member event page once the viewer has checked in. */
export async function MetAtEvent({ e, viewer, locale }: { e: EventWithStats; viewer: Profile; locale: Locale }) {
  const reg = e.my_registration;
  if (e.status !== "published" || !reg?.checked_in_at || reg.status === "cancelled" || !metWindowOpen(e, reg.checked_in_at)) return null;
  const M = memberDict[locale].met;
  const b = `/${locale}/app`;
  const until = fmtDate(new Date(Date.parse(e.ends_at || e.starts_at) + MET_WINDOW_DAYS * 86_400_000).toISOString(), locale, { day: "numeric", month: "long" });

  if (!viewer.show_at_events) {
    return (
      <section id="met" className="mt-8 rounded-[24px] bg-white p-5 ring-1 ring-line">
        <h2 className="flex items-center gap-2 text-[18px] font-bold text-ink"><Handshake className="h-5 w-5 text-navy" />{M.title}</h2>
        <p className="mt-2 text-[15px] leading-7 text-ink-2">{M.optIn}</p>
        <Link href={`${b}/profile#show_at_events`} className="btn btn-secondary btn-sm mt-3"><Settings2 className="h-4 w-4" />{M.optInCta}</Link>
      </section>
    );
  }

  const peers = await repo.checkedInPeers(e.id, viewer.id);
  const here = `${b}/events/${e.id}#met`;
  const message = fmt(M.message, { event: tr(e.title, locale) });
  return (
    <section id="met" className="mt-8">
      <div className="px-1">
        <h2 className="flex items-center gap-2 text-[18px] font-bold text-ink"><Handshake className="h-5 w-5 text-navy" />{M.title}</h2>
        <p className="mt-1 text-[14px] leading-6 text-ink-2">{M.sub}</p>
        <p className="mt-1 text-[13px] text-mist">{fmt(M.until, { date: until })}</p>
      </div>
      {peers.length === 0 ? (
        <p className="mt-3 rounded-[20px] bg-white p-5 text-[15px] text-ink-2 ring-1 ring-line">{M.empty}</p>
      ) : (
        <ul className="list mt-3">
          {peers.map((p) => <PeerRow key={p.id} p={p} viewerId={viewer.id} locale={locale} here={here} message={message} />)}
        </ul>
      )}
    </section>
  );
}

function PeerRow({ p, viewerId, locale, here, message }: { p: MetPeer; viewerId: string; locale: Locale; here: string; message: string }) {
  const M = memberDict[locale].met;
  const name = displayName(p, locale);
  const sub = [p.headline, p.company].filter(Boolean).join(" · ");
  const act = metPeerAction(p, viewerId);
  const state = act === "request" ? (
    <form action={requestConnection} className="shrink-0">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="to" value={p.id} />
      <input type="hidden" name="message" value={message} />
      <input type="hidden" name="redirect" value={here} />
      <SubmitButton className="btn btn-primary btn-sm"><Handshake className="h-4 w-4" />{M.request}</SubmitButton>
    </form>
  ) : act === "connected" ? (
    <span className="badge badge-mint shrink-0"><Check className="h-3 w-3" />{M.connected}</span>
  ) : act === "incoming" ? (
    <Link href={`/${locale}/app/requests`} className="badge badge-amber shrink-0">{M.incoming}</Link>
  ) : act === "sent" ? (
    <span className="badge badge-gray shrink-0"><Clock className="h-3 w-3" />{M.sent}</span>
  ) : null;
  return (
    <li className="row">
      <Link href={`/${locale}/app/members/${p.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar src={p.avatar_url} name={name} size={48} />
        <span className="min-w-0 flex-1">
          <span className="row-title block">{name}</span>
          {sub && <span className="row-sub block" dir="auto" style={{ textAlign: locale === "en" ? "left" : "right" }}>{sub}</span>}
        </span>
      </Link>
      {state}
    </li>
  );
}
