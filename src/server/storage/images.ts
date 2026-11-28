import "server-only";
import sharp, { type Sharp } from "sharp";

// Image processing with sharp (docs/plans/M3.md decision 9). sharp drops all metadata (EXIF, GPS, ICC) unless asked
// to keep it, so the output carries no location. rotate() without arguments applies the EXIF orientation first.

const MAX_PIXELS = 50_000_000;

async function decode(input: Buffer): Promise<Sharp> {
  try {
    const img = sharp(input, { failOn: "error", limitInputPixels: MAX_PIXELS });
    const meta = await img.metadata();
    if (!meta.width || !meta.height || !meta.format || meta.format === "svg") throw new Error("image");
    return img;
  } catch {
    throw new Error("image");
  }
}

async function render(p: Sharp): Promise<Buffer> {
  try {
    return await p.toBuffer();
  } catch {
    throw new Error("image");
  }
}

/** EXIF-rotated, 512 x 512 attention crop, WebP quality 80, metadata stripped. Rejects non-images with Error("image"). */
export async function toAvatar(input: Buffer): Promise<Buffer> {
  const img = await decode(input);
  return render(img.rotate().resize(512, 512, { fit: "cover", position: "attention" }).webp({ quality: 80 }));
}

/**
 * An event's photo: EXIF-rotated, kept whole in its own proportions, at most 1600 px on its longer side and never
 * enlarged, WebP, metadata stripped. Until 15 Nov 2026 it was cut to 1600 x 900, so a vertical poster lost most of
 * itself (Mostafa: "whether vertical, horizontal, whatever size it is, make it fit"). Rejects non-images with Error("image").
 */
export async function toCover(input: Buffer): Promise<Buffer> {
  const img = await decode(input);
  return render(img.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }));
}

/** A smaller copy of an already processed photo (PERF-02, PERF-10): `cover` crops to a square (event list tiles,
 *  avatars), `inside` keeps the proportions (the event page on phones). Never enlarged. */
export async function toVariant(input: Buffer, size: number, fit: "cover" | "inside"): Promise<Buffer> {
  const img = await decode(input);
  const p = fit === "cover"
    ? img.resize(size, size, { fit: "cover", position: "attention" }).webp({ quality: size <= 160 ? 75 : 80 })
    : img.resize(size, size, { fit: "inside", withoutEnlargement: true }).webp({ quality: 78 });
  return render(p);
}

/** A company icon as kept by Mashbak: at most 128 x 128, never enlarged, WebP, metadata stripped. Rejects non-images with Error("image"). */
export async function toLogo(input: Buffer): Promise<Buffer> {
  const img = await decode(input);
  return render(img.resize(128, 128, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }));
}

/** A WhatsApp header image (PLAN D79): Meta takes JPEG or PNG up to 5 MB, so at most 1600 px wide, never enlarged,
 *  JPEG quality 82 (far below 5 MB), metadata stripped. Rejects non-images with Error("image"). */
export async function toCampaignImage(input: Buffer): Promise<Buffer> {
  const img = await decode(input);
  return render(img.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 82, mozjpeg: true }));
}
