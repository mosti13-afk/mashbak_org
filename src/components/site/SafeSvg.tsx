import clsx from "clsx";
import { sanitizeSvg } from "@/lib/schemas/svg";

/**
 * Admin-provided icons are plain SVG (docs/plans/M2.md decision 18, review R11). The same allow-list sanitizer as the
 * settings schema runs again at render time, and only its re-serialised output reaches the page.
 */
export function isSafeSvg(svg: string | null | undefined): svg is string {
  return !!svg && !!sanitizeSvg(svg);
}

export function SafeSvg({ svg, className }: { svg?: string | null; className?: string }) {
  const clean = sanitizeSvg(svg);
  if (!clean) return null;
  return <span aria-hidden className={clsx("inline-flex [&_svg]:h-full [&_svg]:w-full", className)} dangerouslySetInnerHTML={{ __html: clean }} />;
}
