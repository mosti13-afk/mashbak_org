#!/usr/bin/env node
// Copies the approved WhatsApp templates from one WhatsApp Business account to another (PLAN D90, 17 Nov 2026: the
// Coexistence signup through Dualhook created a new account, so the 35 approved templates have to be submitted again).
// Reads the source with a Meta token (graph.facebook.com), writes the target through Dualhook's runtime
// (api.dualhook.com, v25.0) with its dh_live key. Image header samples are downloaded from the source template and
// uploaded again as Meta requires. Templates the target already has (same name and language) are skipped.
//
//   node scripts/copy-wa-templates.mjs --env prod --from <source WABA> --to <target WABA> [--apply]
//     (reads mashbak-<env>-whatsapp-token and mashbak-<env>-dualhook-key from Secret Manager with gcloud, never printed)
//   META_TOKEN=... DH_KEY=... node scripts/copy-wa-templates.mjs --from <source WABA> --to <target WABA> [--apply]
//
// Without --apply it only lists what it would submit. Prints names, languages and statuses only, never a token.
// Run in Cloud Shell with the tokens read from Secret Manager into the environment (deploy/README.md, D90).

import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : ""; };
const FROM = opt("--from"), TO = opt("--to"), APPLY = args.includes("--apply");
const ENV = opt("--env");
const secret = (name) => {
  if (!/^(prod|staging)$/.test(ENV)) return "";
  return execFileSync("gcloud", ["secrets", "versions", "access", "latest", "--secret", `mashbak-${ENV}-${name}`, "--project", "mashbak-514315"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
};
const META = process.env.META_TOKEN || secret("whatsapp-token"), DH = process.env.DH_KEY || secret("dualhook-key");
if (!/^\d{5,25}$/.test(FROM) || !/^\d{5,25}$/.test(TO) || !META || !DH) {
  console.error("usage: META_TOKEN=... DH_KEY=... node scripts/copy-wa-templates.mjs --from <WABA> --to <WABA> [--apply]");
  process.exit(2);
}
const FIELDS = "name,language,status,category,components,parameter_format";

async function list(host, version, waba, token) {
  const out = [];
  let url = `https://${host}/${version}/${waba}/message_templates?${new URLSearchParams({ fields: FIELDS, limit: "100" })}`;
  for (let page = 0; url && page < 10; page++) {
    const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
    const json = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(json?.data)) throw new Error(`${host} message_templates HTTP ${res.status}: ${json?.error?.message ?? ""}`);
    out.push(...json.data);
    const next = typeof json.paging?.next === "string" ? json.paging.next : "";
    url = next && new URL(next).hostname === host ? next : "";
  }
  return out;
}

/** Uploads one header sample to the target through Dualhook; returns the new handle. */
async function uploadSample(sourceUrl) {
  const img = await fetch(sourceUrl);
  if (!img.ok) throw new Error(`header sample download HTTP ${img.status}`);
  const type = (img.headers.get("content-type") ?? "image/jpeg").split(";")[0].trim();
  const bytes = new Uint8Array(await img.arrayBuffer());
  const res = await fetch(`https://api.dualhook.com/v25.0/${TO}/message_template_media?${new URLSearchParams({ file_length: String(bytes.byteLength), file_type: type })}`, {
    method: "POST", headers: { authorization: `Bearer ${DH}`, "content-type": type }, body: bytes,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || typeof json?.h !== "string") throw new Error(`header sample upload HTTP ${res.status}: ${json?.error?.message ?? ""}`);
  return json.h;
}

/** The source components as Meta's create call wants them (the read adds fields the create refuses). */
async function components(t) {
  const out = [];
  for (const c of t.components ?? []) {
    const type = String(c.type ?? "").toUpperCase();
    if (type === "HEADER") {
      const h = { type, format: c.format };
      if (c.format === "TEXT") { h.text = c.text; if (c.example) h.example = c.example; }
      else {
        const src = c.example?.header_handle?.[0] ?? c.example?.header_url?.[0];
        if (!src) throw new Error("media header without a sample");
        h.example = { header_handle: [await uploadSample(src)] };
      }
      out.push(h);
    } else if (type === "BODY") out.push({ type, text: c.text, ...(c.example ? { example: c.example } : {}) });
    else if (type === "FOOTER") out.push({ type, text: c.text });
    else if (type === "BUTTONS") out.push({ type, buttons: c.buttons });
  }
  return out;
}

// Only Mashbak's own templates (the account also holds Meta's hello_world and templates of other projects)
const PREFIX = opt("--prefix") || "mashbak_";
const source = (await list("graph.facebook.com", "v25.0", FROM, META)).filter((t) => t.status === "APPROVED" && String(t.name).startsWith(PREFIX));
const target = await list("api.dualhook.com", "v25.0", TO, DH);
const have = new Set(target.map((t) => `${t.name}|${t.language}`));
console.log(`source ${FROM}: ${source.length} approved; target ${TO}: ${target.length} already`);
let sent = 0, failed = 0;
for (const t of source) {
  const key = `${t.name}|${t.language}`;
  if (have.has(key)) { console.log(`skip   ${key} (already in target)`); continue; }
  if (!APPLY) { console.log(`would  ${key} ${t.category}`); continue; }
  try {
    const body = { name: t.name, language: t.language, category: t.category, components: await components(t), ...(t.parameter_format ? { parameter_format: t.parameter_format } : {}) };
    // Dualhook rate-limits template creation: one every few seconds, and on 429 wait for Retry-After and try again
    let res, json;
    for (let attempt = 0; attempt < 6; attempt++) {
      res = await fetch(`https://api.dualhook.com/v25.0/${TO}/message_templates`, {
        method: "POST", headers: { authorization: `Bearer ${DH}`, "content-type": "application/json" }, body: JSON.stringify(body),
      });
      json = await res.json().catch(() => null);
      if (res.status !== 429) break;
      const wait = Math.min(120, Math.max(10, Number(res.headers.get("retry-after")) || 20));
      console.log(`wait   ${wait}s (rate limit)`);
      await new Promise((r) => setTimeout(r, wait * 1000));
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${json?.error?.error_user_msg ?? json?.error?.message ?? ""}`);
    sent++;
    console.log(`sent   ${key} ${json?.status ?? ""}`);
    await new Promise((r) => setTimeout(r, 4000));
  } catch (e) {
    failed++;
    console.log(`FAILED ${key}: ${e instanceof Error ? e.message : String(e)}`);
  }
}
const todo = source.filter((t) => !have.has(`${t.name}|${t.language}`)).length;
console.log(APPLY ? `done: ${sent} submitted, ${failed} failed` : `dry run: ${todo} of ${source.length} approved ${PREFIX}* templates to submit; add --apply to submit`);
