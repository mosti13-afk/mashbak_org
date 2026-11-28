import "server-only";
import { Storage, type Bucket } from "@google-cloud/storage";
import { UPLOADS_BUCKET } from "@/lib/env";
import { assertObjectName, assertPrefix } from "./names";

// Private Cloud Storage bucket (docs/plans/M3.md decision 9). Application Default Credentials: on Cloud Run the
// mashbak-run service account, which signs V4 URLs through the IAM Credentials API (no key file).

let bucket: Bucket | null = null;
const b = () => (bucket ??= new Storage().bucket(UPLOADS_BUCKET));

export async function put(name: string, body: Buffer, contentType: string): Promise<void> {
  assertObjectName(name);
  await b().file(name).save(body, { contentType, resumable: false, metadata: { cacheControl: "private, max-age=0" } });
}

export async function read(name: string): Promise<{ body: Buffer; contentType: string } | null> {
  assertObjectName(name);
  const f = b().file(name);
  try {
    const [[body], [meta]] = await Promise.all([f.download(), f.getMetadata()]);
    return { body, contentType: meta.contentType ?? "application/octet-stream" };
  } catch (e) {
    if ((e as { code?: number }).code === 404) return null;
    throw e;
  }
}

export async function remove(name: string): Promise<void> {
  assertObjectName(name);
  await b().file(name).delete({ ignoreNotFound: true });
}

export async function removePrefix(prefix: string): Promise<number> {
  assertPrefix(prefix);
  const [files] = await b().getFiles({ prefix });
  await Promise.all(files.map((f) => f.delete({ ignoreNotFound: true })));
  return files.length;
}

export async function signedUrl(name: string, o: { filename: string; contentType: string; ttlSec: number }): Promise<string> {
  assertObjectName(name);
  const [url] = await b().file(name).getSignedUrl({
    version: "v4",
    action: "read",
    expires: Date.now() + o.ttlSec * 1000,
    responseDisposition: `attachment; filename="${o.filename.replace(/[^\w.-]/g, "_")}"`,
    responseType: o.contentType,
  });
  return url;
}
