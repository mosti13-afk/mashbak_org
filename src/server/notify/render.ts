import type { L10n, Locale } from "@/i18n/config";
import type { TemplateOverride } from "@/lib/types";
import siteCopy from "@/i18n/messages/public-site.json";
import { digestHtml, digestText, type DigestData } from "./digest";
import { TEMPLATES, type TemplateKey } from "./templates";
import { notifyVars } from "./vars";

// Template rendering (port of the reference lib/notify/render.ts and the text part of lib/notify/index.ts). Pure:
// no database, no env; the caller passes the site URL. Brand tokens from docs/specs/06-design-i18n.md.

export type Vars = Record<string, string | number | null | undefined>;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Fills {placeholders} (missing ones become empty), collapses blank runs, trims. */
export function fill(text: string, vars: Vars): string {
  return text
    .replace(/\{(\w+)\}/g, (_, k: string) => (vars[k] === null || vars[k] === undefined ? "" : String(vars[k])))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const BRAND: Record<Locale, string> = { ar: "مشبك", en: "Mashbak", he: "משבק" };

// Mashbak is a Co-Impact community (Mostafa, 14 Nov 2026): one quiet signature line and the logo close every email.
const SIGNATURE: Record<Locale, string> = { ar: siteCopy.ar.footer.signature, en: siteCopy.en.footer.signature, he: siteCopy.he.footer.signature };
const COIMPACT_URL = "https://co-impact.org.il";

const FONT: Record<Locale, string> = {
  ar: "'Ooredoo Arabic','Noto Kufi Arabic',Tahoma,Arial,sans-serif",
  en: "Quicksand,'Segoe UI',Helvetica,Arial,sans-serif",
  he: "'Varela Round','Segoe UI',Arial,sans-serif",
};

export const dirOf = (l: Locale) => (l === "en" ? "ltr" : "rtl");

/**
 * What an email is about (PLAN D93, Mostafa 22 Nov 2026: every email looked the same grey letter). Each kind has a small
 * icon (public/brand/email/<kind>.png, drawn by scripts/email-icons.mjs) and a short label above the heading, so the
 * reader knows at a glance whether this is a request, an event, a job or a note from the team.
 */
export type EmailKind = "people" | "event" | "jobs" | "question" | "request" | "news" | "account" | "thanks" | "summary" | "message" | "team";
export const TEMPLATE_KIND: Record<TemplateKey, EmailKind> = {
  application_received: "account", application_approved: "account", application_rejected: "account",
  account_deletion_requested: "account", account_opened_by_phone: "account",
  contact_received: "message", contact_reply: "message",
  // the two notices to the team are not "your application" or "a message to you": they carry the team's own label
  admin_new_application: "team", admin_new_contact: "team",
  connection_request: "people", connection_accepted: "people", request_waiting: "request", request_no_answer: "request",
  job_application: "jobs", job_application_update: "jobs", ask_reply: "question", monthly_thanks: "thanks", weekly_digest: "summary",
  event_registered: "event", event_waitlisted: "event", event_promoted: "event", event_reminder: "event", event_survey: "event",
  event_cancelled: "event", event_changed: "event", broadcast: "news",
};

/** Emails that do not end with the team's closing lines (see renderTemplate). */
const UNSIGNED: readonly TemplateKey[] = ["contact_reply", "weekly_digest", "broadcast"];

/** The paragraph that stands for a block of ready HTML in the body (the summary's sections): never typed by a person. */
const RICH = (k: string) => `\u0001${k}\u0001`;

// A "label: value" line (the event's time and place, a job, the fields of an admin notice): a short label, a colon and
// a space. "https://..." has no space after its colon, so a bare link stays a paragraph.
const DETAIL = /^([^:\n]{1,28}):[ \t]+(\S.*)$/;
// A member's own words stand in the template's own quotation marks («…» in Arabic and Hebrew, “…” in English).
// Straight quotes are left alone: a sentence may simply start and end with a quoted word.
const QUOTED = /^(?:«([\s\S]+)»|“([\s\S]+)”)$/;

/**
 * The body as HTML blocks (PLAN D93). The templates stay plain text (admins edit them, WhatsApp and the app use them);
 * the email reads their shape: a paragraph whose lines are all "label: value" becomes a details card, a paragraph in
 * quotation marks (a member's own words) a quote block, lines starting with a bullet a list, the rest paragraphs.
 */
export function bodyBlocks(body: string, o: { align: "left" | "right"; rich?: Record<string, string> }): string {
  const P = (html: string, extra = "") => `<p dir="auto" style="margin:0 0 16px;line-height:1.8;font-size:16px;color:#13222E;${extra}">${html}</p>`;
  const markers = Object.keys(o.rich ?? {});
  const used = new Set<string>();
  const block = (raw: string, i: number): string => {
    const para = raw.trim();
    // A marker stands for ready HTML wherever it is: alone, or inside a paragraph an admin wrote around {digest}
    const marker = markers.find((m) => para.includes(m));
    if (marker) {
      used.add(marker);
      const [before, ...after] = para.split(marker);
      return `${block(before, i)}${o.rich![marker]}${block(after.join(" "), i + 1)}`;
    }
    const lines = para.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return "";
    // A member's own words first: a quoted message that happens to hold "word: ..." is still a quote
    const quote = QUOTED.exec(para);
    const quoted = quote?.[1] ?? quote?.[2];
    if (quoted && !/[«»“”]/.test(quoted)) {
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr>
        <td dir="auto" style="border-${o.align}:4px solid #78BF98;background:#F4F7F9;border-radius:8px;padding:12px 16px;font-size:16px;line-height:1.8;color:#13222E;text-align:${o.align}">${esc(quoted.trim()).replace(/\n/g, "<br>")}</td>
      </tr></table>`;
    }
    // Two or more "label: value" lines are a details card; one line alone stays a sentence ("تذكير: ...", "Next steps: ...")
    const details = lines.map((l) => (/^[«“"]/.test(l) ? null : DETAIL.exec(l)));
    if (lines.length > 1 && details.every(Boolean)) {
      const rows = details.map((m, k) =>
        `<tr><td style="padding:${k ? "8px" : "0"} 0 0;font-size:13px;line-height:1.5;color:#4A5A66;text-align:${o.align}">${esc(m![1])}</td></tr>
         <tr><td dir="auto" style="padding:0;font-size:16px;line-height:1.6;font-weight:700;color:#13222E;text-align:${o.align}">${esc(m![2])}</td></tr>`).join("");
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr><td style="background:#F4F7F9;border-radius:16px;padding:16px 18px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr></table>`;
    }
    if (lines.length > 1 && lines.slice(1).every((l) => l.startsWith("• "))) {
      const [head, ...items] = lines[0].startsWith("• ") ? ["", ...lines] : lines;
      return `${head ? P(esc(head), "margin-bottom:8px;font-weight:700;") : ""}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px">${items.map((l) =>
        `<tr><td width="18" style="vertical-align:top;font-size:16px;line-height:1.8;color:#78BF98;text-align:${o.align}">•</td><td dir="auto" style="font-size:16px;line-height:1.8;color:#13222E;text-align:${o.align}">${esc(l.slice(2))}</td></tr>`).join("")}</table>`;
    }
    // the greeting line ("أهلًا رنا،") leads a little stronger than the text under it
    const greeting = i === 0 && lines.length === 1 && para.length <= 60 && /[،,!]$/.test(para);
    return P(esc(para).replace(/\n/g, "<br>"), greeting ? "font-weight:700;" : "");
  };
  // Text saved from a form arrives with CRLF line ends (an admin's edited template): read as plain line ends
  const html = body.replace(/\r\n?/g, "\n").split(/\n{2,}/).map(block).join("");
  // An edited template that lost its {digest}: the sections still go out, after the text
  return html + markers.filter((m) => !used.has(m)).map((m) => o.rich![m]).join("");
}

/** Who an email is written to: decides the footer line (a member can change what arrives; an applicant or someone who
 *  wrote to the team cannot sign in, so that footer has no settings link) and whether the team signs it. */
export type EmailAudience = "member" | "public" | "admin";

/** The first words an inbox shows beside the subject: the body's first sentence after the greeting, on one line. */
export function preheaderOf(body: string): string {
  const parts = body.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);
  const first = parts[0] ?? "";
  const greeting = parts.length > 1 && !first.includes("\n") && first.length <= 60 && /[،,!]$/.test(first);
  const text = (greeting ? parts[1] : first).replace(/\s+/g, " ").replace(/^[«“]|[»”]$/g, "");
  return text.length > 140 ? `${text.slice(0, 139).trimEnd()}…` : text;
}

