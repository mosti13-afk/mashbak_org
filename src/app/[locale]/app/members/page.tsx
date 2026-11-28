import Link from "next/link";
import { FirstHint } from "@/components/app/FirstHint";
import guidance from "@/i18n/messages/guidance.json";
import { CommunityTabs } from "@/components/shell/CommunityTabs";
import { EmptyState, Filters, PageTitle, ResultStatus, SearchBox } from "@/components/shell/page";
import { count } from "@/i18n/count";
import onboarding from "@/i18n/messages/onboarding.json";
import { PersonRow } from "@/components/v2";
import { memberDict } from "@/i18n/member";
import { shellDict } from "@/i18n/shell";
import { repo } from "@/lib/data";
import { listLabel, listOptions } from "@/lib/member-labels";
import { HELP_FILTERS, helpOptionTexts } from "@/lib/onboarding-answers";
import { dayHash } from "@/lib/insiders";
import { MEMBERS_MORE, MEMBERS_STEP, listWindow, orderBlocks, pageLocale, sp, type SearchParams } from "@/lib/page";
import { jerusalemToday } from "@/lib/schemas/application";
import { requireMember } from "@/lib/session";
import { REGIONS, isRegion, regionOf, regionPlaces, type Region } from "@/lib/regions";
import { memberTitle } from "@/lib/member-titles";

// Members directory (A6), ported from H/06-source-code/src/app/[locale]/app/members/page.tsx. Cards come from
// member_profiles (decision 1): never a phone or an email. Without a search the order is a daily seeded shuffle
// (Asia/Jerusalem day), so the same members are not always on top. The newest 30 show; "Show more" adds 30 at a time
// (13 Nov 2026), and the shuffle runs inside each block of 30, so rows already shown keep their place.

export const generateMetadata = memberTitle((l) => shellDict[l].members);

