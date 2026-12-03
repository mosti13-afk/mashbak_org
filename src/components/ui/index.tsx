import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageTitle } from "../shell/page";

export function Logo({ white = false, lazy = false, className = "", height = 40 }: { white?: boolean; lazy?: boolean; className?: string; height?: number }) {
  // The live mashbak.org logo (speech bubble with "مشبك"), stored at 168 px tall (3x the largest use, 56 px).
  // Pass `lazy` only below the fold (the footer).
  const src = white ? "/brand/logo_footer.png" : "/brand/nav_logo.png";
  const ratio = white ? 760 / 396 : 1688 / 875;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="مشبك، Mashbak" width={Math.round(height * ratio)} height={height} className={clsx("select-none", className)} style={{ height, width: "auto" }} loading={lazy ? "lazy" : undefined} />;
}

export const COIMPACT_URL = "https://co-impact.org.il";

/** The Co-Impact logo: Mashbak is a Co-Impact community (Mostafa, 14 Nov 2026). Kept quiet on purpose: one colour
    (white on navy, navy on white), always smaller than the Mashbak logo, at the edge of a screen, at most once per
    screen, and never in the member app's bars. Stored 120 px tall (3x the largest use). */
export function CoImpactLogo({ white = false, height = 24, className = "" }: { white?: boolean; height?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={white ? "/brand/coimpact_white.png" : "/brand/coimpact_navy.png"} alt="Co-Impact" width={Math.round(height * (478 / 120))} height={height} className={clsx("select-none", className)} style={{ height, width: "auto" }} loading="lazy" />;
}


/* Default avatars drawn for Mashbak (product decision 11 Nov 2026): no initials. A woman, a man, or a neutral figure
   when the gender is not known to the page. Other members' gender is not in member_profiles (docs/plans/M3.md), so
   member lists show the neutral figure until that view exposes it. Colours: navy figure, mint clothes, soft ground. */
function AvatarArt({ kind }: { kind: "female" | "male" | "neutral" }) {
  return (
    <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true" data-avatar={kind}>
      <rect width="64" height="64" fill={kind === "female" ? "#fbf1d9" : kind === "male" ? "#e9eff3" : "#eaf6ef"} />
      {kind === "female" && <path d="M17 31c0-10.5 6.5-18 15-18s15 7.5 15 18v15H17z" fill="#0a476d" />}
      <path d="M8 64c1.5-12.5 11-19 24-19s22.5 6.5 24 19z" fill={kind === "male" ? "#0a476d" : "#78bf98"} />
      {kind === "male" && <path d="M27 45l5 7 5-7z" fill="#78bf98" />}
      <rect x="27.5" y="36" width="9" height="11" rx="4.5" fill="#f2c9a5" />
      <circle cx="32" cy="27.5" r="11" fill="#f6d5b5" />
      {kind === "male" && <path d="M20.5 26.500c-.5-8 4.5-13.5 11.5-13.500s12 5 11.5 13c-3-1-5-3.5-6-6.5-3.5 3.5-10.5 6-17 7z" fill="#0a476d" />}
      {kind === "female" && <path d="M20.5 28c0-8.5 5-14 11.5-14s11.5 5.5 11.5 14c-5-1-9-4.5-10.5-8.5-2 4.5-6.5 7.5-12.5 8.500z" fill="#0a476d" />}
      {kind === "neutral" && <path d="M21 25.500c.5-7 5-11.5 11-11.500s10.5 4.5 11 11.500c-4-.5-7.5-2.5-9.5-5.5-3 3-7.5 5-12.5 5.500z" fill="#0a476d" />}
    </svg>
  );
}

export function Avatar({ src, name, size = 44, className = "", ring = false, gender }: { src?: string | null; name: string; size?: number; className?: string; ring?: boolean; gender?: string | null }) {
  return (
    <span
      className={clsx("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-mint-soft", ring && "ring-4 ring-white", className)}
      style={{ width: size, height: size }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name} className="h-full w-full object-cover" loading="lazy" />
      ) : (
        <AvatarArt kind={gender === "female" ? "female" : gender === "male" ? "male" : "neutral"} />
      )}
    </span>
  );
}

