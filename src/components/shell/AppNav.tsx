"use client";

import clsx from "clsx";
import { Bell, Briefcase, CalendarDays, House, Users } from "lucide-react";
import { useEffect, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Avatar, Logo } from "@/components/ui";
import { MashbakniButton, MashbakniMark } from "@/components/app/MashbakniButton";
import type { ShellDict } from "@/i18n/shell";
import { useLiveBadge } from "./Live";

/* Member-app navigation. Since the member experience review of 13 Nov 2026 people and events have their own tabs and
   jobs are called "Jobs": Home, Members (people, asks and offers, groups), Events, Jobs (jobs, companies). The account
   opens from the member's photo in the top bar on phones. Mashbakni has exactly one entry per device: the sidebar card
   from lg (1024 px), the raised centre button of the bottom bar below it; its mascot is never restyled, the centre
   button only carries a ring so the white disc stands out on the white bar (Mostafa, 13 Nov 2026). Since 14 Nov 2026
   the ring turns slowly (mashbakni.css, .mbk--ring) and the label under the button is always navy and bold. */
const SECTIONS = (b: string) => ({
  home: { href: b, match: (p: string) => p === b },
  members: { href: `${b}/members`, match: (p: string) => ["/members", "/asks", "/groups"].some((x) => p.startsWith(`${b}${x}`)) },
  events: { href: `${b}/events`, match: (p: string) => p.startsWith(`${b}/events`) },
  jobs: { href: `${b}/jobs`, match: (p: string) => p.startsWith(`${b}/jobs`) || p.startsWith(`${b}/companies`) },
  account: { href: `${b}/account`, match: (p: string) => ["/account", "/profile", "/connections"].some((x) => p.startsWith(`${b}${x}`)) },
  activity: { href: `${b}/activity`, match: (p: string) => ["/activity", "/requests", "/notifications"].some((x) => p.startsWith(`${b}${x}`)) },
  mashbakni: { href: `${b}/mashbakni`, match: (p: string) => p.startsWith(`${b}/mashbakni`) },
});
type Me = { name: string; avatar: string | null; headline: string | null; gender?: string | null };

/** A tab's icon, dimmed while its page is on the way (review 16 Nov 2026, UI-16: a tap showed nothing until the server
 *  answered). Fixed size, only the opacity changes, so nothing moves. */
function TabIcon({ Icon, className, strokeWidth }: { Icon: typeof House; className: string; strokeWidth: number }) {
  const { pending } = useLinkStatus();
  return <Icon className={clsx(className, "transition-opacity", pending && "opacity-50")} strokeWidth={strokeWidth} aria-hidden />;
}

export function Sidebar({ base, S, me, badge: fromServer }: { base: string; S: ShellDict; me: Me; badge: number }) {
  const badge = useLiveBadge(fromServer); // follows the server while the page is open (PLAN D112)
  const path = usePathname();
  const s = SECTIONS(base);
  const item = (key: "home" | "members" | "events" | "jobs" | "activity", Icon: typeof House, count?: number) => {
    const on = s[key].match(path);
    return (
      <Link href={s[key].href} aria-current={on ? "page" : undefined} data-tour={key}
        className={clsx("flex h-12 items-center gap-3 rounded-xl px-3.5 text-[16px] transition-colors", on ? "bg-mint-soft font-bold text-navy" : "text-ink-2 hover:bg-sky")}>
        <TabIcon Icon={Icon} className="h-[22px] w-[22px]" strokeWidth={on ? 2.1 : 1.8} />
        <span className="flex-1">{S[key]}</span>
        {!!count && <span className="dot">{count}</span>}
      </Link>
    );
  };
  const mb = s.mashbakni.match(path);
  const acc = s.account.match(path);
  return (
    <aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 flex-col border-e border-line bg-white px-4 py-5 lg:flex">
      <Link href={base} className="mb-7 px-2"><Logo height={38} /></Link>
      <nav className="flex flex-col gap-1">
        {item("home", House)}
        {item("members", Users)}
        {item("events", CalendarDays)}
        {item("jobs", Briefcase)}
        {item("activity", Bell, badge)}
      </nav>
      <Link href={s.mashbakni.href} aria-current={mb ? "page" : undefined} data-testid="mashbakni-entry" data-tour="mashbakni"
        className={clsx("mt-6 flex items-center gap-3 rounded-[20px] p-3 transition-colors", mb ? "bg-navy text-white" : "bg-mint-soft text-navy hover:bg-[#dcefe4]")}>
        <MashbakniButton size={40} label={S.mashbakni} />
        <span className="leading-tight"><span className="block text-[16px] font-bold">{S.mashbakni}</span></span>
      </Link>
      <Link href={s.account.href} aria-current={acc ? "page" : undefined} data-tour="account"
        className={clsx("mt-auto flex items-center gap-3 rounded-xl p-2.5 transition-colors", acc ? "bg-sky" : "hover:bg-sky")}>
        <Avatar src={me.avatar} name={me.name} size={40} gender={me.gender} />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[14px] font-bold text-ink">{me.name}</span>
          <span className="block truncate text-[12px] text-mist" dir="auto">{S.account}</span>
        </span>
      </Link>
    </aside>
  );
}

