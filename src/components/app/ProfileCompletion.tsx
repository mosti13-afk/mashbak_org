import { CircleUserRound, X } from "lucide-react";
import type { ReactNode } from "react";
import Link from "next/link";
import { Chevron } from "@/components/shell/page";
import type { CompletionItem } from "@/lib/profile-completion";

export type CompletionCopy = { title: string; why: string; missing: string; done: string; pick: string; more: string; hide?: string; items: Record<CompletionItem, string> };

type Props = {
  percent: number; missing: CompletionItem[]; copy: CompletionCopy; sep: string; slim?: boolean;
  /** Where each missing item is filled in (D104): every item is its own link, so the member picks what to add first. */
  itemHref?: (k: CompletionItem) => string;
  /** Without `itemHref`: the whole card is one link (the first missing part). With it on the home page: "all of it". */
  href?: string;
  /** The home bar can be put away for two weeks (PLAN D111): hidden fields of the form whose button is the X. */
  hide?: { action: (f: FormData) => Promise<void>; fields: ReactNode };
};

/** The bar fills from empty when the card appears, and each missing item settles into place after it (D104, Mostafa
 *  29 Nov 2026: "more animated"). Transform only, so the text keeps its full colour; reduced motion stops both. */
function Bar({ percent, label, thin }: { percent: number; label: string; thin?: boolean }) {
  return (
    <span className={`block ${thin ? "mt-1.5 h-1.5" : "mt-2 h-2"} overflow-hidden rounded-full bg-sky`} role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <span className="completion-fill block h-full rounded-full bg-green-deep" style={{ width: `${Math.max(percent, 4)}%` }} />
    </span>
  );
}

function Items({ missing, copy, itemHref, max }: { missing: CompletionItem[]; copy: CompletionCopy; itemHref: (k: CompletionItem) => string; max?: number }) {
  const shown = max ? missing.slice(0, max) : missing;
  return (
    <ul className="mt-2 flex flex-wrap gap-x-2 gap-y-2.5" data-testid="completion-items">
      {shown.map((k, i) => (
        <li key={k} className="completion-chip" style={{ animationDelay: `${0.35 + i * 0.06}s` }}>
          <Link href={itemHref(k)} className="chip font-bold text-navy hover:border-navy" data-testid={`completion-item-${k}`}>
            <span aria-hidden className="text-green-deep">+</span>{copy.items[k]}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** D116 (UI-10): on the Profile page the first three missing parts are rows with a 56 px tap area (nine chips at once
 *  before); the rest open under "everything your profile is missing". Each part is still its own link. */
function Steps({ missing, copy, itemHref }: { missing: CompletionItem[]; copy: CompletionCopy; itemHref: (k: CompletionItem) => string }) {
  const first = missing.slice(0, 3);
  const rest = missing.slice(3);
  return (
    <>
      <ul className="mt-3 overflow-hidden rounded-xl border border-line" data-testid="completion-items">
        {first.map((k, i) => (
          <li key={k} className="completion-chip border-line [&+&]:border-t" style={{ animationDelay: `${0.35 + i * 0.06}s` }}>
            <Link href={itemHref(k)} className="flex min-h-14 items-center gap-3 px-3 text-[16px] font-bold text-ink hover:bg-sky active:bg-sky" data-testid={`completion-item-${k}`}>
              <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-mint-soft text-[20px] leading-none text-green-deep">+</span>
              <span className="min-w-0 flex-1">{copy.items[k]}</span>
              <Chevron />
            </Link>
          </li>
        ))}
      </ul>
      {rest.length > 0 && (
        <details className="group mt-2" data-testid="completion-rest">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-[14px] font-bold text-navy [&::-webkit-details-marker]:hidden">
            {copy.more} <span dir="ltr">({rest.length})</span>
          </summary>
          <Items missing={rest} copy={copy} itemHref={itemHref} />
        </details>
      )}
    </>
  );
}

/** The profile completion bar (PLAN D81): how full the profile is, why it matters, and what is still missing. */
export function ProfileCompletion({ percent, missing, copy, href, sep, slim, itemHref, hide }: Props) {
  const full = percent >= 100;
  // The home page (D101): one line under the greeting, where it is seen, in place of a card at the end of the page
  if (slim) {
    if (itemHref) {
      return (
        <div className="mb-4 rounded-xl border border-line bg-white px-4 py-2.5 text-ink" data-testid="profile-completion">
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-[14px] font-bold leading-6 text-ink">{copy.title}</span>
            <span className="shrink-0 text-[14px] font-bold text-navy" dir="ltr" data-testid="completion-percent">{percent}%</span>
            {hide && copy.hide && (
              <form action={hide.action} className="-my-2 -me-3 shrink-0">
                {hide.fields}
                <button className="tap flex h-11 w-11 items-center justify-center rounded-xl text-mist hover:text-navy" aria-label={copy.hide} title={copy.hide} data-testid="completion-hide"><X className="h-5 w-5" aria-hidden /></button>
              </form>
            )}
          </span>
          <Bar percent={percent} label={copy.title} thin />
          <Items missing={missing} copy={copy} itemHref={itemHref} max={3} />
          {missing.length > 3 && href && <Link href={href} className="mt-1 inline-flex min-h-11 items-center text-[14px] font-bold text-navy hover:underline" data-testid="completion-more">{copy.more}</Link>}
        </div>
      );
    }
    if (href) {
      return (
        <Link href={href} className="mb-4 block rounded-xl border border-line bg-white px-4 py-2.5 text-ink hover:border-navy" data-testid="profile-completion">
          <span className="flex items-center gap-2">
            <span className="min-w-0 flex-1 text-[14px] font-bold leading-6 text-ink">{copy.title}</span>
            <span className="shrink-0 text-[14px] font-bold text-navy" dir="ltr" data-testid="completion-percent">{percent}%</span>
            <Chevron />
          </span>
          <span className="block text-[14px] leading-6 text-ink-2" data-testid="completion-missing">{copy.missing.replace("{x}", missing.slice(0, 2).map((k) => copy.items[k]).join(sep))}</span>
          <Bar percent={percent} label={copy.title} thin />
        </Link>
      );
    }
  }
  const linked = !!href && !itemHref;
  const body = (
    <>
      <div className="flex items-center gap-3">
        <CircleUserRound className="h-6 w-6 shrink-0 text-green-deep" strokeWidth={1.6} aria-hidden />
        <span className="min-w-0 flex-1 text-[16px] font-bold leading-6 text-ink">{full ? copy.done : copy.title}</span>
        <span className="shrink-0 text-[14px] font-bold text-navy" dir="ltr" data-testid="completion-percent">{percent}%</span>
        {linked && <Chevron />}
      </div>
      <Bar percent={percent} label={copy.title} />
      {!full && (
        <>
          <p className="mt-2 text-[14px] leading-6 text-ink-2">{copy.why}</p>
          {itemHref
            ? <><p className="mt-1 text-[14px] font-bold leading-6 text-ink">{copy.pick}</p><Steps missing={missing} copy={copy} itemHref={itemHref} /></>
            : <p className="mt-1 text-[14px] font-bold leading-6 text-ink" data-testid="completion-missing">{copy.missing.replace("{x}", missing.slice(0, 3).map((k) => copy.items[k]).join(sep))}</p>}
        </>
      )}
    </>
  );
  const box = "block rounded-[20px] border border-line bg-white px-4 py-3";
  return linked
    ? <Link href={href} className={`${box} text-ink hover:border-navy`} data-testid="profile-completion">{body}</Link>
    : <section className={`${box} mb-4`} data-testid="profile-completion">{body}</section>;
}
