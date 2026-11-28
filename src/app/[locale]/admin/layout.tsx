import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Shell } from "@/components/app/Shell";
import type { NavItem } from "@/components/app/NavLinks";
import { getDict, isLocale, type Locale } from "@/i18n";
import { adminDict, fmtA } from "@/i18n/admin";
import { adminPageTitle } from "@/lib/admin-meta";
import { opsDict } from "@/i18n/admin-ops";
import { navBadges } from "@/lib/admin-attention";
import { adminAttention } from "@/lib/data/pg/admin-attention";
import { pageLocale } from "@/lib/page";
import { requireAdmin } from "@/lib/session";

/** Every Admin page title says the area (A11Y-02, 16 Nov 2026): each page sets «الإدارة: <its name> | مشبك»
    (lib/admin-meta.ts); this default covers a page that sets none. The route announcer reads it on each move. */
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale: Locale = isLocale(raw) ? raw : "ar";
  return { robots: { index: false, follow: false }, title: adminPageTitle(locale, getDict(locale).admin.nav.overview) };
}

// Admin shell, ported from H/06-source-code/src/app/[locale]/admin/layout.tsx (group names moved to messages).
// Events, jobs and companies admin are back in M3 (docs/plans/M3.md task A3.2); the audit log is new in M2.
export default async function AdminLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale, t } = await pageLocale(params);
  const viewer = await requireAdmin(locale);
  // What waits on the team, as counts (review 16 Nov 2026, ADM-01 and ADM-02); E1: counts, not every row
  const attention = await adminAttention();
  const badges = navBadges(attention);
  const b = `/${locale}/admin`;
  const N = t.admin.nav;
  const G = t.admin.groups;
  const O = opsDict[locale];
  // ADM-19: the daily work first (applications, members, events, WhatsApp and email, the contact form), then content and system
  const items: NavItem[] = [
    { href: b, label: N.overview, icon: "dashboard", exact: true },
    { href: `${b}/applications`, label: N.applications, icon: "inbox", badge: attention.pending, group: O.nav.daily },
    { href: `${b}/members`, label: N.members, icon: "members", group: O.nav.daily, badge: badges.members, badgeTone: badges.membersTone,
      badgeLabel: fmtA(O.attention.deletionBadge, { n: badges.members }) },
    { href: `${b}/events`, label: N.events, icon: "events", group: O.nav.daily },
    { href: `${b}/notifications`, label: O.nav.notifications, icon: "bell", group: O.nav.daily, badge: badges.notifications,
      badgeLabel: fmtA(O.attention.notifyBadge, { n: badges.notifications }) },
    { href: `${b}/messages`, label: O.nav.messages, icon: "mail", badge: attention.contact, group: O.nav.daily },
    { href: `${b}/jobs`, label: N.jobs, icon: "jobs", group: G.content },
    { href: `${b}/companies`, label: N.companies, icon: "building", group: G.content },
    { href: `${b}/programs`, label: N.programs, icon: "layers", group: G.content },
    { href: `${b}/reviews`, label: N.reviews, icon: "star", group: G.content },
    { href: `${b}/faqs`, label: N.faqs, icon: "help", group: G.content },
    { href: `${b}/dropdowns`, label: N.dropdowns, icon: "file", group: G.system },
    { href: `${b}/settings`, label: N.settings, icon: "settings", group: G.system },
    { href: `${b}/audit`, label: adminDict[locale].nav.audit, icon: "file", group: G.system },
  ];
  return <Shell locale={locale} t={t} viewer={viewer} items={items}>{children}</Shell>;
}
