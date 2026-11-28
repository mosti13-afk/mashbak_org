import type { Locale } from "@/i18n/config";
import { notifyVars } from "./vars";

// The summary email, every two weeks (PLAN D93, Mostafa 22 Nov 2026: the weekly email was one grey list ending in "Open
// Mashbak"). It is now built in sections, each with its icon, its own cards and its own link: requests waiting, one or
// two people to meet, the member's next event (a reminder when they are registered, an invitation with the event's
// picture when they are not), open jobs with the reason each one is there, and one community question. Pure: the
// caller (bulk.ts) picks the content, this file only words and draws it. digestText is the plain-text part and the
// in-app item; digestHtml is the part of the HTML email that stands where {digest} is in the template. Member text
// goes into the wording through function replacers, so "$&" in a name or a title stays what the member wrote.

/** `id` empty: an example person (the admin test email), whose link opens the members list. */
export interface DigestPerson { id: string; name: string; sub: string; why: string }
export interface DigestJob { id?: string; title: string; company: string; why?: string }
export interface DigestEvent {
  id?: string; title: string; when: string; where?: string; about?: string;
  /** Absolute URL of the event's share picture (1200x630), when it has a cover. */
  image?: string | null;
  /** The member's own registration: a reminder when registered, a short note when on the waitlist. */
  state?: "registered" | "waitlist" | "none";
}
export interface DigestData {
  waiting: number; jobs: DigestJob[]; event: DigestEvent | null;
  /** Jobs that fit the profile (not only at followed companies), people to meet, one question the member may answer. */
  fitJobs?: DigestJob[]; people?: DigestPerson[]; post?: { id?: string; title: string } | null;
}

/** Nothing personal in it (no waiting request, job, person or question): no email. The event alone never sends one. */
export const digestEmpty = (d: DigestData) => !d.waiting && !d.jobs.length && !d.fitJobs?.length && !d.people?.length && !d.post;

