import { Compass, Eye, Globe, HelpCircle, Inbox, LayoutDashboard, LogOut, PencilLine, SlidersHorizontal, Users } from "lucide-react";
import tour from "@/i18n/messages/tour.json";
import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "@/app/actions";
import { Chevron, PageTitle } from "@/components/shell/page";
import { Avatar } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { InstallRow } from "@/components/pwa";
import { Badges, badgesFor, helpedCount } from "@/components/v2";
import { locales, type Locale } from "@/i18n/config";
import { count } from "@/i18n/count";
import { memberDict } from "@/i18n/member";
import guidance from "@/i18n/messages/guidance.json";
import { InviteRow } from "@/components/app/Invite";
import { SITE_URL } from "@/lib/env";
import { shellDict } from "@/i18n/shell";
import { siteDict } from "@/i18n/site";
import { repo } from "@/lib/data";
import { displayName } from "@/lib/format";
import { pageLocale } from "@/lib/page";
import { requireMember } from "@/lib/session";
import { setMemberLocale } from "@/server/actions/account";
import { memberTitle } from "@/lib/member-titles";

// Account hub (A11, decision 12, Q31), ported from H/06-source-code/src/app/[locale]/app/account/page.tsx.
// The language rows post setMemberLocale (saves profiles.locale, notifications follow it).
// M5 (decision 17): the install row (native prompt on Chrome, the iOS hint on iPhone, nothing once installed).
// Product decision 10 Nov 2026: notification settings, the privacy policy and the deletion request moved one step
// down, to "More settings" (account/settings), so the hub shows the everyday actions first.


const NAMES: Record<Locale, string> = { ar: "العربية", en: "English", he: "עברית" };

function LinkRow({ href, icon, label, end }: { href: string; icon: ReactNode; label: string; end?: ReactNode }) {
  return (
    <Link href={href} className="row">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-sky text-navy" aria-hidden>{icon}</span>
      <span className="min-w-0 flex-1 text-[16px] text-ink">{label}</span>
      {end}<Chevron />
    </Link>
  );
}


export const generateMetadata = memberTitle((l) => shellDict[l].account);

export default async function Account({ params }: { params: Promise<{ locale: string }> }) {
  const { locale, t } = await pageLocale(params);
  const M = memberDict[locale];
  const S = shellDict[locale];
  const A = S.acc;
  const G = guidance[locale];
  const v = await requireMember(locale);
  const [stats, cons] = await Promise.all([repo.memberStats([v.id]), repo.listConnections(v.id)]);
  const st = stats[v.id];
  const b = `/${locale}/app`;
  const name = displayName(v, locale);
  const network = cons.filter((c) => c.status === "accepted").length;

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title={S.account} />

      <section className="rounded-[20px] bg-white p-5 ring-1 ring-line">
        <div className="flex items-center gap-4">
          <Avatar src={v.avatar_url} name={name} size={68} gender={v.gender} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[20px] font-bold text-ink">{name}</p>
            <p className="row-sub break-words" dir="auto">{[v.headline, v.company].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        {(helpedCount(st) > 0 || badgesFor(st, v.open_to_mentoring).length > 0) && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            {helpedCount(st) > 0 && <span className="text-[14px] text-ink-2">{A.impact}: <b className="text-navy">{count(locale, "helped", helpedCount(st))}</b></span>}
            <Badges keys={badgesFor(st, v.open_to_mentoring)} M={M} />
          </div>
        )}
        <Link href={`${b}/profile`} className="btn btn-secondary mt-4 w-full"><PencilLine className="h-4 w-4" aria-hidden />{A.editProfile}</Link>
        <Link href={`${b}/members/${v.id}?preview=1`} className="btn btn-outline mt-2 w-full" data-testid="account-view"><Eye className="h-4 w-4" aria-hidden />{A.view}</Link>
      </section>

      <div className="list mt-5">
        <LinkRow href={`${b}/activity?tab=sent`} icon={<Inbox className="h-[18px] w-[18px]" />} label={A.requests} />
        {/* PLAN D91: the app tour again, over this page (the navigation it points at is on every page) */}
        <LinkRow href={`${b}/account?tour=1`} icon={<Compass className="h-[18px] w-[18px]" />} label={tour[locale].replay} />
        <LinkRow href={`${b}/connections`} icon={<Users className="h-[18px] w-[18px]" />} label={A.network} end={network ? <span className="text-[14px] text-ink-2" dir="ltr">{network}</span> : null} />
        {/* Invite a colleague (product review 11 Nov 2026): the application link, through the share sheet */}
        <InviteRow url={`${SITE_URL.replace(/\/+$/, "")}/${locale}/application`} text={G.invite.text} title={G.invite.title} sub={G.invite.sub} copied={G.invite.copied} />
      </div>


      <h2 className="list-label flex items-center gap-2"><Globe className="h-4 w-4" aria-hidden />{A.language}</h2>
      <form action={setMemberLocale} className="flex gap-1 rounded-xl bg-haze p-1" data-testid="language-switcher" aria-label={A.language}>
        <input type="hidden" name="locale" value={locale} /><input type="hidden" name="path" value="/app/account" />
        {locales.map((l) => (
          <button key={l} name="to" value={l} lang={l} aria-pressed={l === locale}
            className={clsx("h-11 flex-1 rounded-[10px] px-3 text-[14px] transition-colors",
              l === locale ? "bg-white font-bold text-navy shadow-[0_1px_2px_rgb(6_42_64/0.08)]" : "text-ink-2")}>
            {NAMES[l]}
          </button>
        ))}
      </form>

      <div className="list mt-5">
        <InstallRow label={A.install} iosHint={t.common.installHint} />
        {v.role === "admin" && <LinkRow href={`/${locale}/admin`} icon={<LayoutDashboard className="h-[18px] w-[18px]" />} label={A.admin} />}
        <LinkRow href={`/${locale}/contact`} icon={<HelpCircle className="h-[18px] w-[18px]" />} label={A.help} />
        <LinkRow href={`${b}/account/settings`} icon={<SlidersHorizontal className="h-[18px] w-[18px]" />} label={A.more} />
      </div>

      <form action={logout} className="mt-5"><input type="hidden" name="locale" value={locale} />
        <SubmitButton className="btn w-full bg-white text-danger ring-1 ring-line hover:bg-danger-soft"><LogOut className="h-4 w-4 rtl:rotate-180" aria-hidden />{A.logout}</SubmitButton>
      </form>

      {/* The member app stays Mashbak's own: one line of text here, no Co-Impact logo in the app */}
      <p data-testid="account-signature" className="mt-6 text-center text-[12px] text-mist">{siteDict[locale].footer.signature}</p>
    </div>
  );
}
