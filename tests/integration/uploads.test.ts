import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { POST as uploadAvatar } from "@/app/api/upload/avatar/route";
import { DELETE as removeCv, POST as uploadCv } from "@/app/api/upload/cv/route";
import { POST as uploadCover } from "@/app/api/upload/event-cover/route";
import { GET as mediaAvatar } from "@/app/api/media/avatar/[member]/[file]/route";
import { GET as mediaEvent } from "@/app/api/media/event/[event]/[file]/route";
import { GET as cvMe } from "@/app/api/cv/me/route";
import { GET as cvReferral } from "@/app/api/cv/referral/[id]/route";
import { GET as cvMember } from "@/app/api/cv/member/[id]/route";
import { GET as localDownload } from "@/app/api/uploads/local/[token]/route";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Uploads, media and CV routes (docs/plans/M3.md decision 9, Q25 B), called directly with forged sessions on the local
// storage driver. Security check: another member's CV URL is not obtainable.
const viewer = vi.mocked(getViewer);
const ids: Record<"a" | "b" | "c" | "admin", string> = { a: "", b: "", c: "", admin: "" };
const profiles: Record<string, Profile> = {};
const as = (who: keyof typeof ids | null) => viewer.mockResolvedValue(who ? profiles[ids[who]] : null);
const dir = () => path.resolve(process.env.UPLOADS_DIR!);
const fixture = (f: string) => readFileSync(`tests/fixtures/uploads/${f}`);
const ORIGIN = "http://localhost:3000";

function multipart(url: string, file: Buffer, name: string, type: string, extra: Record<string, string> = {}, origin: string | null = ORIGIN) {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(file)], name, { type }));
  for (const [k, v] of Object.entries(extra)) form.set(k, v);
  const headers: Record<string, string> = { host: "localhost:3000" };
  if (origin) headers.origin = origin;
  return new Request(`${ORIGIN}${url}`, { method: "POST", body: form, headers });
}
const get = (url: string) => new Request(`${ORIGIN}${url}`);
const params = <T,>(p: T) => ({ params: Promise.resolve(p) });
const profileRow = async (id: string) =>
  (await service<{ avatar_url: string | null; cv_file: string | null }>("select avatar_url, cv_file from profiles where id = $1", [id])).rows[0];
const loadProfile = async (id: string) => (await service("select * from profiles where id = $1", [id])).rows[0] as unknown as Profile;

beforeAll(async () => {
  rmSync(dir(), { recursive: true, force: true });
  ids.a = await makeMember({ name: "Uploader A" });
  ids.b = await makeMember({ name: "Insider B" });
  ids.c = await makeMember({ name: "Other C" });
  ids.admin = await makeMember({ name: "Admin", role: "admin" });
  for (const id of Object.values(ids)) profiles[id] = await loadProfile(id);
  await service("delete from rate_limits where key like 'upload:%'");
});
beforeEach(() => viewer.mockReset());
afterAll(async () => {
  rmSync(dir(), { recursive: true, force: true });
  await closePools();
});

describe("POST /api/upload/avatar", () => {
  it("refuses anonymous callers and cross-origin posts", async () => {
    as(null);
    expect((await uploadAvatar(multipart("/api/upload/avatar", fixture("photo.jpg"), "p.jpg", "image/jpeg"))).status).toBe(401);
    as("a");
    const res = await uploadAvatar(multipart("/api/upload/avatar", fixture("photo.jpg"), "p.jpg", "image/jpeg", {}, "https://evil.example"));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "origin" });
  });

  it("refuses a text file renamed .jpg", async () => {
    as("a");
    const res = await uploadAvatar(multipart("/api/upload/avatar", fixture("not-image.jpg"), "x.jpg", "image/jpeg"));
    expect(res.status).toBe(415);
    expect(await res.json()).toEqual({ error: "type" });
  });

  it("sets avatar_url and deletes the previous photo", async () => {
    as("a");
    const r1 = await uploadAvatar(multipart("/api/upload/avatar", fixture("photo.jpg"), "p.jpg", "image/jpeg"));
    expect(r1.status).toBe(200);
    const { url: first } = (await r1.json()) as { url: string };
    expect(first).toMatch(new RegExp(`^/api/media/avatar/${ids.a}/[0-9a-f-]{36}\\.webp$`));
    expect((await profileRow(ids.a)).avatar_url).toBe(first);
    const firstFile = path.join(dir(), first.replace("/api/media/avatar/", "avatars/"));
    expect(existsSync(firstFile)).toBe(true);

    const r2 = await uploadAvatar(multipart("/api/upload/avatar", fixture("photo.png"), "p.png", "image/png"));
    const { url: second } = (await r2.json()) as { url: string };
    expect((await profileRow(ids.a)).avatar_url).toBe(second);
    expect(existsSync(firstFile)).toBe(false);
  });
});

