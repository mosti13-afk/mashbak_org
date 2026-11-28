import { repo } from "@/lib/data";
import { putObject, readObject } from "@/server/storage";
import { activeViewer, notFound } from "@/server/storage/http";
import { toLogo } from "@/server/storage/images";
import { logoObject } from "@/server/storage/names";

// Company logos kept by Mashbak (site review, 13 Nov 2026). Until now a member's browser asked Google's icon service
// for every company on the screen, so Google saw the member's address next to the companies they were looking at.
// Now the browser asks Mashbak; the server asks Google once per company website, without anything about the member,
// and keeps the icon in Mashbak's storage. Members and admins only, and only for the website of a company in Mashbak.
export const dynamic = "force-dynamic";

const MAX_BYTES = 300_000;
const DAY = 86_400_000;
/** Hosts Google had no icon for (or that failed), not asked again for a day on this instance. */
const missing = new Map<string, number>();

const image = (body: Buffer) =>
  new Response(new Uint8Array(body), {
    headers: { "content-type": "image/webp", "cache-control": "private, max-age=604800", "x-content-type-options": "nosniff" },
  });

async function fetchIcon(host: string): Promise<Buffer | null> {
  try {
    // A fixed Google address with the host as a query value: the server never connects to the company's own site.
    const res = await fetch(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=256`, { signal: AbortSignal.timeout(3000), redirect: "follow" });
    if (!res.ok || !(res.headers.get("content-type") ?? "").startsWith("image/")) return null; // Google answers 404 with a globe when it has no icon
    const raw = Buffer.from(await res.arrayBuffer());
    if (!raw.length || raw.length > MAX_BYTES) return null;
    return await toLogo(raw);
  } catch {
    return null;
  }
}

export async function GET(_req: Request, ctx: { params: Promise<{ host: string }> }): Promise<Response> {
  const { host: raw } = await ctx.params;
  const host = raw.toLowerCase();
  const name = logoObject(host);
  if (!name) return notFound();
  if (!(await activeViewer())) return notFound();
  const kept = await readObject(name);
  if (kept) return image(kept.body);
  if ((missing.get(host) ?? 0) > Date.now()) return notFound();
  if (!(await repo.companyHasHost(host))) return notFound();
  const icon = await fetchIcon(host);
  if (!icon) {
    if (missing.size > 2000) missing.clear();
    missing.set(host, Date.now() + DAY);
    return notFound();
  }
  await putObject(name, icon, "image/webp").catch(() => {}); // a storage hiccup still shows the icon this time
  return image(icon);
}
