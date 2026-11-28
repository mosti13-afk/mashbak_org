import { pwaDict } from "@/i18n/member";
import type { Locale } from "@/i18n/config";

// PWA offline page (docs/plans/M5.md decision 17), ported from H/06-source-code/public/offline.html: the service worker
// precaches it and shows it when a navigation fails. Three languages from pwa.json, each block with its own lang and dir.
// Same-origin assets only (logo, Ooredoo fonts); no external URLs. The proxy matcher skips paths with an extension.
export const dynamic = "force-static";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const BLOCKS: { l: Locale; dir: "rtl" | "ltr" }[] = [{ l: "ar", dir: "rtl" }, { l: "en", dir: "ltr" }, { l: "he", dir: "rtl" }];

function offlineHtml(): string {
  const blocks = BLOCKS.map(({ l, dir }) => {
    const O = pwaDict[l].offline;
    return `<section lang="${l}" dir="${dir}" data-locale="${l}">
  <h1>${esc(O.title)}</h1>
  <p>${esc(O.body)}</p>
  <button type="button" onclick="location.reload()">${esc(O.retry)}</button>
</section>`;
  }).join("\n");
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a476d">
<title>${esc(pwaDict.ar.manifest.name)}</title>
<style>
  @font-face { font-family: Ooredoo; src: url(/fonts/ooredoo/ooredoo-arabic-Regular.woff2) format("woff2"); font-weight: 100 550; }
  @font-face { font-family: Ooredoo; src: url(/fonts/ooredoo/ooredoo-arabic-Heavy.woff2) format("woff2"); font-weight: 551 1000; }
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center; background: #f4f7f9; color: #13222e;
    font-family: Ooredoo, system-ui, -apple-system, "Segoe UI", sans-serif; text-align: center;
    padding: 24px max(16px, env(safe-area-inset-right)) max(24px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left)); }
  main { width: 100%; max-width: 420px; }
  img { width: 140px; height: auto; }
  section { margin-top: 24px; padding-top: 20px; border-top: 1px solid #e3e9ee; }
  section:first-of-type { border-top: 0; padding-top: 0; }
  h1 { color: #062a40; font-weight: 800; margin: 0 0 6px; font-size: 22px; line-height: 1.4; }
  p { color: #4a5a66; margin: 0; font-size: 16px; line-height: 1.6; overflow-wrap: anywhere; }
  button { margin-top: 14px; min-height: 44px; background: #0a476d; color: #fff; border: 0; border-radius: 14px; padding: 10px 24px;
    font: inherit; font-weight: 800; font-size: 16px; cursor: pointer; }
  button:focus-visible { outline: 2px solid #78bf98; outline-offset: 2px; }
</style>
</head>
<body>
<main>
<img src="/logo_color.png" alt="${esc(pwaDict.ar.manifest.shortName)}">
${blocks}
</main>
</body>
</html>
`;
}

export function GET() {
  return new Response(offlineHtml(), { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
