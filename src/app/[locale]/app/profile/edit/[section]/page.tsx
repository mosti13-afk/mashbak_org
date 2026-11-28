import { Eye, Lock } from "lucide-react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ProfileSectionForm } from "@/components/app/ProfileForm";
import { BackLink } from "@/components/shell/page";
import edit from "@/i18n/messages/profile-edit.json";
import { memberDict, opportunitiesDict } from "@/i18n/member";
import { repo } from "@/lib/data";
import { listOptions } from "@/lib/member-labels";
import { localeOf } from "@/lib/member-titles";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { isProfileSection, isPublicSection, MOVED_SECTIONS } from "@/lib/profile-sections";
import { requireMember } from "@/lib/session";

// One part of the profile on its own page (PLAN D92): the title, one line saying who sees this part, the part's few
// fields and one Save, which returns to the list (/app/profile).

// Each part names itself in the tab, with the words of its heading (audit 22 Nov 2026, B6: five pages shared one title)
export async function generateMetadata({ params }: { params: Promise<{ locale: string; section: string }> }): Promise<Metadata> {
  const { section } = await params;
  const E = edit[await localeOf(params)];
  return { title: isProfileSection(section) ? E.sections[section] : E.mine };
}

export default async function ProfilePart({ params, searchParams }: { params: Promise<{ locale: string; section: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const { section } = await params;
  // A part of D92 that was folded into another one (PLAN D93): an old link opens the part that holds it now
  if (Object.hasOwn(MOVED_SECTIONS, section)) redirect(`/${locale}/app/profile/edit/${MOVED_SECTIONS[section]}`);
  if (!isProfileSection(section)) notFound();
  const E = edit[locale];
  const v = await requireMember(locale);
  const q = await searchParams;
  const work = section === "basics";
  const [companies, dropdowns] = work ? await Promise.all([repo.listCompanies({ viewerId: v.id }), repo.listDropdowns()]) : [[], []];
  const open = isPublicSection(section);
  const Icon = open ? Eye : Lock;
  const who = section === "contact" ? E.who.contact : open ? E.who.public : E.who.private;
  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`/${locale}/app/profile`} label={E.mine} />
      <h1 className="t-h1">{E.sections[section]}</h1>
      <p className="mb-5 mt-1.5 flex items-start gap-2 text-[14px] leading-6 text-ink-2" data-testid="profile-who"><Icon className="mt-1 h-4 w-4 shrink-0 text-navy" aria-hidden />{who}</p>
      {section === "looking" && <p className="-mt-3 mb-5 text-[14px] leading-6 text-ink-2">{E.lookingSub}</p>}
      <ProfileSectionForm section={section} v={v} locale={locale} t={t} M={memberDict[locale]} O={opportunitiesDict[locale]} error={sp(q.error)}
        companies={companies.map((c) => ({ id: c.id, name: c.name, name_ar: c.name_ar, name_he: c.name_he }))}
        sectors={work ? listOptions(dropdowns, "WORK_SECTOR", locale) : []} cities={work ? listOptions(dropdowns, "CITY", locale) : []} />
    </div>
  );
}
