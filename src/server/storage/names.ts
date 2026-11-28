// Object names in the uploads bucket (docs/plans/M3.md decision 9). No "server-only": unit tests import it directly.

const ID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const OBJECT = new RegExp(`^(avatars|cvs|events)/${ID}/${ID}\\.(webp|pdf)$`);
// Small copies written next to a photo at upload (review 16 Nov 2026, PERF-02 and PERF-10): events/<event>/<uuid>-800.webp
// and -160.webp, avatars/<member>/<uuid>-128.webp. Old photos have none; readObject answers with the original then.
const VARIANT = new RegExp(`^(?:events/${ID}/${ID}-(?:800|160)|avatars/${ID}/${ID}-128)\\.webp$`);
/** The sizes kept for each kind of photo, smallest last. */
export const VARIANTS = { events: [800, 160], avatars: [128] } as const;
// Company logos kept by Mashbak (site review, 13 Nov 2026): logos/<host>.webp, the host in lower case, labels of
// letters, digits and hyphens joined by single dots (so no "..", no slash, no other character).
const HOST = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+";
const LOGO = new RegExp(`^logos/${HOST}\\.webp$`);
export const HOSTNAME = new RegExp(`^${HOST}$`);
const PREFIX = new RegExp(`^(avatars|cvs|events)/${ID}/$`);
export const UUID = new RegExp(`^${ID}$`);
// Header images of phone-list WhatsApp campaigns (PLAN D79): campaigns/<uuid>.jpg, public so Meta can fetch them.
const CAMPAIGN = new RegExp(`^campaigns/${ID}\\.jpg$`);

/** avatars/<member>/<uuid>.webp, cvs/<member>/<uuid>.pdf, events/<event>/<uuid>.webp, logos/<host>.webp,
 *  campaigns/<uuid>.jpg; anything else (traversal) is refused. */
export function isObjectName(name: string): boolean {
  return OBJECT.test(name) || VARIANT.test(name) || CAMPAIGN.test(name) || (name.length <= 120 && LOGO.test(name));
}

/** logos/<host>.webp for a company website's host name, or null when the host is not a plain host name. */
export function logoObject(host: string): string | null {
  const h = host.toLowerCase();
  return h.length <= 100 && HOSTNAME.test(h) ? `logos/${h}.webp` : null;
}

/** avatars/<member>/, cvs/<member>/ or events/<event>/. */
export function isPrefix(prefix: string): boolean {
  return PREFIX.test(prefix);
}

export function assertObjectName(name: string): void {
  if (!isObjectName(name)) throw new Error("storage: invalid object name");
}

export function assertPrefix(prefix: string): void {
  if (!isPrefix(prefix)) throw new Error("storage: invalid prefix");
}

export function contentTypeOf(name: string): string {
  return name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".jpg") ? "image/jpeg" : "image/webp";
}

/** /api/media/avatar/<member>/<file> to avatars/<member>/<file> (and events); null for anything else (external URLs). */
export function objectFromMediaUrl(url: string | null | undefined): string | null {
  const m = /^\/api\/media\/(avatar|event)\/([^/]+)\/([^/]+)$/.exec(url ?? "");
  if (!m) return null;
  const name = `${m[1] === "avatar" ? "avatars" : "events"}/${m[2]}/${m[3]}`;
  return isObjectName(name) ? name : null;
}

/** events/<e>/<uuid>-160.webp for events/<e>/<uuid>.webp (null when the object has no variants of that size). */
export function variantObject(object: string, size: number): string | null {
  const m = /^(avatars|events)\/(.+)\.webp$/.exec(object);
  if (!m || !OBJECT.test(object) || !(VARIANTS[m[1] as keyof typeof VARIANTS] as readonly number[]).includes(size)) return null;
  return `${m[1]}/${m[2]}-${size}.webp`;
}

/** The original of a variant name (events/<e>/<uuid>.webp for events/<e>/<uuid>-160.webp), or null for anything else. */
export function originalOf(name: string): string | null {
  if (!VARIANT.test(name)) return null;
  return name.replace(/-(?:800|160|128)\.webp$/, ".webp");
}

/** The URL of a smaller copy of an uploaded photo (/api/media/...-160.webp), or the URL itself for anything else
 *  (static demo photos, external links), so a caller can always use it. */
export function mediaVariant(url: string | null | undefined, size: number): string | null {
  if (!url) return null;
  const object = objectFromMediaUrl(url);
  const v = object ? variantObject(object, size) : null;
  return v ? mediaUrl(v) : url;
}

export function mediaUrl(object: string): string {
  const [kind, owner, file] = object.split("/");
  return `/api/media/${kind === "avatars" ? "avatar" : "event"}/${owner}/${file}`;
}
