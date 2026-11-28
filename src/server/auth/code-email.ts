import "server-only";
import { getDict, type Locale } from "@/i18n";
import { SITE_URL } from "@/lib/env";
import { emailFrame } from "@/server/notify/render";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

/**
 * The sign-in code email (copy: app-dictionary `login.code_email`, docs/COPY-CHANGES.md). D101: the same frame as every
 * other email from Mashbak (logo, footer, the Co-Impact line), with the code alone in a box that is easy to read and to
 * copy; before, it was a bare card with the brand name as text. The footer says why this email came.
 */
export function renderLoginCodeEmail(locale: Locale, code: string): { subject: string; text: string; html: string } {
  const copy = getDict(locale).login.code_email;
  const text = copy.body.replace("{code}", code);
  const inner = `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.5;color:#0A476D">${escapeHtml(copy.subject)}</h1>
      <p style="margin:0 0 12px;font-size:16px;line-height:1.8;color:#13222E">${escapeHtml(copy.lead)}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px"><tr>
        <td dir="ltr" align="center" style="background:#F4F7F9;border:1px solid #E3E9EE;border-radius:14px;padding:18px 12px;font-family:'Courier New',Courier,monospace;font-size:34px;line-height:1.2;font-weight:700;letter-spacing:8px;color:#0A476D">${code}</td>
      </tr></table>
      <p style="margin:0 0 8px;font-size:16px;line-height:1.8;color:#13222E">${escapeHtml(copy.valid)}</p>
      <p style="margin:0;font-size:14px;line-height:1.8;color:#4A5A66">${escapeHtml(copy.ignore)}</p>`;
  const html = emailFrame({ locale, subject: copy.subject, inner, site: SITE_URL, preheader: copy.preheader, why: copy.why });
  return { subject: copy.subject, text, html };
}
