// Draws the small icons used in emails (PLAN D93) into public/brand/email/*.png: a Lucide outline (ISC licence) in navy
// on a soft mint disc, 96 px (shown at 40 px or smaller). Emails cannot use inline SVG or web fonts for icons (Gmail
// and Outlook drop them), so the icons are plain PNG files served from the site. Run: node scripts/email-icons.mjs
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const ICONS = {
  people: "users-round", person: "user-round", event: "calendar", jobs: "briefcase-business", question: "message-circle-question-mark",
  request: "inbox", team: "inbox", news: "megaphone", account: "circle-check-big", thanks: "award", summary: "sparkles", message: "mail",
  place: "map-pin", time: "clock",
};
const attrs = (o) => Object.entries(o).filter(([k]) => k !== "key").map(([k, v]) => `${k}="${v}"`).join(" ");
await mkdir("public/brand/email", { recursive: true });
for (const [name, icon] of Object.entries(ICONS)) {
  const { __iconData } = await import(`../node_modules/lucide-react/dist/esm/icons/${icon}.mjs`);
  const body = __iconData.node.map(([tag, a]) => `<${tag} ${attrs(a)}/>`).join("");
  const plain = name === "place" || name === "time"; // small inline icons: no disc
  const svg = plain
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="#4A5A66" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="48" fill="#EAF6EF"/>
        <g transform="translate(24 24) scale(2)" fill="none" stroke="#0A476D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(`public/brand/email/${name}.png`);
}
console.log(`wrote ${Object.keys(ICONS).length} icons`);
