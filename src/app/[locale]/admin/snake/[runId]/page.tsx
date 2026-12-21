import { notFound } from "next/navigation";
import Link from "next/link";
import { SnakeReplay } from "@/components/site/SnakeReplay";
import { pagesDict } from "@/i18n/pages";
import { pageLocale } from "@/lib/page";
import { requireAdmin } from "@/lib/session";
import { snakeRunForReview } from "@/server/snake";

// Admin: replay a Snake run before the winner is named (the scoreboard links here for admins). The database gives
// the run's seed to admins only (snake_run_for_review, migration 0057).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SnakeRunReview({ params }: { params: Promise<{ locale: string; runId: string }> }) {
  const { locale } = await pageLocale(params);
  const v = await requireAdmin(locale);
  const { runId } = await params;
  if (!UUID.test(runId)) notFound();
  const run = await snakeRunForReview(v.id, runId);
  if (!run || run.ticks === null) notFound();
  const S = pagesDict[locale].snake;
  return (
    <div className="mx-auto max-w-3xl">
      <Link href={`/${locale}/snake`} className="mb-4 inline-flex h-11 items-center text-[14px] text-ink-2 hover:text-navy">{S.reviewBack}</Link>
      <h1 className="t-h1">{S.reviewTitle}</h1>
      <p className="t-small mt-1 max-w-[60ch]">{S.reviewNote}</p>
      <SnakeReplay S={S} locale={locale} run={run} />
    </div>
  );
}
