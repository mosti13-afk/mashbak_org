import { SectionTabs } from "./page";
import type { ShellDict } from "@/i18n/shell";
import guidance from "@/i18n/messages/guidance.json";

/* The Members section: people, asks and offers, groups. Events left it for their own tab in the navigation (member
   experience review, 13 Nov 2026), so three tabs remain and each has room on a phone. */
export function CommunityTabs({ base, S, active }: { base: string; S: ShellDict; active: "members" | "asks" | "groups" }) {
  // Groups (UX review 13 Nov 2026, item 27); the locale is the first segment of `base` ("/ar/app")
  const locale = (base.split("/")[1] ?? "ar") as keyof typeof guidance;
  return (
    <SectionTabs items={[
      { href: `${base}/members`, label: S.members, active: active === "members" },
      { href: `${base}/asks`, label: S.asks, active: active === "asks" },
      // No Groups tab since 17 Nov 2026 (PLAN D91, Mostafa); a group's own page still opens from its links and messages
      ...(active === "groups" ? [{ href: `${base}/groups`, label: (guidance[locale] ?? guidance.ar).next.groups.tab, active: true }] : []),
    ]} />
  );
}
