#!/usr/bin/env node
// Post-deploy smoke test.  Usage: node scripts/smoke.mjs <base url>
// SMOKE_BASIC_AUTH=user:password when the target is behind the staging gate.
const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!base) {
  console.error("usage: node scripts/smoke.mjs <base url>");
  process.exit(2);
}
const auth = process.env.SMOKE_BASIC_AUTH;
const headers = auth ? { authorization: `Basic ${Buffer.from(auth).toString("base64")}` } : {};

let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.error(`FAIL ${name}: ${e.message}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function get(path, withAuth = true) {
  return fetch(base + path, { headers: withAuth ? headers : {}, redirect: "manual", signal: AbortSignal.timeout(30_000) });
}

await check("/api/health reports the database", async () => {
  const res = await get("/api/health");
  assert(res.status === 200, `status ${res.status}`);
  const body = await res.json();
  assert(body.ok === true && body.db === true, `body ${JSON.stringify(body)}`);
});
await check("/ar renders Arabic, RTL", async () => {
  const res = await get("/ar");
  assert(res.status === 200, `status ${res.status}`);
  const html = await res.text();
  assert(/<html[^>]*lang="ar"/.test(html) && /<html[^>]*dir="rtl"/.test(html), "html lang/dir");
});
await check("/en/login renders English, LTR", async () => {
  const res = await get("/en/login");
  assert(res.status === 200, `status ${res.status}`);
  assert(/<html[^>]*dir="ltr"/.test(await res.text()), "html dir");
});
if (auth) {
  await check("staging gate refuses requests without credentials", async () => {
    const res = await get("/ar", false);
    assert(res.status === 401, `status ${res.status}`);
  });
}
// Staging, and production on a run.app address (src/lib/indexing.ts), must never be indexed.
if (auth || new URL(base).host.endsWith(".run.app")) {
  await check("pages carry X-Robots-Tag noindex", async () => {
    const res = await get("/ar");
    assert((res.headers.get("x-robots-tag") ?? "").includes("noindex"), "missing X-Robots-Tag");
  });
}
// SEO-04 (16 Nov 2026): the real domain must stay indexable. indexable() (src/lib/indexing.ts) turns the whole site
// noindex when APP_ENV, SITE_URL or the Host header differ, and a deploy would still pass without these checks.
if (new URL(base).host === "mashbak.org") {
  await check("mashbak.org: /ar carries no X-Robots-Tag", async () => {
    const res = await get("/ar");
    assert(res.status === 200, `status ${res.status}`);
    const tag = res.headers.get("x-robots-tag");
    assert(!tag, `X-Robots-Tag: ${tag}`);
  });
  await check("mashbak.org: robots.txt allows the site and names the sitemap", async () => {
    const res = await get("/robots.txt");
    assert(res.status === 200, `status ${res.status}`);
    const lines = (await res.text()).split(/\r?\n/).map((l) => l.trim());
    assert(lines.some((l) => /^allow:\s*\/$/i.test(l)), "no 'Allow: /'");
    assert(lines.some((l) => /^sitemap:\s*https:\/\/mashbak\.org\/sitemap\.xml$/i.test(l)), "no 'Sitemap: https://mashbak.org/sitemap.xml'");
    assert(!lines.some((l) => /^disallow:\s*\/$/i.test(l)), "has 'Disallow: /'");
  });
  await check("mashbak.org: the member app stays noindex", async () => {
    const res = await get("/ar/app");
    assert((res.headers.get("x-robots-tag") ?? "").replace(/\s/g, "") === "noindex,nofollow", `X-Robots-Tag: ${res.headers.get("x-robots-tag")}`);
  });
  await check("mashbak.org: the sitemap lists the Arabic home page", async () => {
    const res = await get("/sitemap.xml");
    assert(res.status === 200, `status ${res.status}`);
    assert((await res.text()).includes("<loc>https://mashbak.org/ar</loc>"), "no <loc>https://mashbak.org/ar</loc>");
  });
}

if (failed) {
  console.error(`${failed} smoke check(s) failed`);
  process.exit(1);
}
console.log("smoke test passed");