/** The {digest} text in one locale (notify-vars.json digest.*); empty sections are left out. */
export function digestText(locale: Locale, d: DigestData): string {
  const T = notifyVars[locale].digest;
  const lines: string[] = [];
  if (d.waiting) lines.push(T.waiting.replace("{n}", () => String(d.waiting)));
  for (const p of d.people ?? []) lines.push(T.person.replace("{p}", () => [p.name, p.sub].filter(Boolean).join(locale === "ar" ? "، " : ", ")));
  if (d.event) lines.push((d.event.state === "registered" ? T.eventMine : T.event).replace("{e}", () => `${d.event!.title} (${d.event!.when})`));
  if (d.post) lines.push(T.post.replace("{t}", () => d.post!.title));
  if (d.jobs.length) lines.push(`${T.jobs}\n${d.jobs.map((j) => `• ${j.title} · ${j.company}`).join("\n")}`);
  if (d.fitJobs?.length) lines.push(`${T.fitJobs}\n${d.fitJobs.map((j) => `• ${j.title} · ${j.company}`).join("\n")}`);
  return lines.join("\n\n");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const NAVY = "#0A476D", INK = "#13222E", INK2 = "#4A5A66", LINE = "#E3E9EE", MINT_SOFT = "#EAF6EF", SAND = "#FBF1D9";

/** The first letter of a name, for the circle that stands for a member's photo (photos are not public files). */
export const initialOf = (name: string) => [...name.trim()][0]?.toUpperCase() ?? "";

/**
 * The sections as email-safe HTML (tables, inline styles, PNG icons from /brand/email). `site`: the site origin for the
 * icons; `link`: the address of an app path in this email (the caller adds the locale and the click counter).
 */
export function digestHtml(locale: Locale, d: DigestData, o: { site: string; link: (path: string) => string }): string {
  const T = notifyVars[locale].digest;
  const rtl = locale !== "en";
  const start = rtl ? "right" : "left";
  const end = rtl ? "left" : "right";
  const icon = (name: string, size: number) =>
    `<img src="${o.site}/brand/email/${name}.png" width="${size}" height="${size}" alt="" style="display:block;border:0;width:${size}px;height:${size}px">`;
  const a = (path: string, text: string, style: string) => `<a href="${esc(o.link(path))}" style="${style}">${esc(text)}</a>`;
  const more = (path: string, text: string) => `<p style="margin:12px 0 0;font-size:15px;line-height:1.6">${a(path, text, `color:${NAVY};font-weight:700;text-decoration:underline`)}</p>`;
  const section = (name: string, title: string, inner: string) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr><td style="border-top:1px solid ${LINE};padding-top:20px;text-align:${start}">
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr>
        <td style="padding-${end}:10px;vertical-align:middle">${icon(name, 32)}</td>
        <td style="vertical-align:middle;font-size:17px;line-height:1.5;font-weight:700;color:${NAVY}">${esc(title)}</td>
      </tr></table>
      ${inner}
    </td></tr></table>`;
  const meta = (name: string, text: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 0"><tr>
      <td style="padding-${end}:6px;vertical-align:middle">${icon(name, 16)}</td>
      <td dir="auto" style="vertical-align:middle;font-size:14px;line-height:1.6;color:${INK2}">${esc(text)}</td>
    </tr></table>`;
  const out: string[] = [];

  if (d.waiting) {
    out.push(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px"><tr>
      <td style="background:${SAND};border-radius:16px;padding:16px 18px;text-align:${start}">
        <p style="margin:0;font-size:16px;line-height:1.6;font-weight:700;color:${INK}">${esc(T.waiting.replace("{n}", () => String(d.waiting)))}</p>
        ${more("/app/activity", T.waitingLink)}
      </td></tr></table>`);
  }

  if (d.people?.length) {
    const cards = d.people.map((p) =>
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 10px;border:1px solid ${LINE};border-radius:16px"><tr>
        <td width="44" style="padding:14px;padding-${end}:0;vertical-align:top">
          <div style="width:44px;height:44px;border-radius:22px;background:${NAVY};color:#ffffff;font-size:18px;font-weight:700;line-height:44px;text-align:center">${esc(initialOf(p.name))}</div>
        </td>
        <td style="padding:14px;vertical-align:top;text-align:${start}">
          <p dir="auto" style="margin:0;font-size:16px;line-height:1.5;font-weight:700;color:${INK}">${esc(p.name)}</p>
          ${p.sub ? `<p dir="auto" style="margin:2px 0 0;font-size:14px;line-height:1.6;color:${INK2}">${esc(p.sub)}</p>` : ""}
          ${p.why ? `<p dir="auto" style="margin:8px 0 0;font-size:13px;line-height:1.6;color:${NAVY}"><span style="display:inline-block;background:${MINT_SOFT};border-radius:10px;padding:3px 10px">${esc(p.why)}</span></p>` : ""}
          ${more(p.id ? `/app/members/${p.id}` : "/app/members", T.personLink)}
        </td>
      </tr></table>`);
    out.push(section("people", T.peopleTitle, cards.join("")));
  }

  if (d.event) {
    const e = d.event;
    const mine = e.state === "registered";
    const path = e.id ? `/app/events/${e.id}` : "/app/events";
    const note = mine ? T.eventSeat : e.state === "waitlist" ? T.eventWait : "";
    const card =
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${mine ? MINT_SOFT : LINE};border-radius:16px;background:${mine ? MINT_SOFT : "#ffffff"}">
        ${!mine && e.image ? `<tr><td style="padding:0;font-size:0;line-height:0"><a href="${esc(o.link(path))}"><img src="${esc(e.image)}" width="542" height="285" alt="${esc(e.title)}" style="display:block;border:0;width:100%;max-width:100%;height:auto;border-radius:16px 16px 0 0"></a></td></tr>` : ""}
        <tr><td style="padding:16px 18px;text-align:${start}">
          <p dir="auto" style="margin:0;font-size:17px;line-height:1.5;font-weight:700;color:${INK}">${esc(e.title)}</p>
          ${meta("time", e.when)}
          ${e.where ? meta("place", e.where) : ""}
          ${note ? `<p style="margin:10px 0 0;font-size:14px;line-height:1.6;font-weight:700;color:${NAVY}">${esc(note)}</p>` : ""}
          ${!mine && e.about ? `<p dir="auto" style="margin:10px 0 0;font-size:14px;line-height:1.7;color:${INK}">${esc(e.about)}</p>` : ""}
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin:14px 0 0"><tr><td style="border:2px solid ${NAVY};border-radius:12px;background:#ffffff">
            ${a(path, mine ? T.eventMineLink : e.state === "waitlist" ? T.eventWaitLink : T.eventLink, `display:inline-block;padding:8px 18px;color:${NAVY};font-size:15px;font-weight:700;text-decoration:none`)}
          </td></tr></table>
        </td></tr>
      </table>`;
    out.push(section("event", mine ? T.eventMineTitle : T.eventTitle, card));
  }

  const jobs = [...(d.fitJobs ?? []), ...d.jobs.map((j) => ({ ...j, why: j.why ?? T.jobFollowed }))];
  if (jobs.length) {
    const rows = jobs.map((j, i) =>
      `<tr><td style="padding:10px 0;${i ? `border-top:1px solid ${LINE};` : ""}text-align:${start}">
        <p dir="auto" style="margin:0;font-size:15px;line-height:1.6;font-weight:700">${j.id ? a(`/app/jobs/${j.id}`, j.title, `color:${NAVY};text-decoration:none`) : `<span style="color:${INK}">${esc(j.title)}</span>`}</p>
        <p dir="auto" style="margin:0;font-size:13px;line-height:1.6;color:${INK2}">${esc([j.company, j.why].filter(Boolean).join(" · "))}</p>
      </td></tr>`);
    out.push(section("jobs", T.jobsTitle, `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join("")}</table>${more("/app/jobs", T.jobsLink)}`));
  }

  if (d.post) {
    out.push(section("question", T.postTitle,
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td dir="auto" style="border-${start}:4px solid #78BF98;background:#F4F7F9;border-radius:8px;padding:12px 16px;font-size:15px;line-height:1.7;color:${INK};text-align:${start}">${esc(d.post.title)}</td>
      </tr></table>${more(d.post.id ? `/app/asks/${d.post.id}` : "/app/asks", T.postLink)}`));
  }
  return out.join("\n");
}
