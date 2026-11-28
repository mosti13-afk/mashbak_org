import "server-only";
import { UPLOADS_BUCKET } from "@/lib/env";
import * as local from "./local";
import { originalOf, variantObject, VARIANTS } from "./names";

// Uploads storage (docs/plans/M3.md decision 9): a private GCS bucket when UPLOADS_BUCKET is set, else a local-disk
// driver under UPLOADS_DIR (development and tests). Tests and local development never touch GCS. Every object name is
// validated (avatars|cvs|events/<uuid>/<uuid>.webp|pdf), so a name built from user input cannot escape its prefix.

export type Driver = "gcs" | "local";

/** gcs when UPLOADS_BUCKET is set. */
export function storageDriver(): Driver {
  return UPLOADS_BUCKET ? "gcs" : "local";
}

const gcs = () => import("./gcs");

async function putOne(name: string, body: Buffer, contentType: string): Promise<void> {
  if (storageDriver() === "gcs") return (await gcs()).put(name, body, contentType);
  return local.put(name, body);
}

async function readOne(name: string): Promise<{ body: Buffer; contentType: string } | null> {
  if (storageDriver() === "gcs") return (await gcs()).read(name);
  return local.read(name);
}

async function removeOne(name: string): Promise<void> {
  if (storageDriver() === "gcs") return (await gcs()).remove(name);
  return local.remove(name);
}

/** The small copies of a photo (review 16 Nov 2026, PERF-02 and PERF-10): an event photo gets -800 (whole, for phones)
 *  and -160 (a square for list tiles), a profile photo -128. Other objects have none. */
function variantsOf(name: string): { name: string; size: number; fit: "cover" | "inside" }[] {
  const kind = name.startsWith("events/") ? "events" : name.startsWith("avatars/") ? "avatars" : null;
  if (!kind) return [];
  return VARIANTS[kind].flatMap((size) => {
    const v = variantObject(name, size);
    return v ? [{ name: v, size, fit: kind === "events" && size > 160 ? ("inside" as const) : ("cover" as const) }] : [];
  });
}

/** Stores an object; a photo also gets its small copies. A copy that fails is logged and skipped: the page then
 *  reads the original under the copy's name (readObject). */
export async function putObject(name: string, body: Buffer, contentType: string): Promise<void> {
  await putOne(name, body, contentType);
  const vs = variantsOf(name);
  if (!vs.length) return;
  const { toVariant } = await import("./images");
  await Promise.all(vs.map(async (v) => {
    try {
      await putOne(v.name, await toVariant(body, v.size, v.fit), "image/webp");
    } catch (e) {
      console.error(JSON.stringify({ severity: "WARNING", message: "image variant failed", object: v.name, error: e instanceof Error ? e.message : "unknown" }));
    }
  }));
}

/** Reads an object. A small copy that does not exist (a photo uploaded before 16 Nov 2026) answers with the original. */
export async function readObject(name: string): Promise<{ body: Buffer; contentType: string } | null> {
  const hit = await readOne(name);
  if (hit) return hit;
  const original = originalOf(name);
  return original ? readOne(original) : null;
}

/** Missing objects are fine. A photo's small copies go with it. */
export async function deleteObject(name: string): Promise<void> {
  await Promise.all([removeOne(name), ...variantsOf(name).map((v) => removeOne(v.name))]);
}

/** Deletes every object under the prefix (avatars/<member>/, cvs/<member>/, events/<event>/); returns how many. */
export async function deletePrefix(prefix: string): Promise<number> {
  if (storageDriver() === "gcs") return (await gcs()).removePrefix(prefix);
  return local.removePrefix(prefix);
}

/** 5-minute download link: V4 signed URL (gcs) or an HMAC token route (local). */
export async function signedReadUrl(name: string, o: { filename: string; contentType: string; ttlSec?: number }): Promise<string> {
  const ttlSec = o.ttlSec ?? 300;
  if (storageDriver() === "gcs") return (await gcs()).signedUrl(name, { ...o, ttlSec });
  return `/api/uploads/local/${local.signToken(name, { ...o, ttlSec })}`;
}
