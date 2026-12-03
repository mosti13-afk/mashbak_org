import clsx from "clsx";
import { ChevronLeft, MessageCircle, Search, X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { MashbakniButton, type MashbakniState } from "@/components/app/MashbakniButton";
import { Buzz } from "@/components/ui/Haptics";
import { FoldOnPhone } from "./FoldOnPhone";
import { FilterSelect, LiveSearch } from "./LiveSearch";

/* Page building blocks for the member app: one large title, one primary action, quiet structure. */

export function PageTitle({ title, sub, action, back }: { title: string; sub?: string; action?: ReactNode; back?: { href: string; label: string } }) {
  return (
    <header className="mb-5 sm:mb-7">
      {back && (
        <Link href={back.href} className="mb-2 inline-flex h-11 items-center gap-1 rounded-full pe-3 text-[14px] text-ink-2 hover:text-navy">
          <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
          <span className="-ms-0.5">{back.label}</span>
        </Link>
      )}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="t-h1">{title}</h1>
          {sub && <p className="mt-1 max-w-2xl text-[16px] leading-7 text-ink-2">{sub}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </header>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="mb-3 inline-flex h-11 items-center gap-1 rounded-full pe-3 text-[14px] text-ink-2 hover:text-navy">
      <ChevronLeft className="h-5 w-5 rtl:rotate-180" /><span className="-ms-0.5">{label}</span>
    </Link>
  );
}

/** Switches between sibling pages of one section (e.g. Jobs | Companies). */
export function SectionTabs({ items, className }: { items: { href: string; label: string; active: boolean; count?: number }[]; className?: string }) {
  return (
    <nav className={clsx("seg mb-5", className)}>
      {items.map((i) => (
        <Link key={i.href} href={i.href} aria-current={i.active ? "page" : undefined}>
          {i.label}{!!i.count && <span className="dot">{i.count}</span>}
        </Link>
      ))}
    </nav>
  );
}

/** Small filter pills under a search box. */
export function FilterChips({ items }: { items: { href: string; label: string; on: boolean }[] }) {
  return (
    <div className="no-scrollbar fade-end -mx-4 -mt-1 mb-3 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-0">
      {items.map((i) => <Link key={i.href} href={i.href} aria-current={i.on ? "page" : undefined} className="chip">{i.label}</Link>)}
    </div>
  );
}

/**
 * The filters of a list page (15 Nov 2026), in two rows on the same edges as the search field: the few yes-or-no
 * choices as chips (the row scrolls on a phone), then the ones with many values (field, region, kind of help) as
 * pills that open a list, side by side, with an X that clears every filter once one is on. Every choice applies at
 * once and keeps the search and the other filters.
 * `fold`: on a phone the lists open under one "Filter" button (review 16 Nov 2026, UX-11), open while one is chosen.
 */
export function Filters({ chips, selects = [], clear, fold, extra }: {
  chips: { href: string; label: string; on: boolean; testid?: string }[];
  selects?: { label: string; value: string; options: { value: string; label: string; href: string }[]; testid?: string }[];
  clear?: { href: string; label: string } | null;
  fold?: { label: string; open: boolean; everywhere?: boolean; count?: number };
  /** More choices under the lists; with `fold` a phone opens them with the same button (the Jobs page, D101). */
  extra?: ReactNode;
}) {
  const lists = (selects.length > 0 || clear) && (
    <div className="mt-2 flex min-w-0 items-center gap-2 overflow-hidden">
      {selects.map((x) => <FilterSelect key={x.label} {...x} />)}
      {clear && (
        <Link href={clear.href} scroll={false} aria-label={clear.label} title={clear.label} data-testid="filters-clear"
          className="tap grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line bg-white text-navy hover:border-navy sm:flex sm:w-auto sm:gap-1.5 sm:px-3 sm:text-[14px] sm:font-bold">
          <X className="h-4 w-4" aria-hidden /><span className="max-sm:sr-only">{clear.label}</span>
        </Link>
      )}
    </div>
  );
  return (
    <div className="mb-4" data-testid="filters">
      <div className="no-scrollbar fade-end -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
        {chips.map((i) => <Link key={i.href + i.label} href={i.href} scroll={false} aria-current={i.on ? "page" : undefined} className="chip shrink-0" data-testid={i.testid}>{i.label}</Link>)}
      </div>
      {(lists || extra) && fold ? <FoldOnPhone label={fold.label} open={fold.open} everywhere={fold.everywhere} count={fold.count}>{lists}{extra}</FoldOnPhone> : <>{lists}{extra}</>}
    </div>
  );
}

/** One live region under the filters, always in the page (review 16 Nov 2026, A11Y-11): a screen reader hears the
 *  number of results after each search, or that there are none. `count` is shown; `empty` is only spoken (the empty
 *  state below says it on screen). */
export function ResultStatus({ count, empty }: { count?: string; empty?: string }) {
  return <p role="status" className={count ? "t-small mb-2 px-1" : "sr-only"} data-testid={count ? "result-count" : undefined}>{count || empty || ""}</p>;
}

/** The search field of a list page. It searches while the member types (LiveSearch, 15 Nov 2026); with `action`
    (another page answers, as on the member home) it is a plain form that goes there on Enter. */
export function SearchBox({ name = "q", defaultValue, placeholder, hidden, action, clear = "×" }: { name?: string; defaultValue?: string; placeholder: string; hidden?: Record<string, string>; action?: string; clear?: string }) {
  if (!action) return <LiveSearch name={name} defaultValue={defaultValue} placeholder={placeholder} hidden={hidden} clear={clear} />;
  return (
    <form className="mb-3" role="search" action={action}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label className="relative block">
        <Search className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-mist" />
        <input name={name} defaultValue={defaultValue} placeholder={placeholder} aria-label={placeholder} className="search" enterKeyHint="search" />
      </label>
    </form>
  );
}

/** D116 (UI-24): the moment something finished (a request sent, a seat booked): Mashbakni with its "answered" face,
 *  one line, the next step, and a short success vibration on Android. Arrives in the base time; announced politely. */
export function DoneCard({ title, text, actions, testid = "done-card" }: { title: string; text?: string; actions?: ReactNode; testid?: string }) {
  return (
    <section role="status" className="toast-in mb-4 flex items-start gap-3 rounded-[20px] border border-line bg-mint-soft p-4" data-testid={testid}>
      <span aria-hidden className="shrink-0"><MashbakniButton state="answered" size={48} still label={title} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[16px] font-bold leading-6 text-ink">{title}</p>
        {text && <p className="mt-0.5 text-[14px] leading-6 text-ink-2">{text}</p>}
        {actions && <div className="mt-1 flex flex-wrap items-center gap-x-5">{actions}</div>}
      </div>
      <Buzz kind="success" />
    </section>
  );
}

// D116 (UI-13): `face` shows Mashbakni with one of its approved faces in place of the speech-bubble icon
export function EmptyState({ title, text, action, face }: { title: string; text?: string; action?: ReactNode; face?: MashbakniState }) {
  return (
    <div className="flex flex-col items-center rounded-[20px] border border-dashed border-line bg-white px-6 py-12 text-center">
      {face
        ? <span aria-hidden><MashbakniButton state={face} size={56} still label={title} /></span>
        : <span className="grid h-14 w-14 place-items-center rounded-[20px] bg-mint-soft text-navy"><MessageCircle className="h-6 w-6" strokeWidth={1.7} /></span>}
      <p className="mt-4 text-[16px] font-bold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-[14px] leading-6 text-ink-2">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SectionHeader({ title, href, more }: { title: string; href?: string; more?: string }) {
  return (
    <div className="mb-3 mt-8 flex items-center justify-between gap-3 first:mt-0">
      <h2 className="t-h2">{title}</h2>
      {href && more && <Link href={href} className="-my-2 flex min-h-11 shrink-0 items-center whitespace-nowrap px-1 text-[14px] font-bold text-navy hover:underline">{more}</Link>}
    </div>
  );
}

export const Chevron = () => <ChevronLeft className="h-5 w-5 shrink-0 text-line ltr:rotate-180" />;
