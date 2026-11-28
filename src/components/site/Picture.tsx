import type { ImgHTMLAttributes } from "react";

/** The WebP versions that sit next to a site photo: `<name>-<width>.webp` (made once with sharp, see docs/PLAN.md D57). */
const SETS: Record<string, number[]> = {
  "/media/home/community.jpg": [480, 800, 1040],
  "/media/home/meetup.jpg": [480, 900],
  "/media/about/01a1a08e-a51a-731b-9ed5-122a8f4fd978.jpg": [480, 800, 1200],
  "/media/about/01a1a0b0-e8bf-75fa-a067-46e27261fd76.jpg": [480, 800, 1200],
  "/media/about/01a1a0b1-93d4-72bd-bf39-8b49047ca7ea.jpg": [480, 800, 1200],
};

/** `srcset` of the WebP versions of a site photo, or undefined when it has none (an admin's own upload, another address). */
export function webpSrcSet(src: string): string | undefined {
  const widths = SETS[src];
  return widths?.map((w) => `${src.replace(/\.jpg$/, "")}-${w}.webp ${w}w`).join(", ");
}

/**
 * A site photo: WebP in the size the screen needs, with the original JPEG as the fallback (site review, 13 Nov 2026:
 * the hero photo was the slowest thing on the phone home page). `sizes` says how wide the photo is shown. An image
 * without WebP versions renders as a plain <img>.
 */
export function Picture({ src, sizes, alt, ...img }: { src: string; sizes: string; alt: string } & Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "sizes" | "alt" | "srcSet">) {
  const set = webpSrcSet(src);
  // eslint-disable-next-line @next/next/no-img-element
  const image = <img src={src} alt={alt} {...img} />;
  if (!set) return image;
  return (
    <picture>
      <source type="image/webp" srcSet={set} sizes={sizes} />
      {image}
    </picture>
  );
}
