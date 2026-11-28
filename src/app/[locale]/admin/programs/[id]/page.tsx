import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink, EmptyState } from "@/components/shell/page";
import { Notice, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/ui/client";
import { fmtA } from "@/i18n/admin";
import { opsDict } from "@/i18n/admin-ops";
import { isLocale, tr } from "@/i18n/config";
import guidance from "@/i18n/messages/guidance.json";
import { adminPageTitle } from "@/lib/admin-meta";
import { repo } from "@/lib/data";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import { adminSetGroupMember } from "@/server/actions/admin";

/** The group's name as the page title (A11Y-02). */
export async function generateMetadata({ params }: { params: Promise<{ locale: string; id: string }> }): Promise<Metadata> {
  const { locale: raw, id } = await params;
  const locale = isLocale(raw) ? raw : "ar";
  const g = (await repo.listPrograms({ all: true }).catch(() => [])).find((p) => p.id === id);
  return { title: adminPageTitle(locale, g ? tr(g.title, locale) : guidance[locale].next.groups.manage) };
}

// The members of a group (Mostafa, 13 Nov 2026: "some groups are only for specific people, you cannot just add people
// who are not in it"). An admin adds members by email and removes one here; for a closed group this page is the
// only way in. Members of an open group also join and leave themselves. ADM-20 (16 Nov 2026): several emails at once.
export default async function AdminGroupMembers({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  await requireAdmin(locale);
  const { id } = await params;
  const g = (await repo.listPrograms({ all: true })).find((p) => p.id === id && p.is_group);
  if (!g) notFound();
  const N = guidance[locale].next.groups;
  const O = opsDict[locale].groups;
  const q = await searchParams;
  const members = await repo.adminGroupMembers(g.id);
  const name = (m: { name_ar: string | null; name_en: string | null }) => (locale === "en" ? m.name_en || m.name_ar : m.name_ar || m.name_en) || "";
  const added = sp(q.added);
  const missing = sp(q.missing);
  return (
    <>
      <BackLink href={`/${locale}/admin/programs`} label={N.back} />
      <PageHeader title={`${N.manage}: ${tr(g.title, locale)}`} sub={g.group_closed === false ? N.admin : N.adminClosed} />
      {added && !missing && (added === "1" ? <Notice>{N.added}</Notice> : <Notice>{fmtA(O.added, { n: Number(added) || 0 })}</Notice>)}
      {missing && (
        <Notice tone="red">
          {Number(added) > 0 && <span className="block">{fmtA(O.added, { n: Number(added) || 0 })}</span>}
          <span className="block break-words">{O.missing.split("{list}")[0]}<bdi dir="ltr">{missing.split(",").join(", ")}</bdi></span>
        </Notice>
      )}
      {sp(q.removed) && <Notice>{N.removed}</Notice>}
      {sp(q.error) && <Notice tone="red">{N.notFound}</Notice>}

      <form action={adminSetGroupMember} className="card mb-5 space-y-3 p-4" data-testid="group-add">
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="program_id" value={g.id} />
        <input type="hidden" name="on" value="1" />
        <label className="block">
          <span className="label">{O.emails}</span>
          <textarea name="emails" required rows={3} maxLength={13000} className="textarea min-h-0" dir="ltr" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          <span className="hint block">{O.emailsHint}</span>
        </label>
        <SubmitButton className="btn btn-primary max-sm:w-full"><UserPlus className="h-4 w-4" aria-hidden />{N.add}</SubmitButton>
      </form>

      {members.length ? (
        <ul className="list" data-testid="group-admin-members">
          {members.map((m) => (
            <li key={m.id} className="flex min-h-[64px] items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold text-ink" dir="auto">{name(m)}</span>
                <span className="block truncate text-[14px] text-ink-2" dir="ltr">{m.email}</span>
              </span>
              <form action={adminSetGroupMember}>
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="program_id" value={g.id} />
                <input type="hidden" name="member_id" value={m.id} />
                <input type="hidden" name="on" value="0" />
                <SubmitButton className="btn btn-outline btn-sm min-h-11">{N.remove}</SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      ) : <EmptyState title={N.none} />}
      <p className="mt-3 text-[12px] text-ink-2" dir="ltr">{members.length}</p>
    </>
  );
}