export default async function Members({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale } = await pageLocale(params);
  const M = memberDict[locale];
  const S = shellDict[locale];
  const v = await requireMember(locale);
  const q = await searchParams;
  const query = (sp(q.q) ?? "").trim().slice(0, 100);
  // Filters (15 Nov 2026): `f` is one of the yes-or-no choices (open to chats, mentors, my company); field `s`,
  // region `r` and kind of help `h` are chosen from lists and combine with it and with the search. Older links
  // (f=sector, f=r-north) keep working.
  const raw = sp(q.f) ?? "all";
  // No "open to تشبيك" choice since 17 Nov 2026 (PLAN D91, Mostafa: everyone is open, "that's the whole purpose of the
  // community"); an old ?f=chats link shows everyone
  const f = ["mentors", "company"].includes(raw) ? raw : "all";
  const dropdowns = await repo.listDropdowns();
  const sectors = listOptions(dropdowns, "WORK_SECTOR", locale);
  // The field of work and the city as the member card shows them: the label in this language (UX-03), or the stored word
  const fieldOf = (key?: string | null) => listLabel(dropdowns, "WORK_SECTOR", key, locale);
  const cityOf = (key?: string | null) => listLabel(dropdowns, "CITY", key, locale);
  const sRaw = sp(q.s) ?? (raw === "sector" ? v.sector ?? "" : "");
  const sector = sectors.some((o) => o.value === sRaw) ? sRaw : "";
  const rRaw = sp(q.r) ?? (raw.startsWith("r-") ? raw.slice(2) : "");
  const region: Region | null = isRegion(rRaw) ? rRaw : null;
  const hRaw = Number(sp(q.h) ?? "");
  const help = sp(q.h) && (HELP_FILTERS as readonly number[]).includes(hRaw) ? hRaw : null;
  const w = listWindow(sp(q.more), MEMBERS_STEP, MEMBERS_MORE);
  const rows = await repo.listMembers({
    viewerId: v.id, q: query || undefined, mentor: f === "mentors" || undefined,
    sector: sector || undefined, companyId: f === "company" && v.company_id ? v.company_id : undefined,
    helps: help === null ? undefined : helpOptionTexts(help), places: region ? regionPlaces(region) : undefined,
    limit: w.fetch,
  });
  // The database narrows by the localities of the region; the longest name decides ("عرعرة النقب" is the south)
  const members = (region ? rows.filter((m) => regionOf(m.city) === region) : rows).slice(0, w.size);
  const N = guidance[locale].next;
  // No "mentors" block above the list since the review of 16 Nov 2026 (UX-11): it showed one card and "See all",
  // the same as the "Mentors" chip, and pushed the first member below the fold on a phone.
  const filtered = f !== "all" || !!sector || !!region || help !== null;
  const me = !filtered && !query ? await repo.getMember(v.id, v.id).catch(() => null) : null;
  const day = jerusalemToday();
  const sorted = query ? members : orderBlocks(members, (block) => [...block].sort((a, z) => dayHash(`${v.id}|${day}|${z.id}`) - dayHash(`${v.id}|${day}|${a.id}`)), MEMBERS_STEP);
  // Helped counts for every row shown (up to 1,500 with Show more), in one call
  const stats = sorted.length ? await repo.memberStats(sorted.map((m) => m.id)) : {};
  const b = `/${locale}/app`;
  // The address of this list with some values changed; an empty value drops that filter
  type Pick = { f?: string; s?: string; r?: string; h?: string; more?: number };
  const href = (o: Pick = {}) => {
    const x = { f, s: sector, r: region ?? "", h: help === null ? "" : String(help), ...o };
    const s = new URLSearchParams({
      ...(query ? { q: query } : {}), ...(x.f && x.f !== "all" ? { f: x.f } : {}), ...(x.s ? { s: x.s } : {}), ...(x.r ? { r: x.r } : {}),
      ...(x.h ? { h: x.h } : {}), ...(o.more ? { more: String(o.more) } : {}),
    }).toString();
    return `${b}/members${s ? `?${s}` : ""}`;
  };
  const F = guidance[locale].find;
  const HO = onboarding[locale].help.options;
  const kept = { ...(f !== "all" ? { f } : {}), ...(sector ? { s: sector } : {}), ...(region ? { r: region } : {}), ...(help !== null ? { h: String(help) } : {}) };
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title={S.members} />
      <CommunityTabs base={b} S={S} active="members" />
      <FirstHint id="members" text={guidance[locale].hub.hints.members} ok={guidance[locale].hub.hints.ok} />
      <SearchBox defaultValue={query} placeholder={M.members.search} hidden={kept} clear={F.clearSearch} />
      <Filters
        chips={[
          { href: href({ f: "all", s: "", r: "", h: "" }), label: M.jobs.all, on: !filtered },
          { href: href({ f: f === "mentors" ? "all" : "mentors" }), label: M.members.mentors, on: f === "mentors" },
          ...(v.company_id ? [{ href: href({ f: f === "company" ? "all" : "company" }), label: M.companies.yourCompany, on: f === "company" }] : []),
        ]}
        selects={[
          { label: F.field, value: sector, testid: "filter-field", options: [{ value: "", label: F.allFields, href: href({ s: "" }) }, ...sectors.map((o) => ({ value: o.value, label: o.label, href: href({ s: o.value }) }))] },
          { label: F.region, value: region ?? "", testid: "filter-region", options: [{ value: "", label: F.allRegions, href: href({ r: "" }) }, ...REGIONS.map((r) => ({ value: r, label: N.regions[r], href: href({ r }) }))] },
          { label: F.helps, value: help === null ? "" : String(help), testid: "filter-help", options: [{ value: "", label: F.anyHelp, href: href({ h: "" }) }, ...HELP_FILTERS.map((i) => ({ value: String(i), label: HO[i], href: href({ h: String(i) }) }))] },
        ]}
        clear={filtered ? { href: href({ f: "all", s: "", r: "", h: "" }), label: F.clear } : null}
        fold={{ label: M.jobs.moreFilters, open: !!sector || !!region || help !== null }}
      />
      <ResultStatus count={(query || filtered) && sorted.length > 0 && !w.hasMore(rows.length) ? count(locale, "member", sorted.length) : undefined}
        empty={sorted.length ? undefined : M.members.empty} />
      {sorted.length ? (
        <>
          <div className="list" data-testid="member-list">{sorted.map((m) => <PersonRow key={m.id} m={m} locale={locale} M={M} stats={stats[m.id]} field={fieldOf(m.sector)} city={cityOf(m.city)} />)}</div>
          {/* The member's own card, under the list (Mostafa, 15 Nov 2026: "when you go to the member list, you don't
              see yourself ... maybe at the bottom of the list"). It shows what the others see of them and opens the
              profile as members see it. Only on the plain list: a search or a filter lists other people. */}
          {me && (
            <div className="list mt-4" data-testid="member-self">
              <PersonRow m={me} locale={locale} M={M} field={fieldOf(me.sector)} city={cityOf(me.city)} href={`${b}/members/${me.id}?preview=1`} you={guidance[locale].find.you} />
            </div>
          )}
        </>
      ) : <EmptyState title={M.members.empty} text={guidance[locale].empty.members} action={
        <span className="flex flex-wrap justify-center gap-2">
          <Link href={`${b}/mashbakni${query ? `?q=${encodeURIComponent(query)}` : ""}`} className="btn btn-secondary">{guidance[locale].empty.askMashbakni}</Link>
          {/* No one found: a ready "I need" post (item 28) */}
          {(query || region) && <Link href={`${b}/asks/new?kind=ask&title=${encodeURIComponent(N.membersStarter.replace("{q}", query || N.regions[region!]))}`} className="btn btn-outline" data-testid="members-starter">{N.membersStarterCta}</Link>}
        </span>
      } />}
      {w.hasMore(rows.length) && (
        <div className="mt-4 flex justify-center"><Link href={href({ more: w.more + 1 })} scroll={false} data-testid="show-more" className="btn btn-outline">{M.jobs.more}</Link></div>
      )}
    </div>
  );
}