describe("GET /api/media/avatar/[member]/[file]", () => {
  it("answers 401 anonymously and 200 to another member, cached as private and immutable", async () => {
    const url = (await profileRow(ids.a)).avatar_url!;
    const [, , , , member, file] = url.split("/");
    as(null);
    expect((await mediaAvatar(get(url), params({ member, file }))).status).toBe(401);
    as("c");
    const res = await mediaAvatar(get(url), params({ member, file }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
  });

  it("answers 404 for traversal attempts", async () => {
    as("c");
    expect((await mediaAvatar(get("/x"), params({ member: "..", file: "etc.webp" }))).status).toBe(404);
  });
});

describe("CV upload and download", () => {
  it("refuses a non-PDF and a file over 5 MB", async () => {
    as("a");
    const notPdf = await uploadCv(multipart("/api/upload/cv", fixture("photo.png"), "cv.pdf", "application/pdf"));
    expect(notPdf.status).toBe(415);
    const big = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(5 * 1024 * 1024)]);
    const tooBig = await uploadCv(multipart("/api/upload/cv", big, "cv.pdf", "application/pdf"));
    expect(tooBig.status).toBe(413);
    expect(await tooBig.json()).toEqual({ error: "size" });
    expect((await profileRow(ids.a)).cv_file).toBeNull();
  });

  it("stores the PDF and /api/cv/me redirects the owner to a working 5-minute link", async () => {
    as("a");
    const res = await uploadCv(multipart("/api/upload/cv", fixture("cv.pdf"), "cv.pdf", "application/pdf"));
    expect(res.status).toBe(200);
    expect((await profileRow(ids.a)).cv_file).toMatch(new RegExp(`^cvs/${ids.a}/[0-9a-f-]{36}\\.pdf$`));
    const me = await cvMe();
    expect(me.status).toBe(302);
    expect(me.headers.get("cache-control")).toBe("no-store");
    const loc = me.headers.get("location")!;
    expect(loc).toMatch(/^\/api\/uploads\/local\//);
    const dl = await localDownload(get(loc), params({ token: loc.split("/").pop()! }));
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-type")).toBe("application/pdf");
    expect(dl.headers.get("content-disposition")).toBe('attachment; filename="cv.pdf"');
    expect(Buffer.from(await dl.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("answers 404 on /api/cv/me for a member without a CV and 401 anonymously", async () => {
    as("c");
    expect((await cvMe()).status).toBe(404);
    as(null);
    expect((await cvMe()).status).toBe(401);
  });
});

describe("referral CVs (another member's CV URL is not obtainable)", () => {
  let referral = "";
  let cvObject = "";
  beforeAll(async () => {
    cvObject = (await profileRow(ids.a)).cv_file!;
    const job = (await service<{ id: string }>("insert into jobs (title, company, posted_by) values ('Engineer', 'Acme', $1) returning id", [ids.b])).rows[0].id;
    referral = (await service<{ id: string }>(
      "insert into referral_requests (job_id, requester_id, insider_id, message, cv_file) values ($1, $2, $3, 'Please refer me', $4) returning id",
      [job, ids.a, ids.b, cvObject],
    )).rows[0].id;
  });

  it("redirects for the requester, the insider and an admin", async () => {
    for (const who of ["a", "b", "admin"] as const) {
      as(who);
      const res = await cvReferral(get("/"), params({ id: referral }));
      expect(res.status, who).toBe(302);
      expect(res.headers.get("location")).toMatch(/^\/api\/uploads\/local\//);
    }
  });

  it("answers 404 to another member and 401 anonymously", async () => {
    as("c");
    expect((await cvReferral(get("/"), params({ id: referral }))).status).toBe(404);
    as(null);
    expect((await cvReferral(get("/"), params({ id: referral }))).status).toBe(401);
  });

  // Security review 11 Nov: the insider kept a fresh signed link to the CV forever, also after the member withdrew the
  // request or the insider declined it. The CV goes with an open or accepted request only; requester and admins keep it.
  it("stops giving the insider the CV once the request is withdrawn or declined", async () => {
    for (const status of ["withdrawn", "declined"] as const) {
      const job = (await service<{ id: string }>("insert into jobs (title, company, posted_by) values ('Analyst', 'Acme', $1) returning id", [ids.b])).rows[0].id;
      const closed = (await service<{ id: string }>(
        `insert into referral_requests (job_id, requester_id, insider_id, message, cv_file, status, responded_at)
         values ($1, $2, $3, 'Please refer me', $4, $5::referral_status, now()) returning id`,
        [job, ids.a, ids.b, cvObject, status],
      )).rows[0].id;
      as("b");
      expect((await cvReferral(get("/"), params({ id: closed }))).status, `insider, ${status}`).toBe(404);
      for (const who of ["a", "admin"] as const) {
        as(who);
        expect((await cvReferral(get("/"), params({ id: closed }))).status, `${who}, ${status}`).toBe(302);
      }
    }
  });

  it("/api/cv/member/[id] is for admins only", async () => {
    as("c");
    expect((await cvMember(get("/"), params({ id: ids.a }))).status).toBe(403);
    as("admin");
    expect((await cvMember(get("/"), params({ id: ids.a }))).status).toBe(302);
  });

  it("keeps a replaced CV that a referral still points at, and deletes an unreferenced one", async () => {
    as("a");
    await uploadCv(multipart("/api/upload/cv", fixture("cv.pdf"), "cv.pdf", "application/pdf"));
    const second = (await profileRow(ids.a)).cv_file!;
    expect(second).not.toBe(cvObject);
    expect(existsSync(path.join(dir(), cvObject))).toBe(true);
    as("a");
    const del = await removeCv(new Request(`${ORIGIN}/api/upload/cv`, { method: "DELETE", headers: { host: "localhost:3000", origin: ORIGIN } }));
    expect(del.status).toBe(200);
    expect((await profileRow(ids.a)).cv_file).toBeNull();
    expect(existsSync(path.join(dir(), second))).toBe(false);
    expect(existsSync(path.join(dir(), cvObject))).toBe(true);
  });
});

describe("event covers", () => {
  let event = "";
  beforeAll(async () => {
    event = (await service<{ id: string }>(
      "insert into events (title, starts_at, ends_at, status) values ('{\"ar\":\"لقاء\"}', now() + interval '3 days', now() + interval '3 days 2 hours', 'draft') returning id",
    )).rows[0].id;
  });

  it("only admins upload, and the cover is readable anonymously only while published", async () => {
    as("a");
    expect((await uploadCover(multipart("/api/upload/event-cover", fixture("photo.jpg"), "c.jpg", "image/jpeg", { event_id: event }))).status).toBe(403);
    as("admin");
    const res = await uploadCover(multipart("/api/upload/event-cover", fixture("photo.jpg"), "c.jpg", "image/jpeg", { event_id: event }));
    expect(res.status).toBe(200);
    const { url } = (await res.json()) as { url: string };
    expect((await service<{ cover_url: string }>("select cover_url from events where id = $1", [event])).rows[0].cover_url).toBe(url);
    // Security review 11 Nov: the cover upload was the one admin write without an audit row
    expect((await service<{ actor: string }>(
      "select actor from audit_log where action = 'event.save' and detail->>'id' = $1 and detail->>'cover' = 'true'", [event],
    )).rows).toEqual([{ actor: ids.admin }]);
    const [, , , , ev, file] = url.split("/");

    as(null);
    expect((await mediaEvent(get(url), params({ event: ev, file }))).status).toBe(404);
    as("admin");
    expect((await mediaEvent(get(url), params({ event: ev, file }))).status).toBe(200);
    await service("update events set status = 'published' where id = $1", [event]);
    as(null);
    const pub = await mediaEvent(get(url), params({ event: ev, file }));
    expect(pub.status).toBe(200);
    expect(pub.headers.get("content-type")).toBe("image/webp");
  });
});
