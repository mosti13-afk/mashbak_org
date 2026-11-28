import { readFileSync } from "node:fs";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { toAvatar, toCover } from "@/server/storage/images";

// Avatar and cover processing (docs/plans/M3.md decision 9, Q25 B): the avatar is cropped, the event photo is kept
// whole; WebP, metadata (GPS) stripped.
const fixture = (f: string) => readFileSync(`tests/fixtures/uploads/${f}`);

describe("toAvatar", () => {
  it("crops a 3000 x 2000 JPEG with EXIF GPS to a 512 x 512 WebP without EXIF", async () => {
    const input = fixture("photo.jpg");
    expect((await sharp(input).metadata()).exif).toBeDefined();
    const out = await toAvatar(input);
    const m = await sharp(out).metadata();
    expect([m.format, m.width, m.height]).toEqual(["webp", 512, 512]);
    expect(m.exif).toBeUndefined();
    expect(out.includes(Buffer.from([0x25, 0x88]))).toBe(false);
  });

  it("accepts a PNG", async () => {
    const m = await sharp(await toAvatar(fixture("photo.png"))).metadata();
    expect([m.format, m.width, m.height]).toEqual(["webp", 512, 512]);
  });

  it("rejects a text file renamed .jpg and an SVG", async () => {
    await expect(toAvatar(fixture("not-image.jpg"))).rejects.toThrow("image");
    await expect(toAvatar(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'))).rejects.toThrow("image");
  });
});

describe("toCover", () => {
  // The photo is kept whole (Mostafa, 15 Nov 2026: "whether vertical, horizontal, whatever size it is, make it fit");
  // before: a 1600 x 900 crop
  const made = (width: number, height: number) => sharp({ create: { width, height, channels: 3, background: "#0b4a6f" } }).jpeg().toBuffer();
  const size = async (b: Buffer) => { const m = await sharp(b).metadata(); return [m.format, m.width, m.height]; };

  it("keeps a wide photo whole: 3000 x 2000 becomes 1600 x 1067 WebP without EXIF", async () => {
    const out = await toCover(fixture("photo.jpg"));
    expect(await size(out)).toEqual(["webp", 1600, 1067]);
    expect((await sharp(out).metadata()).exif).toBeUndefined();
  });

  it("keeps a vertical poster vertical, and a square photo square", async () => {
    expect(await size(await toCover(await made(1080, 1920)))).toEqual(["webp", 900, 1600]);
    expect(await size(await toCover(await made(2400, 2400)))).toEqual(["webp", 1600, 1600]);
  });

  it("never enlarges a small photo", async () => {
    expect(await size(await toCover(await made(640, 800)))).toEqual(["webp", 640, 800]);
  });

  it("rejects a text file", async () => {
    await expect(toCover(fixture("not-image.jpg"))).rejects.toThrow("image");
  });
});
