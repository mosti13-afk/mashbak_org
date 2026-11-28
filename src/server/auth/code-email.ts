import "server-only";
import { getDict, localeMeta, type Locale } from "@/i18n";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

/** The sign-in code email (copy: app-dictionary `login.code_email`, docs/COPY-CHANGES.md). */
export function renderLoginCodeEmail(locale: Locale, code: string): { subject: string; text: string; html: string } {
  const t = getDict(locale);
  const copy = t.login.code_email;
  const dir = localeMeta[locale].dir;
  const text = copy.body.replace("{code}", code);
  const body = escapeHtml(copy.body).replace("{code}", `<bdi dir="ltr" style="font-weight:bold">${code}</bdi>`);
  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<body style="margin:0;padding:24px 12px;background:#F4F7F9;font-family:Arial,Helvetica,sans-serif;color:#13222E">
<span style="display:none;max-height:0;overflow:hidden">${escapeHtml(copy.preheader)}</span>
<div style="max-width:480px;margin:0 auto;padding:32px 24px;background:#FFFFFF;border:1px solid #E3E9EE;border-radius:24px">
<p style="margin:0 0 20px;font-size:20px;font-weight:bold;color:#0A476D">${escapeHtml(t.common.brand)}</p>
<p dir="ltr" style="margin:0 0 20px;font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center;color:#0A476D">${code}</p>
<p style="margin:0;font-size:16px;line-height:1.8">${body}</p>
</div>
</body>
</html>`;
  return { subject: copy.subject, text, html };
}
