import "server-only";
import sharp from "sharp";

// The share card of a public event page (review 16 Nov 2026, SEO-03): share previews (WhatsApp, LinkedIn, Facebook)
// want a 1.91:1 JPEG. Since D71 a cover keeps its own shape, so a vertical poster declared as 1200x630 was cropped to a
// strip. The whole cover is placed on a white 1200x630 canvas instead. EXIF-rotated, metadata stripped, as images.ts.

const MAX_PIXELS = 50_000_000;

/** 1200 x 630 JPEG with the whole image contained on white. Rejects non-images with Error("image"). */
export async function toShareCard(input: Buffer): Promise<Buffer> {
  try {
    const img = sharp(input, { failOn: "error", limitInputPixels: MAX_PIXELS });
    const meta = await img.metadata();
    if (!meta.width || !meta.height || !meta.format || meta.format === "svg") throw new Error("image");
    return await img
      .rotate()
      .resize(1200, 630, { fit: "contain", background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new Error("image");
  }
}
