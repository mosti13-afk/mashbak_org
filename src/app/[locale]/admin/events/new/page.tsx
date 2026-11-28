import { EventForm } from "@/components/admin/EventForm";
import { BackLink } from "@/components/shell/page";
import { Notice, PageHeader } from "@/components/ui";
import { adminDict } from "@/i18n/admin";
import { adminTitle } from "@/lib/admin-meta";
import { repo } from "@/lib/data";
import { pageLocale, sp, type SearchParams } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import { num } from "@/lib/settings";
import { eventError } from "../errors";

export const generateMetadata = adminTitle((t) => t.admin.newEvent);

// New event (D4), ported from H/06-source-code/src/app/[locale]/admin/events/new/page.tsx.
export default async function NewEvent({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: SearchParams }) {
  const { locale, t } = await pageLocale(params);
  await requireAdmin(locale);
  const A = adminDict[locale];
  const err = eventError(sp((await searchParams).error), A);
  const [programs, settings] = await Promise.all([repo.listPrograms({ all: true }), repo.getSettings()]);
  return (
    <div className="mx-auto max-w-4xl">
      {/* UI-20: the one back link of the app and Admin (chevron) */}
      <BackLink href={`/${locale}/admin/events`} label={t.admin.nav.events} />
      <PageHeader title={t.admin.newEvent} />
      {err && <Notice tone="red">{err}</Notice>}
      <EventForm locale={locale} t={t} A={A} programs={programs} defaultDeadline={num(settings, "CANCELLATION_DEADLINE_HOURS", 12)} failed={!!err} />
    </div>
  );
}
