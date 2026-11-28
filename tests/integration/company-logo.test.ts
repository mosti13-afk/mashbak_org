import { rmSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { GET } from "@/app/api/media/logo/[host]/route";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Company logos kept by Mashbak (site review, 13 Nov 2026): the browser asks Mashbak, the server asks Google's icon
// service once per company website and keeps the icon. Google is never called for real here: fetch is replaced.
const viewer = vi.mocked(getViewer);
const tag = Date.now().toString(36);
const HOST = `logo-${tag}.example.com`;
const NOICON = `noicon-${tag}.example.com`;
let member: string;
let png: Buffer;
let companies: string[] = [];
const call = (host: string) => GET(new Request(`http://localhost:3000/api/media/logo/${host}`), { params: Promise.resolve({ host }) });
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id, status: "active", role: "member" } as Profile) : null);
const fetchMock = vi.fn();

beforeAll(async () => {
  member = await makeMember();
  png = await sharp({ create: { width: 256, height: 256, channels: 4, background: { r: 10, g: 71, b: 109, alpha: 1 } } }).png().toBuffer();
  companies = (await service<{ id: string }>(
    `insert into companies (slug, name, website) values ($1, $2, $3), ($4, $5, $6) returning id`,
    [`logo-${tag}`, `Logo Co ${tag}`, `https://${HOST}/careers?x=1`, `noicon-${tag}`, `No Icon Co ${tag}`, `https://${NOICON}`])).rows.map((r) => r.id);
});
beforeEach(() => {
  viewer.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());
afterAll(async () => {
  await service("delete from companies where id = any($1::uuid[])", [companies]);
  for (const h of [HOST, NOICON]) rmSync(path.resolve(process.env.UPLOADS_DIR!, "logos", `${h}.webp`), { force: true });
  await closePools();
});

describe("company logo kept by Mashbak", () => {
  it("is not served to a signed-out visitor, and Google is not asked", async () => {
    signIn(null);
    expect((await call(HOST)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses anything that is not a plain host name, and a host that is no company's website", async () => {
    signIn(member);
    for (const bad of ["..", "a/b", "localhost", "evil.example.com%2f..", "UPPER case.com", `x${"a".repeat(120)}.com`]) expect((await call(bad)).status, bad).toBe(404);
    expect((await call(`other-${tag}.example.com`)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks Google once for a company's website, keeps the icon as WebP, and serves it from storage afterwards", async () => {
    signIn(member);
    fetchMock.mockResolvedValue(new Response(new Uint8Array(png), { status: 200, headers: { "content-type": "image/png" } }));
    const first = await call(HOST);
    expect(first.status).toBe(200);
    expect(first.headers.get("content-type")).toBe("image/webp");
    expect(first.headers.get("cache-control")).toBe("private, max-age=604800");
    const meta = await sharp(Buffer.from(await first.arrayBuffer())).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(["webp", 128, 128]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(`https://www.google.com/s2/favicons?domain=${HOST}&sz=256`);

    const second = await call(HOST.toUpperCase()); // the host is compared in lower case
    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("when Google has no icon: 404, nothing kept, and the same host is not asked again right away", async () => {
    signIn(member);
    fetchMock.mockResolvedValue(new Response("not found", { status: 404, headers: { "content-type": "image/png" } }));
    expect((await call(NOICON)).status).toBe(404);
    expect((await call(NOICON)).status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
