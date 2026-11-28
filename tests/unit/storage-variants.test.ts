import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteObject, putObject, readObject } from "@/server/storage";
import { toAvatar, toCover } from "@/server/storage/images";

// Review 16 Nov 2026, PERF-02 and PERF-10: a stored photo gets its small copies, a photo without them (uploaded
// before) is served whole under the copy's name, and deleting a photo deletes its copies.
let dir = "";
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "mashbak-variants-"));
  process.env.UPLOADS_DIR = dir;
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const fixture = (f: string) => readFileSync(`tests/fixtures/uploads/${f}`);
const owner = randomUUID();

describe("photo variants", () => {
  it("an event photo gets an 800 px whole copy and a 160 px square; deleting the photo deletes both", async () => {
    const file = randomUUID();
    const name = `events/${owner}/${file}.webp`;
    await putObject(name, await toCover(fixture("poster.jpg")), "image/webp");
    const mid = await readObject(`events/${owner}/${file}-800.webp`);
    const small = await readObject(`events/${owner}/${file}-160.webp`);
    const m = await sharp(mid!.body).metadata();
    expect(Math.max(m.width!, m.height!)).toBeLessThanOrEqual(800);
    expect(await sharp(small!.body).metadata()).toMatchObject({ width: 160, height: 160, format: "webp" });
    await deleteObject(name);
    expect(existsSync(path.join(dir, `events/${owner}/${file}-800.webp`))).toBe(false);
    expect(existsSync(path.join(dir, `events/${owner}/${file}-160.webp`))).toBe(false);
  });

  it("a profile photo gets a 128 px copy", async () => {
    const file = randomUUID();
    await putObject(`avatars/${owner}/${file}.webp`, await toAvatar(fixture("photo.jpg")), "image/webp");
    expect(await sharp((await readObject(`avatars/${owner}/${file}-128.webp`))!.body).metadata()).toMatchObject({ width: 128, height: 128 });
  });

  it("a copy that was never made answers with the original; a missing photo is still missing", async () => {
    const file = randomUUID();
    const name = `events/${owner}/${file}.webp`;
    const { put } = await import("@/server/storage/local");
    const body = await toCover(fixture("photo.jpg"));
    await put(name, body); // as before 16 Nov 2026: the photo alone
    expect((await readObject(`events/${owner}/${file}-160.webp`))?.body.equals(body)).toBe(true);
    expect(await readObject(`events/${owner}/${randomUUID()}-160.webp`)).toBeNull();
  });

  it("a file that is not an image is stored and gets no copies", async () => {
    const name = `avatars/${owner}/${randomUUID()}.webp`;
    await putObject(name, Buffer.from("not an image"), "image/webp");
    expect(existsSync(path.join(dir, name))).toBe(true);
    expect(existsSync(path.join(dir, name.replace(".webp", "-128.webp")))).toBe(false);
  });
});
