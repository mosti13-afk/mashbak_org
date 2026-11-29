import { Camera, Eye, FileText, Handshake, Lock, Search, UserRound, PenLine } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ProfileCompletion } from "@/components/app/ProfileCompletion";
import { BackLink, Chevron } from "@/components/shell/page";
import { Avatar, Notice } from "@/components/ui";
import guidance from "@/i18n/messages/guidance.json";
import edit from "@/i18n/messages/profile-edit.json";
import { opportunitiesDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { displayName } from "@/lib/format";
import { memberTitle } from "@/lib/member-titles";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { profileCompletion } from "@/lib/profile-completion";
import { COMPLETION_SECTION, PRIVATE_SECTIONS, PUBLIC_SECTIONS, sectionSummary, type ProfileSection } from "@/lib/profile-sections";
import { requireMember } from "@/lib/session";

// The member's own profile as a short list of parts (PLAN D92, Mostafa 17 Nov 2026; before: one long form, A13). Two
// groups, each said once: what members see, and what stays private (five parts since PLAN D93). A line shows what the part holds now, or "Add",
// and opens that part alone (/app/profile/edit/<part>). No label on a field says who sees it.

export const generateMetadata = memberTitle((l) => edit[l].mine);

const ICON: Record<ProfileSection, ReactNode> = { basics: <UserRound />, about: <PenLine />, help: <Handshake />, looking: <Search />, contact: <FileText /> };

export default async function Profile({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  const S = shellDict[locale];
  const E = edit[locale];
  const NX = guidance[locale].next;
  const JF = guidance[locale].find.jobFields as Record<string, string>;
  const v = await requireMember(locale);
  const q = await searchParams;
  const b = `/${locale}/app`;
  const name = displayName(v, locale);
  const c = profileCompletion(v);
  const photoLabel = v.avatar_url ? opportunitiesDict[locale].profile.photoChange : opportunitiesDict[locale].profile.photoAdd;
  // the work preferences in the words the Jobs page uses (PLAN D95)
  const PREF: Record<string, string> = { ...NX.regions, ...t.app.jobs.modes, ...t.app.jobs.types };
  const summary = (s: ProfileSection) => sectionSummary(s, v, locale, { name, jobField: (k) => JF[k] ?? k, cv: E.cvOn, jobPref: (k) => PREF[k] ?? "" });

  const part = (s: ProfileSection) => {
    const text = summary(s);
    return (
      <Link key={s} href={`${b}/profile/edit/${s}`} className="row" data-testid={`profile-row-${s}`}>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint-soft text-navy [&>svg]:h-[18px] [&>svg]:w-[18px]" aria-hidden>{ICON[s]}</span>
        <span className="min-w-0 flex-1">
          <span className="row-title block">{E.sections[s]}</span>
          {text
            ? <span className="row-sub bidi block" dir="auto">{text}</span>
            : <span className="block text-[14px] font-bold text-navy">{E.add}</span>}
        </span>
        <Chevron />
      </Link>
    );
  };
  const group = (kind: "public" | "private", parts: readonly ProfileSection[]) => {
    const Icon = kind === "public" ? Eye : Lock;
    return (
      <section className="mt-7" aria-labelledby={`profile-${kind}`} data-testid={`profile-group-${kind}`}>
        <h2 id={`profile-${kind}`} className="flex items-center gap-2 px-1 text-[16px] font-bold text-navy-ink"><Icon className="h-[18px] w-[18px] shrink-0 text-navy" aria-hidden />{E.groups[kind].t}</h2>
        <p className="mb-2 mt-0.5 px-1 text-[14px] leading-6 text-ink-2">{E.groups[kind].sub}</p>
        <div className="list">{parts.map(part)}</div>
      </section>
    );
  };

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink href={`${b}/account`} label={S.account} />
      <header className="flex items-center gap-4 rounded-[20px] bg-white p-5 ring-1 ring-line">
        {/* The photo is changed from here too (D104, Mostafa 29 Nov 2026: he could not find where to upload one; it sits
            in "Name and work"). The picture and the line under the name both open that part at the photo. */}
        <Link href={`${b}/profile/edit/basics#photo`} className="relative shrink-0 rounded-full" aria-label={photoLabel} data-testid="profile-photo-link">
          <Avatar src={v.avatar_url} name={name} size={64} gender={v.gender} />
          <span className="absolute -bottom-0.5 -end-0.5 grid h-7 w-7 place-items-center rounded-full bg-navy text-white ring-2 ring-white" aria-hidden><Camera className="h-3.5 w-3.5" /></span>
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[20px] font-bold leading-8 text-ink">{name}</h1>
          <p className="row-sub bidi break-words" dir="auto">{[v.headline, v.company].filter(Boolean).join(" · ")}</p>
          {/* "How people view my profile" (Mostafa, 15 Nov 2026): the member's page as every member sees it */}
          <div className="mt-1 flex flex-wrap gap-x-4">
            <Link href={`${b}/members/${v.id}?preview=1`} className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-navy hover:underline" data-testid="profile-view"><Eye className="h-4 w-4" aria-hidden />{S.acc.view}</Link>
            <Link href={`${b}/profile/edit/basics#photo`} className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-bold text-navy hover:underline" data-testid="profile-photo-edit"><Camera className="h-4 w-4" aria-hidden />{photoLabel}</Link>
          </div>
        </div>
      </header>
      {sp(q.saved) ? <div className="mt-4"><Notice>{t.common.saved}</Notice></div> : null}
      {/* How complete the profile is (PLAN D81); the bar opens the part where the first missing thing is filled in */}
      {c.percent < 100 && (
        <div className="mt-4">
          <ProfileCompletion percent={c.percent} missing={c.missing} copy={NX.completion} sep={locale === "ar" ? "، " : ", "} itemHref={(k) => `${b}/profile/edit/${COMPLETION_SECTION[k]}`} />
        </div>
      )}
      {group("public", PUBLIC_SECTIONS)}
      {group("private", PRIVATE_SECTIONS)}
    </div>
  );
}
