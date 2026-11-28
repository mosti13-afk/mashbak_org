import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteObject, deletePrefix, putObject, readObject, signedReadUrl, storageDriver } from "@/server/storage";
import { signToken, verifyToken } from "@/server/storage/local";
import { isObjectName, isPrefix, logoObject, mediaUrl, objectFromMediaUrl } from "@/server/storage/names";

// Local storage driver (docs/plans/M3.md decision 9): tests never touch the bucket.
let dir = "";
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "mashbak-storage-"));
  process.env.UPLOADS_DIR = dir;
  process.env.SESSION_SECRET ??= "unit-session-secret-0123456789abcdef0123";
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const member = randomUUID();
const obj = (kind = "cvs", ext = "pdf") => `${kind}/${member}/${randomUUID()}.${ext}`;

describe("object names", () => {
  it("accepts the three prefixes with uuid owner and file", () => {
    expect(isObjectName(obj("avatars", "webp"))).toBe(true);
    expect(isObjectName(obj("cvs", "pdf"))).toBe(true);
    expect(isObjectName(obj("events", "webp"))).toBe(true);
    expect(isPrefix(`avatars/${member}/`)).toBe(true);
  });

  it("refuses traversal, other prefixes and extensions", () => {
    for (const bad of [`../${obj()}`, `cvs/${member}/../../etc/passwd`, `tmp/${member}/${randomUUID()}.pdf`, `cvs/${member}/${randomUUID()}.exe`, `cvs/x/${randomUUID()}.pdf`, `/cvs/${member}/${randomUUID()}.pdf`]) {
      expect(isObjectName(bad), bad).toBe(false);
    }
    expect(isPrefix("avatars/")).toBe(false);
    expect(isPrefix(`avatars/${member}/../`)).toBe(false);
  });

  it("maps media URLs to objects and back", () => {
    const o = obj("avatars", "webp");
    expect(objectFromMediaUrl(mediaUrl(o))).toBe(o);
    expect(objectFromMediaUrl("https://example.com/a.webp")).toBeNull();
    expect(objectFromMediaUrl(`/api/media/avatar/${member}/..%2f..%2fx.webp`)).toBeNull();
  });
});

describe("local driver", () => {
  it("is the driver when UPLOADS_BUCKET is empty", () => {
    expect(storageDriver()).toBe("local");
  });

  it("puts, reads and deletes an object; missing objects are fine", async () => {
    const o = obj();
    await putObject(o, Buffer.from("%PDF-1.4 test"), "application/pdf");
    expect(existsSync(path.join(dir, o))).toBe(true);
    const r = await readObject(o);
    expect(r?.body.toString()).toBe("%PDF-1.4 test");
    expect(r?.contentType).toBe("application/pdf");
    await deleteObject(o);
    expect(await readObject(o)).toBeNull();
    await expect(deleteObject(o)).resolves.toBeUndefined();
  });

  it("deletes a prefix and counts the objects", async () => {
    await putObject(obj("avatars", "webp"), Buffer.from("a"), "image/webp");
    await putObject(obj("avatars", "webp"), Buffer.from("b"), "image/webp");
    expect(await deletePrefix(`avatars/${member}/`)).toBe(2);
    expect(await deletePrefix(`avatars/${member}/`)).toBe(0);
  });

  it("refuses invalid names", async () => {
    await expect(putObject("../escape.pdf", Buffer.from("x"), "application/pdf")).rejects.toThrow("invalid");
    await expect(deletePrefix("avatars/")).rejects.toThrow("invalid");
  });
});

describe("local signed links", () => {
  it("issues a token route that verifies until it expires", async () => {
    const o = obj();
    const url = await signedReadUrl(o, { filename: "cv.pdf", contentType: "application/pdf" });
    expect(url).toMatch(/^\/api\/uploads\/local\/[\w-]+\.[\w-]+$/);
    const token = url.split("/").pop()!;
    expect(verifyToken(token)).toEqual({ name: o, filename: "cv.pdf", contentType: "application/pdf" });
    expect(verifyToken(token, Date.now() + 301_000)).toBeNull();
  });

  it("rejects a tampered token", () => {
    const t = signToken(obj(), { filename: "cv.pdf", contentType: "application/pdf", ttlSec: 300 });
    const [p, s] = t.split(".");
    const other = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(p, "base64url").toString()), e: 9_999_999_999 })).toString("base64url");
    expect(verifyToken(`${other}.${s}`)).toBeNull();
    expect(verifyToken(`${p}.${s}x`)).toBeNull();
    expect(verifyToken("garbage")).toBeNull();
  });
});

describe("company logo object names (site review, 13 Nov 2026)", () => {
  it("logos/<host>.webp for a plain host name, lower case", () => {
    expect(logoObject("Amdocs.com")).toBe("logos/amdocs.com.webp");
    expect(logoObject("careers.check-point.co.il")).toBe("logos/careers.check-point.co.il.webp");
    expect(isObjectName("logos/amdocs.com.webp")).toBe(true);
  });
  it.each(["localhost", "a..b.com", "-a.com", "a.com-", "a/b.com", "a.com/..", "", "a b.com", "x".repeat(101) + ".com", "ex\u0430mple.com"])("refuses %j", (host) => {
    expect(logoObject(host)).toBeNull();
  });
  it.each(["logos/../avatars/x.webp", "logos/a.com.png", "logos/a.com/b.webp", "logos/.webp", "logos/a.com.webp/x"])("refuses the object name %s", (name) => {
    expect(isObjectName(name)).toBe(false);
  });
});
