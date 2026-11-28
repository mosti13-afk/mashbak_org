/**
 * Writes the per-locale Open Graph images public/og/{ar,en,he}.png (1200x630; docs/plans/M2.md decision 7).
 * Renders a small HTML card (logo, hero title, brand fonts embedded as data URLs, so Arabic and Hebrew shape correctly)
 * in Playwright's Chromium and screenshots it. No subtitle since the 16 Nov 2026 review (SEO-05): two clamped lines cut
 * the sentence mid-word, and the description already travels in og:description. Run after copy changes, commit the images:
 *   npx tsx scripts/og-images.ts
 */
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import landing from "../src/i18n/messages/landing-page.json";

const root = join(__dirname, "..");
const data = (file: string, type: string) => `data:${type};base64,${readFileSync(join(root, "public", file)).toString("base64")}`;
const font = (family: string, file: string, weight: string, range = "") =>
  `@font-face { font-family: "${family}"; src: url(${data(file, "font/woff2")}) format("woff2"); font-weight: ${weight};${range ? ` unicode-range: ${range};` : ""} }`;

const fonts = [
  font("Ooredoo", "fonts/ooredoo/ooredoo-arabic-Regular.woff2", "100 550", "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF"),
  font("Ooredoo", "fonts/ooredoo/ooredoo-arabic-Heavy.woff2", "551 1000", "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF"),
  font("Fredoka", "fonts/live/fredoka-latin-400-normal.woff2", "400"),
  font("Fredoka", "fonts/live/fredoka-latin-700-normal.woff2", "700 900"),
  font("Varela Round", "fonts/live/varela-round-hebrew-400-normal.woff2", "400 900", "U+0590-05FF, U+FB1D-FB4F"),
].join("\n");

const locales = ["ar", "en", "he"] as const;
const family = { ar: '"Ooredoo", "Fredoka", sans-serif', en: '"Fredoka", sans-serif', he: '"Varela Round", "Fredoka", sans-serif' };
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function html(l: (typeof locales)[number]) {
  const h = landing[l].hero;
  const rtl = l !== "en";
  return `<!doctype html><html lang="${l}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><style>
${fonts}
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; font-family: ${family[l]}; background: #ffffff; color: #13222e; overflow: hidden; }
.card { position: relative; width: 1200px; height: 630px; padding: 72px 80px; display: flex; flex-direction: column; justify-content: space-between; }
.band { position: absolute; inset-inline-end: 0; top: 0; bottom: 0; width: 22px; background: #78bf98; }
.logo { height: 84px; width: auto; align-self: flex-start; }
h1 { font-size: ${l === "en" ? 68 : 76}px; line-height: 1.2; font-weight: 700; color: #062a40; max-width: 980px; }
.foot { display: flex; align-items: center; justify-content: space-between; font-family: "Fredoka", sans-serif; font-size: 26px; color: #0a476d; font-weight: 700; }
.foot span { direction: ltr; }
.foot img { height: 34px; width: auto; }
</style></head><body><div class="card"><span class="band"></span>
<img class="logo" src="${data("brand/logo_color.png", "image/png")}" alt="">
<div><h1>${esc(h.title)}</h1></div>
<div class="foot"><span>mashbak.org</span><img src="${data("brand/coimpact_navy.png", "image/png")}" alt=""></div></div></body></html>`;
}

async function main() {
  const out = join(root, "public", "og");
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const l of locales) {
    await page.setContent(html(l), { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: join(out, `${l}.png`), type: "png" });
    console.log(`public/og/${l}.png`);
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
