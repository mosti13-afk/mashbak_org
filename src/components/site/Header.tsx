import Link from "next/link";
import { getDict, type Locale } from "@/i18n";
import { siteDict } from "@/i18n/site";
import { displayName } from "@/lib/format";
import { getViewer } from "@/lib/session";
import { Avatar, Logo } from "../ui";
import { LanguageMini } from "../ui/client";
import { HeaderShell, MobileMenu, SiteNav, StickyJoin } from "./HeaderClient";

/* Public header: logo, three links, the one-letter language switch, log in + join. The footer keeps the full-name switch. */
export async function Header({ locale }: { locale: Locale }) {
  const s = siteDict[locale];
  const viewer = await getViewer();
  const b = `/${locale}`;
  const links = [
    { href: `${b}/our_programs`, label: s.nav.programs },
    { href: `${b}/events`, label: s.nav.events },
    { href: `${b}/about`, label: s.nav.about },
  ];
  const join = { href: `${b}/application`, label: s.apply };
  // "Member login" is always in the bar, on phones too (Mostafa, 12 Nov 2026: members should not have to open the
  // menu to sign in). The short label is the menu's own entry.
  const login = { href: `${b}/login`, label: locale === "ar" ? "دخول" : locale === "he" ? "כניסה" : "Log in" };
  const memberLogin = locale === "ar" ? "دخول الأعضاء" : locale === "he" ? "כניסה לקהילה" : "Member login";
  const area = viewer ? `${b}/${viewer.role === "admin" ? "admin" : "app"}` : null;
  const areaLabel = viewer?.role === "admin" ? (locale === "ar" ? "الإدارة" : locale === "he" ? "ניהול" : "Admin") : (locale === "ar" ? "حسابي" : locale === "he" ? "החשבון" : "My account");
  return (
    <>
      <HeaderShell>
        {/* gap-2 and the short sign-in label below 375 px: at 320 px (400% zoom) the menu button fell off the screen (A11Y-03) */}
        <div className="container-x flex h-16 items-center gap-2 sm:gap-4 md:h-[72px]">
          <Link href={b} className="tap-44 shrink-0" aria-label="Mashbak"><Logo height={40} /></Link>
          <div className="flex flex-1 justify-center"><SiteNav links={links} /></div>
          <LanguageMini locale={locale} />
          {viewer && area ? (
            // The words are hidden on a phone, where the link is the photo alone: aria-label names it (audit 22 Nov 2026, A1)
            <Link href={area} aria-label={areaLabel} data-testid="header-area" className="flex items-center gap-2 rounded-full bg-sky p-1 pe-3 text-[14px] font-bold text-navy">
              <Avatar src={viewer.avatar_url} name={displayName(viewer, locale)} size={32} gender={viewer.gender} />
              <span className="hidden sm:inline">{areaLabel}</span>
            </Link>
          ) : (
            <div className="flex items-center gap-1 sm:gap-2">
              <Link href={login.href} data-testid="header-login" className="btn btn-outline h-11 min-h-11 whitespace-nowrap px-3.5 text-[14px] sm:px-4"><span className="max-[374px]:hidden">{memberLogin}</span><span className="min-[375px]:hidden">{login.label}</span></Link>
              <Link href={join.href} className="btn btn-primary hidden md:inline-flex">{join.label}</Link>
              <MobileMenu links={links} join={join} login={login} menuLabel={s.nav.menu} closeLabel={getDict(locale).common.close} />
            </div>
          )}
        </div>
      </HeaderShell>
      {!viewer && <StickyJoin href={join.href} label={join.label} />}
    </>
  );
}