/**
 * The frame every email shares (D101): the logo, one navy line, the content, and the footer with why the reader gets
 * this email, the two addresses and the Co-Impact line. `inner` is ready HTML. `preheader` is the hidden first line an
 * inbox shows beside the subject. The sign-in code email uses the same frame (auth/code-email.ts).
 */
export function emailFrame(o: {
  locale: Locale; subject: string; inner: string; site: string; preheader?: string; audience?: EmailAudience;
  unsubscribe?: { label: string; url: string }; pixel?: string;
  /** The footer's first line when none of the three audiences says it (the sign-in code). Plain text. */
  why?: string;
}): string {
  const dir = dirOf(o.locale);
  const align = dir === "rtl" ? "right" : "left";
  const font = FONT[o.locale];
  const site = o.site.replace(/\/$/, "");
  const E = notifyVars[o.locale].email;
  const small = "margin:0 0 6px;font-size:12px;line-height:1.7;color:#4A5A66";
  const why = o.why ? esc(o.why) : o.audience === "admin" ? esc(E.footerTeam)
    : o.audience === "public" ? esc(E.footerPublic)
    : `${esc(E.footerMember)} <a href="${esc(`${site}/${o.locale}/app/account/notifications`)}" style="color:#0A476D;text-decoration:underline">${esc(E.footerSettings)}</a>`;
  // Hidden in the body, read by the inbox list; the run of spaces keeps the body text out of the preview
  const preheader = o.preheader
    ? `<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#F4F7F9">${esc(o.preheader)}${"&nbsp;&zwnj;".repeat(40)}</div>`
    : "";
  return `<!doctype html><html lang="${o.locale}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(o.subject)}</title></head>
<body style="margin:0;padding:0;background:#F4F7F9">
${preheader}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F7F9;padding:24px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #E3E9EE" dir="${dir}">
    <tr><td style="background:#ffffff;padding:24px 32px 20px" align="${align}">
      <img src="${site}/brand/logo_color.png" alt="${BRAND[o.locale]}" height="44" style="display:block;height:44px;border:0">
    </td></tr>
    <tr><td style="height:4px;background:#0A476D;line-height:4px;font-size:0">&nbsp;</td></tr>
    <tr><td style="padding:32px 32px 28px;font-family:${font};text-align:${align}" dir="${dir}">
      ${o.inner}
    </td></tr>
    <tr><td style="padding:20px 32px 26px;background:#FAFBFC;border-top:1px solid #E3E9EE;font-family:${font};text-align:${align}" dir="${dir}">
      <p style="${small}">${why}</p>
      ${o.unsubscribe ? `<p style="${small}"><a href="${esc(o.unsubscribe.url)}" style="color:#4A5A66;text-decoration:underline">${esc(o.unsubscribe.label)}</a></p>` : ""}
      <p style="margin:0;font-size:12px;line-height:1.7;color:#4A5A66"><a href="${site}" dir="ltr" style="color:#0A476D;text-decoration:none">mashbak.org</a> · <a href="mailto:info@mashbak.org" dir="ltr" style="color:#0A476D;text-decoration:none">info@mashbak.org</a></p>
      <p style="margin:14px 0 0;font-size:12px;line-height:1.7;color:#4A5A66">${esc(SIGNATURE[o.locale])}</p>
      <a href="${COIMPACT_URL}" style="display:inline-block;margin-top:6px;text-decoration:none"><img src="${site}/brand/coimpact_navy.png" alt="Co-Impact" height="18" style="display:block;height:18px;width:auto;border:0"></a>
      ${o.pixel ?? ""}
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

/** Branded, table-based HTML email (Gmail, Outlook, Apple Mail), RTL for ar and he. unsubscribe: footer line with the
 *  signed one-click link (bulk templates only, docs/plans/M4.md decision 13). */
export function emailHtml(o: {
  locale: Locale; subject: string; body: string; cta?: { label: string; url: string }; site: string; unsubscribe?: { label: string; url: string };
  track?: string | null;
  /** The icon and label above the heading. */
  kind?: EmailKind;
  /** Ready HTML for a marker paragraph of the body (the summary's sections). */
  rich?: Record<string, string>;
  /** Decides the footer line; a member by default. */
  audience?: EmailAudience;
  /** The team's closing lines under the button ("مع التحية،" and "فريق مشبك"). */
  signoff?: string;
}): string {
  const dir = dirOf(o.locale);
  const align = dir === "rtl" ? "right" : "left";
  const font = FONT[o.locale];
  const site = o.site.replace(/\/$/, "");
  // Tracked emails (PLAN D59): the button goes through /api/e/c/<track>, which counts the click and redirects to the
  // same page, and a 1 px image at /api/e/o/<track> counts the open. The text part keeps the direct link.
  const href = o.cta ? trackedUrl(site, o.track, o.cta.url) : "";
  const pixel = o.track ? `<img src="${site}/api/e/o/${o.track}" alt="" width="1" height="1" style="display:block;border:0;width:1px;height:1px">` : "";
  const paras = bodyBlocks(o.body, { align, rich: o.rich });
  const end = dir === "rtl" ? "left" : "right";
  const kind = o.kind
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px"><tr>
        <td style="padding-${end}:10px;vertical-align:middle"><img src="${site}/brand/email/${o.kind}.png" width="36" height="36" alt="" style="display:block;border:0;width:36px;height:36px"></td>
        <td style="vertical-align:middle;font-size:14px;line-height:1.5;font-weight:700;color:#4A5A66">${esc(notifyVars[o.locale].kind[o.kind])}</td>
      </tr></table>`
    : "";
  const button = o.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 4px"><tr><td style="background:#0A476D;border-radius:12px">
        <a href="${esc(href)}" style="display:inline-block;padding:14px 32px;color:#ffffff;font-weight:700;font-size:16px;line-height:1.4;text-decoration:none;font-family:${font}">${esc(o.cta.label)}</a>
      </td></tr></table>`
    : "";
  const signoff = o.signoff
    ? `<p style="margin:${o.cta ? "24px" : "8px"} 0 0;font-size:15px;line-height:1.8;color:#4A5A66">${esc(o.signoff).replace(/\n/g, "<br>")}</p>`
    : "";
  const inner = `${kind}
      <h1 style="margin:0 0 20px;font-size:22px;line-height:1.5;color:#0A476D">${esc(o.subject)}</h1>
      ${paras}
      ${button}
      ${signoff}`;
  // The marker of a rich block never reaches the preview line
  const preheader = o.rich ? "" : preheaderOf(o.body);
  return emailFrame({ locale: o.locale, subject: o.subject, inner, site, preheader, audience: o.audience, unsubscribe: o.unsubscribe, pixel });
}

/** The button link of a tracked email: /api/e/c/<track>?p=<page path>. Links to another site, or without a track id,
 *  stay as they are. */
export function trackedUrl(site: string, track: string | null | undefined, url: string): string {
  if (!track || !url.startsWith(`${site}/`)) return url;
  return `${site}/api/e/c/${track}?p=${encodeURIComponent(url.slice(site.length))}`;
}

/** Short text for WhatsApp (simulated, Twilio) and SMS: localized brand, subject, then the link. */
export function shortText(locale: Locale, subject: string, ctaUrl?: string): string {
  return ctaUrl ? `${BRAND[locale]}: ${subject} ${ctaUrl}` : `${BRAND[locale]}: ${subject}`;
}

function pick(o: Partial<L10n> | undefined, base: L10n, l: Locale): string {
  const v = o?.[l]?.trim();
  return v || base[l] || base.ar || base.en || "";
}

export interface Rendered {
  subject: string;
  /** Plain-text body (without the CTA line). */
  body: string;
  /** Plain-text email part: body plus "CTA label: url". */
  text: string;
  html: string;
  short: string;
  cta?: { label: string; url: string; path: string };
}

/**
 * Renders one template in one locale, with an admin override's subject and body when set. ctaPath replaces the
 * template's CTA path (the caller checks it is internal); unsubscribeUrl adds the unsubscribe footer line to the HTML
 * and text parts (docs/plans/M4.md decisions 11 and 13); track makes the HTML part a tracked email (PLAN D59).
 */
export function renderTemplate(
  key: TemplateKey, locale: Locale, vars: Vars,
  o: { site: string; override?: TemplateOverride | null; ctaPath?: string | null; unsubscribeUrl?: string | null; track?: string | null; digest?: DigestData | null },
): Rendered {
  const t = TEMPLATES[key];
  if (!t) throw new Error(`unknown template ${String(key)}`);
  const site = o.site.replace(/\/$/, "");
  // The summary email (PLAN D93): {digest} is the plain text in the text part and in the app, and the drawn sections in
  // the HTML part, each link with the locale and the click counter of this email.
  if (o.digest) vars = { ...vars, digest: digestText(locale, o.digest) };
  const subject = fill(pick(o.override?.subject, t.subject, locale), vars);
  const bodyTemplate = pick(o.override?.body, t.body, locale).replace(/\r\n?/g, "\n");
  const body = fill(bodyTemplate, vars);
  const rich = o.digest
    ? { [RICH("digest")]: digestHtml(locale, o.digest, { site, link: (p) => trackedUrl(site, o.track, `${site}/${locale}${p}`) }) }
    : undefined;
  const path = t.cta ? (o.ctaPath || fill(t.cta.path, vars)) : "";
  const cta = t.cta ? { label: t.cta.label[locale] || t.cta.label.en || "", url: `${site}/${locale}${path}`, path } : undefined;
  const unsubscribe = o.unsubscribeUrl ? { label: notifyVars[locale].unsubscribe.footer, url: o.unsubscribeUrl } : undefined;
  // The team signs what it writes to one person (D101). Not its own notices, not a reply an admin types and signs,
  // not the summary, and not a broadcast (the admin's own text ends as the admin chose).
  const signoff = t.audience !== "admin" && !UNSIGNED.includes(key) ? notifyVars[locale].email.signoff : undefined;
  const withCta = cta ? `${body}\n\n${cta.label}: ${cta.url}` : body;
  const text = signoff ? `${withCta}\n\n${signoff}` : withCta;
  return {
    subject,
    body,
    text: unsubscribe ? `${text}\n\n${unsubscribe.label}: ${unsubscribe.url}` : text,
    html: emailHtml({
      locale, subject, body: rich ? fill(bodyTemplate, { ...vars, digest: RICH("digest") }) : body, cta, site, unsubscribe, track: o.track,
      kind: TEMPLATE_KIND[key], rich, audience: t.audience, signoff,
    }),
    short: shortText(locale, subject, cta?.url),
    cta,
  };
}
