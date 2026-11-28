import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { assertObjectName, assertPrefix, contentTypeOf, isObjectName } from "./names";

// Local-disk driver (development and tests): files under UPLOADS_DIR, read at call time so tests can point it elsewhere.
// Downloads go through /api/uploads/local/<token>, an HMAC-signed token with the same expiry as a V4 signed URL.

// turbopackIgnore: the directory is runtime configuration, so the build must not trace the whole project for it.
const root = () => path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.UPLOADS_DIR || ".uploads");

function fileOf(name: string): string {
  assertObjectName(name);
  const base = root();
  const full = path.resolve(/*turbopackIgnore: true*/ base, name);
  if (!full.startsWith(base + path.sep)) throw new Error("storage: invalid object name");
  return full;
}

export async function put(name: string, body: Buffer): Promise<void> {
  const f = fileOf(name);
  await mkdir(path.dirname(f), { recursive: true });
  await writeFile(f, body);
}

export async function read(name: string): Promise<{ body: Buffer; contentType: string } | null> {
  try {
    return { body: await readFile(fileOf(name)), contentType: contentTypeOf(name) };
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

export async function remove(name: string): Promise<void> {
  await rm(fileOf(name), { force: true });
}

export async function removePrefix(prefix: string): Promise<number> {
  assertPrefix(prefix);
  const dir = path.resolve(/*turbopackIgnore: true*/ root(), prefix);
  let files: string[] = [];
  try {
    files = await readdir(dir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return 0;
    throw e;
  }
  await rm(dir, { recursive: true, force: true });
  return files.length;
}

function key(): Buffer {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 32) throw new Error("SESSION_SECRET must be set (at least 32 characters)");
  return createHmac("sha256", secret).update("mashbak-local-uploads").digest();
}

const sign = (payload: string) => createHmac("sha256", key()).update(payload).digest("base64url");

interface Claims { n: string; f: string; t: string; e: number }

export function signToken(name: string, o: { filename: string; contentType: string; ttlSec: number }, now = Date.now()): string {
  assertObjectName(name);
  const payload = Buffer.from(JSON.stringify({ n: name, f: o.filename, t: o.contentType, e: Math.floor(now / 1000) + o.ttlSec } satisfies Claims)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** The object, file name and type of a valid, unexpired token; null otherwise. */
export function verifyToken(token: string, now = Date.now()): { name: string; filename: string; contentType: string } | null {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const want = Buffer.from(sign(payload));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const c = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Claims;
    if (typeof c.e !== "number" || c.e * 1000 < now || !isObjectName(c.n)) return null;
    return { name: c.n, filename: c.f, contentType: c.t };
  } catch {
    return null;
  }
}
