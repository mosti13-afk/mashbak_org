import Link from "next/link";
import { Chevron } from "@/components/shell/page";
import { Avatar } from "@/components/ui";
import type { Locale } from "@/i18n";
import guidance from "@/i18n/messages/guidance.json";
import { fmt } from "@/i18n/member";
import { displayName } from "@/lib/format";
import { goingSummary, joinNames } from "@/lib/going";
import type { MemberCard } from "@/lib/data/repo";

// "Who's coming" on an event (PLAN D124, Mostafa 14 Dec 2026): faces, the count and two names, linking to the full list.
// Shown from the 3rd registration (GOING_MIN); the database decides who may be listed (event_going, migration 0055).

type G = (typeof guidance)["ar"]["hub"]["going"];

/** Overlapping faces with a "+N" disc after them. */
export function GoingFaces({ people, more, locale, size = 32 }: { people: MemberCard[]; more: number; locale: Locale; size?: number }) {
  return (
    <span className="flex shrink-0 items-center" aria-hidden>
      {people.map((m, i) => (
        <Avatar key={m.id} src={m.avatar_url} name={displayName(m, locale)} size={size} ring className={i ? "-ms-2.5" : ""} />
      ))}
      {more > 0 && (
        <span className="-ms-2.5 inline-flex items-center justify-center rounded-full bg-navy px-1.5 text-[12px] font-bold text-white ring-4 ring-white"
          style={{ minWidth: size, height: size }} dir="ltr">+{more}</span>
      )}
    </span>
  );
}

export function GoingCard({ people, total, viewer, viewerCounted, locale, href }: {
  people: MemberCard[]; total: number; viewer: { id: string; sector?: string | null }; viewerCounted: boolean; locale: Locale; href: string;
}) {
  const s = goingSummary(people, total, viewer, viewerCounted);
  if (!s.show) return null;
  const G: G = guidance[locale].hub.going;
  const first = (m: MemberCard) => displayName(m, locale).split(/\s+/)[0];
  const second = [
    s.named.length ? fmt(G.with, { names: joinNames(s.named.map(first), G.and) }) : "",
    s.sameField ? fmt(G.field, { n: s.sameField }) : "",
  ].filter(Boolean).join(" · ");
  return (
    <Link href={href} className="mt-3 flex min-h-[64px] items-center gap-3 rounded-[20px] bg-mint-soft px-4 py-3 hover:bg-sky" data-testid="event-going">
      {/* Faces above the words on a phone, beside them from sm up, so the count never breaks into two lines */}
      <span className="flex min-w-0 flex-1 flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3">
        {s.faces.length > 0 && <GoingFaces people={s.faces} more={s.more} locale={locale} />}
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-bold leading-6 text-ink" dir="auto">{fmt(G.count, { n: total })}</span>
          {second && <span className="line-clamp-2 block text-[13px] leading-5 text-ink-2" dir="auto">{second}</span>}
        </span>
      </span>
      <Chevron />
    </Link>
  );
}

/** For a member holding a seat: whether their name shows, and the one button that changes it. */
export function GoingMine({ shown, locale, eventId, action }: { shown: boolean; locale: Locale; eventId: string; action: (f: FormData) => Promise<void> }) {
  const G: G = guidance[locale].hub.going;
  return (
    <form action={action} className="flex items-center gap-2" data-testid="going-mine">
      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="show" value={shown ? "0" : "1"} />
      <span className="t-small min-w-0 flex-1">{shown ? G.shown : G.hidden}</span>
      <button type="submit" className="inline-flex min-h-11 shrink-0 items-center text-[14px] font-bold text-navy underline-offset-4 hover:underline">{shown ? G.hide : G.show}</button>
    </form>
  );
}