export function TopBar({ base, S, badge: fromServer, me }: { base: string; S: ShellDict; badge: number; me: Me }) {
  const badge = useLiveBadge(fromServer);
  const path = usePathname();
  const s = SECTIONS(base);
  const on = s.activity.match(path);
  const acc = s.account.match(path);
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line/70 bg-white/90 px-4 backdrop-blur lg:hidden">
      <Link href={base} className="tap-44"><Logo height={28} /></Link>
      <div className="flex items-center gap-1">
        <Link href={s.activity.href} aria-label={badge ? `${S.activity} ${badge}` : S.activity} aria-current={on ? "page" : undefined} data-tour="activity"
          className={clsx("tap relative grid h-11 w-11 place-items-center rounded-full", on ? "bg-mint-soft text-navy" : "text-ink-2 hover:bg-sky")}>
          <Bell className="h-[22px] w-[22px]" strokeWidth={on ? 2.1 : 1.8} />
          {!!badge && <span className="dot absolute -end-0.5 -top-0.5">{badge}</span>}
        </Link>
        {/* The account opens from the member's photo (13 Nov 2026): it left the bottom bar to make room for Events */}
        <Link href={s.account.href} aria-label={S.account} aria-current={acc ? "page" : undefined} data-testid="account-entry" data-tour="account"
          className={clsx("tap grid h-11 w-11 place-items-center rounded-full", acc && "bg-mint-soft")}>
          <Avatar src={me.avatar} name={me.name} size={34} gender={me.gender} />
        </Link>
      </div>
    </header>
  );
}

/** Screens where the member is filling something in and saving it (a profile part, the notification settings): the
 *  save bar is the only bar at the bottom there (D101; before, the save bar sat on top of the tabs, 140 px of a phone
 *  screen). The way back is the link at the top of the page. */
const EDITING = /\/app\/(profile\/edit\/|account\/notifications)/;

/** An event's page has its own action bar resting on the tab bar: no fade over it (code review, D102). */
const OWN_BAR = /\/app\/events\/[^/]+$/;

/** D116 (UI-29): from 23:00 to 06:00 in Israel the Mashbakni tab shows its resting face (read after the page loads, so
 *  the server's clock never decides it). */
function useNight() {
  const [night, setNight] = useState(false);
  useEffect(() => {
    const look = () => {
      const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Jerusalem" }).format(new Date()));
      setNight(h >= 23 || h < 6);
    };
    look();
    const t = setInterval(look, 10 * 60_000);
    return () => clearInterval(t);
  }, []);
  return night;
}

export function BottomBar({ base, S }: { base: string; S: ShellDict }) {
  const path = usePathname();
  const s = SECTIONS(base);
  const night = useNight();
  // A render helper, not a nested component (react-hooks/static-components)
  const tab = (k: "home" | "members" | "events" | "jobs", Icon: typeof House) => {
    const on = s[k].match(path);
    return (
      <Link href={s[k].href} aria-current={on ? "page" : undefined} data-tour={k} className={clsx("tap flex h-full flex-col items-center justify-center gap-1 text-[12px] leading-tight", on ? "font-bold text-navy" : "text-mist")}>
        <TabIcon Icon={Icon} className="h-6 w-6" strokeWidth={on ? 2.2 : 1.7} />{S[k]}
      </Link>
    );
  };
  const mb = s.mashbakni.match(path);
  if (EDITING.test(path)) return null;
  return (
    <nav aria-label={S.home} className="fixed inset-x-0 bottom-0 z-30 grid h-[calc(64px+env(safe-area-inset-bottom))] grid-cols-5 items-center rounded-t-[24px] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(10,40,70,0.08)] lg:hidden">
      {/* D102: the page fades out just above the bar, so a line of text never runs under the raised Mashbakni button */}
      {!OWN_BAR.test(path) && <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-full h-12 bg-gradient-to-t from-sky to-sky/0" />}
      {tab("home", House)}
      {tab("members", Users)}
      <div className="relative self-stretch" data-testid="mashbakni-entry" data-tour="mashbakni">
        <MashbakniButton href={s.mashbakni.href} active={mb} label={S.mashbakni} state={night && !mb ? "rest" : "idle"} className="mbk--ring !absolute start-1/2 top-[-24px] ms-[-30px]" />
        <span className="absolute inset-x-0 bottom-[10px] text-center text-[12px] font-bold leading-tight text-navy">{S.mashbakni}</span>
      </div>
      {tab("events", CalendarDays)}
      {tab("jobs", Briefcase)}
    </nav>
  );
}

export { MashbakniMark };
