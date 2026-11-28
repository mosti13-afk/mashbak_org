// Mashbak service worker (docs/plans/M5.md decision 17), ported from H/06-source-code/public/sw.js.
// Pages: network first, never cached (they are personal), the offline page when the network fails.
// Hashed build assets and fonts: cache first. Other images keep their names when they change, so they are answered from
// the cache and refreshed behind (stale-while-revalidate, review 16 Nov 2026 PERF-08): a replaced image shows from the
// second view with no VERSION bump. At most MAX_ENTRIES kept. Never /api/*, never non-GET, never other origins.
// Bump VERSION to drop every old cache on the next activation. /sw.js itself is served with no-cache (next.config.ts).
const VERSION = "mashbak-v2-3"; // 3: the stylesheet is a file again (PERF-01), images refresh behind the cache
const STATIC = `${VERSION}-static`;
const MAX_ENTRIES = 200;
const OFFLINE = "/offline.html";
const PRECACHE = [
  OFFLINE,
  "/icons/icon-192.png",
  "/logo_color.png",
  "/fonts/ooredoo/ooredoo-arabic-Regular.woff2",
  "/fonts/ooredoo/ooredoo-arabic-Heavy.woff2",
];
const ASSET = /\.(?:woff2?|ttf|png|jpe?g|svg|webp|avif|gif|ico)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Drops the oldest entries (insertion order) beyond MAX_ENTRIES; the offline page and precached files stay. */
async function trim(cache) {
  const keys = await cache.keys();
  const extra = keys.length - MAX_ENTRIES;
  if (extra <= 0) return;
  const removable = keys.filter((r) => !PRECACHE.includes(new URL(r.url).pathname));
  await Promise.all(removable.slice(0, extra).map((r) => cache.delete(r)));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE).then((hit) => hit || Response.error())));
    return;
  }

  const immutable = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/");
  if (immutable || ASSET.test(url.pathname)) {
    event.respondWith(
      caches.open(STATIC).then((cache) => {
        const refresh = () => fetch(req).then((res) => {
          if (res.ok && res.type === "basic") {
            const copy = res.clone();
            event.waitUntil(cache.put(req, copy).then(() => trim(cache)).catch(() => {}));
          }
          return res;
        });
        return cache.match(req).then((hit) => {
          if (!hit) return refresh();
          if (!immutable) event.waitUntil(refresh().catch(() => {}));
          return hit;
        });
      }),
    );
  }
});