/** Admin page title (CON-09, 16 Nov 2026): the member app's PageTitle, so Admin and the app share one title block.
    The actions wrap on a phone instead of squeezing the title. */
export function PageHeader({ title, sub, actions }: { eyebrow?: string; title: string; sub?: string; actions?: ReactNode }) {
  if (!actions) return <PageTitle title={title} sub={sub} />;
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-4">
      <div className="min-w-0 flex-1 basis-72"><PageTitle title={title} sub={sub} /></div>
      <div className="-mt-2 mb-5 flex flex-wrap gap-2 sm:mt-0 sm:mb-7">{actions}</div>
    </div>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={clsx("block", className)}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint block">{hint}</span>}
    </label>
  );
}

export function Check({ name, label, defaultChecked, required }: { name: string; label: string; defaultChecked?: boolean; required?: boolean }) {
  return (
    // D116 (UI-04, UI-37): the whole row is the tap area, at least 44 px high, with a 20 px box (18 px in a 22 px row before)
    <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-[14px] text-ink">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} required={required} className="h-5 w-5 shrink-0 accent-navy" />
      <span>{label}</span>
    </label>
  );
}

/** A red notice is an alert, the others a status (A11Y-06, 16 Nov 2026), so a screen reader hears the answer to what
    the reader just did, also when the page did not reload. `id` lets a field point at it (aria-describedby). */
export function Notice({ tone = "mint", children, id }: { tone?: "mint" | "amber" | "red"; children: ReactNode; id?: string }) {
  const cls = { mint: "border-mint/40 bg-mint-soft text-green-deep", amber: "border-[#f0dca0] bg-[#fdf6e3] text-sand-ink", red: "border-[#f3c4bf] bg-[#fdeceb] text-[#8f1e18]" }[tone];
  // The answer to what the reader just did rises into place (14 Nov 2026); still under "reduce motion"
  return <div id={id} role={tone === "red" ? "alert" : "status"} className={clsx("mb-5 animate-rise rounded-xl border px-4 py-3 text-[14px] font-bold leading-6", cls)}>{children}</div>;
}

export function StatusBadge({ status, label }: { status: string; label: string }) {
  const tone =
    { approved: "badge-mint", active: "badge-mint", accepted: "badge-mint", registered: "badge-mint", attended: "badge-navy", published: "badge-mint",
      pending: "badge-amber", waitlist: "badge-amber", draft: "badge-gray", rejected: "badge-red", declined: "badge-red", suspended: "badge-red", cancelled: "badge-gray" }[status] ?? "badge-gray";
  return <span className={clsx("badge", tone)}>{label}</span>;
}

/** One tab look everywhere (UI-01, 16 Nov 2026): the member app's `.seg` switcher with the chosen tab as a white
    surface, so the one dark filled action of a screen stays the main button. With more than three tabs a phone shows
    them in two columns, so none is off the screen (Mostafa, 14 Nov 2026); from sm they are one row. `wrap` is kept
    for older callers and does nothing now. */
export function Tabs({ items }: { items: { href: string; label: string; active: boolean; count?: number }[]; wrap?: boolean }) {
  return (
    <nav data-testid="tabs" className={clsx("seg mb-5", items.length > 3 && "max-sm:grid max-sm:grid-cols-2 sm:flex-wrap")}>
      {items.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined} className={items.length > 3 ? "max-sm:h-auto max-sm:min-h-11 max-sm:whitespace-normal max-sm:py-1 max-sm:text-center max-sm:leading-5" : undefined}>
          {t.label}
          {t.count ? <span className="badge badge-mint py-0">{t.count}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function SectionTitle({ eyebrow, title, sub, center = false, light = false }: { eyebrow?: string; title: string; sub?: string; center?: boolean; light?: boolean }) {
  return (
    <div className={clsx("mb-10 max-w-2xl", center && "mx-auto text-center")}>
      {eyebrow && <p className={clsx("eyebrow mb-3", light && "text-mint")}>{eyebrow}</p>}
      <h2 className={clsx("h-display text-3xl leading-tight sm:text-4xl", light && "text-white")}>{title}</h2>
      {sub && <p className={clsx("mt-3 text-lg", light ? "text-white/75" : "text-ink-2")}>{sub}</p>}
    </div>
  );
}
