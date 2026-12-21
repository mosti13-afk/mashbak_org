import clsx from "clsx";
import Link from "next/link";
import { SnakeGame, type SnakeAccess } from "@/components/site/SnakeGame";
import { pagesDict } from "@/i18n/pages";
import { pageLocale, type LocaleParams } from "@/lib/page";
import { staticPageMetadata } from "@/lib/seo";
import { getViewer } from "@/lib/session";
import { snakeBoard, snakeEvent, snakeLeftToday, snakeMyEvent, snakeOpen } from "@/server/snake";

// Snake on the old phone, with a scoreboard (Mustafa, 21 Dec 2026). The page is public, and the game opens for members
// registered for the event that has it (migration 0057, server/actions/snake.ts); everyone else sees the snake play by
// itself and the way in. The conference block is the one on /how-many-clicks.

export async function generateMetadata({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  return staticPageMetadata(locale, "snake", "/snake");
}

export default async function SnakePage({ params }: LocaleParams) {
  const { locale } = await pageLocale(params);
  const S = pagesDict[locale].snake;
  const C = pagesDict[locale].clicks;
  const viewer = await getViewer();
  const active = viewer?.status === "active";
  const [myEvent, event, board, leftToday] = await Promise.all([
    active ? snakeMyEvent(viewer.id) : null,
    snakeEvent(),
    snakeBoard(viewer?.id ?? null),
    active ? snakeLeftToday(viewer.id) : 0,
  ]);
  const access: SnakeAccess = !viewer ? "guest" : !active ? "pending" : myEvent ? "player" : "not_registered";
  // The way in for a member who has not registered: the event's page, or the events list before it is published.
  const eventHref = event ? (viewer ? `/${locale}/app/events/${event}` : `/${locale}/events/${event}`) : `/${locale}/${viewer ? "app/" : ""}events`;
  const myBest = board.find((l) => l.isMe)?.score ?? null;
  const fill = (tpl: string, values: Record<string, string>) =>
    tpl.split(/(\{\w+\})/).map((part, i) => {
      const v = /^\{(\w+)\}$/.exec(part)?.[1];
      return v && values[v] ? <span key={i} dir="ltr">{values[v]}</span> : part;
    });
  return (
    <div className="bg-[#e9eae6] text-ink">
      <div className="mx-auto max-w-[980px] px-4 pb-10 pt-4 sm:px-5">
        <div className="mb-2 flex justify-start max-md:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/media/how-many-clicks/wordmark.png" alt={C.wordmark} width={306} height={101} className="h-8 w-auto" />
        </div>

        <SnakeGame S={S} locale={locale} access={access} open={snakeOpen()} initialBoard={board} myBest={myBest} leftToday={leftToday} eventHref={eventHref} />

        <section className="mt-8 flex flex-wrap items-center justify-between gap-x-9 gap-y-6 border-t-[3px] border-dotted border-mint pt-7" aria-label={C.confTitle}>
          <div className="flex items-center gap-[18px] md:gap-7">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/media/how-many-clicks/lockup.png" alt={C.lockupAlt} width={520} height={608} className="block h-auto w-[112px] md:w-[150px]" />
            <p className="m-0 text-[16px] leading-[1.7]">
              <strong className="text-[20px] font-extrabold text-green-deep">{C.confTitle}</strong>
              <br />
              {fill(C.confDate, { date: "15.1.27" })}
              <br />
              {fill(C.confTime, { from: "9:00", to: "15:00" })}
              <br />
              {C.confWhere}
            </p>
          </div>
          <Link href={`/${locale}/application?for=conference`} className={clsx("btn btn-primary btn-lg max-md:w-full", locale === "ar" && "pb-[3px]")}>{C.cta}</Link>
        </section>
      </div>
    </div>
  );
}
