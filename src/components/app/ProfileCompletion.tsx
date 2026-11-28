import { CircleUserRound } from "lucide-react";
import Link from "next/link";
import { Chevron } from "@/components/shell/page";
import type { CompletionItem } from "@/lib/profile-completion";

export type CompletionCopy = { title: string; why: string; missing: string; done: string; items: Record<CompletionItem, string> };

/** The profile completion bar (PLAN D81): how full the profile is, why it matters, and the first things missing.
 *  `href` makes the whole card a link (home page); without it the card sits on the profile editor. */
export function ProfileCompletion({ percent, missing, copy, href, sep, slim }: { percent: number; missing: CompletionItem[]; copy: CompletionCopy; href?: string; sep: string; slim?: boolean }) {
  const full = percent >= 100;
  // The home page (D101): one line under the greeting, where it is seen, in place of a card at the end of the page
  if (slim && href) {
    return (
      <Link href={href} className="mb-4 block rounded-xl border border-line bg-white px-4 py-2.5 text-ink hover:border-navy" data-testid="profile-completion">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 text-[14px] font-bold leading-6 text-ink">{copy.title}</span>
          <span className="shrink-0 text-[14px] font-bold text-navy" dir="ltr" data-testid="completion-percent">{percent}%</span>
          <Chevron />
        </span>
        <span className="block text-[14px] leading-6 text-ink-2" data-testid="completion-missing">{copy.missing.replace("{x}", missing.slice(0, 2).map((k) => copy.items[k]).join(sep))}</span>
        <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-sky" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={copy.title}>
          <span className="block h-full rounded-full bg-green-deep" style={{ width: `${Math.max(percent, 4)}%` }} />
        </span>
      </Link>
    );
  }
  const body = (
    <>
      <div className="flex items-center gap-3">
        <CircleUserRound className="h-6 w-6 shrink-0 text-green-deep" strokeWidth={1.6} aria-hidden />
        <span className="min-w-0 flex-1 text-[16px] font-bold leading-6 text-ink">{full ? copy.done : copy.title}</span>
        <span className="shrink-0 text-[14px] font-bold text-navy" dir="ltr" data-testid="completion-percent">{percent}%</span>
        {href && <Chevron />}
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-sky" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={copy.title}>
        <div className="h-full rounded-full bg-green-deep" style={{ width: `${Math.max(percent, 4)}%` }} />
      </div>
      {!full && (
        <>
          <p className="mt-2 text-[14px] leading-6 text-ink-2">{copy.why}</p>
          <p className="mt-1 text-[14px] font-bold leading-6 text-ink" data-testid="completion-missing">{copy.missing.replace("{x}", missing.slice(0, 3).map((k) => copy.items[k]).join(sep))}</p>
        </>
      )}
    </>
  );
  const box = "block rounded-[20px] border border-line bg-white px-4 py-3";
  return href
    ? <Link href={href} className={`${box} text-ink hover:border-navy`} data-testid="profile-completion">{body}</Link>
    : <section className={`${box} mb-4`} data-testid="profile-completion">{body}</section>;
}
