import { notFound } from "next/navigation";
import { PageTitle } from "@/components/shell/page";
import { PersonRow } from "@/components/v2";
import { tr } from "@/i18n/config";
import { memberDict } from "@/i18n/member";
import guidance from "@/i18n/messages/guidance.json";
import { repo } from "@/lib/data";
import { orderGoing } from "@/lib/going";
import { fieldLabel, listLabel } from "@/lib/member-labels";
import { memberTitle } from "@/lib/member-titles";
import { pageLocale } from "@/lib/page";
import { requireMember } from "@/lib/session";

// Who's coming, the full list (PLAN D124, Mostafa 14 Dec 2026): members registered for an upcoming event who show their
// name, the people the viewer knows first, then their field, then the newest. The database decides who is listed and
// who may see the list (event_going, migration 0055); a member with no access gets an empty list, never another's names.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const generateMetadata = memberTitle((l) => guidance[l].hub.going.title);

export default async function EventGoing({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, t } = await pageLocale(params);
  const v = await requireMember(locale);
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const e = await repo.getEvent(id, v.id);
  if (!e || e.status !== "published") notFound();
  const people = orderGoing(await repo.eventGoing(e.id, v.id).catch(() => []), v);
  const dropdowns = people.length ? await repo.listDropdowns().catch(() => []) : [];
  const G = guidance[locale].hub.going;
  return (
    <div className="mx-auto max-w-3xl" data-testid="going-page">
      <PageTitle title={G.title} sub={tr(e.title, locale)} back={{ href: `/${locale}/app/events/${e.id}`, label: t.common.back }} />
      <p className="t-small mb-3">{G.sub}</p>
      {people.length > 0 && (
        <div className="list">{people.map((m) => <PersonRow key={m.id} m={m} locale={locale} M={memberDict[locale]} field={fieldLabel(dropdowns, m, locale)} city={listLabel(dropdowns, "CITY", m.city, locale)} />)}</div>
      )}
    </div>
  );
}
