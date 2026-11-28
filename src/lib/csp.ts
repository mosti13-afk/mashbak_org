// Content-Security-Policy for pages (M6 hardening, docs/specs/09-testing-qa.md "security headers present").
// Scripts: only those carrying this request's nonce, plus what they load ('strict-dynamic' makes browsers ignore host
// lists for scripts). Next.js adds the nonce to its own scripts when the request carries this header; the Google
// sign-in script gets it from GoogleButton. Styles allow inline: React style attributes, the stylesheet that
// next.config.ts inlines (experimental.inlineCss) and the styles Google's button injects cannot carry a nonce.

export const NONCE_HEADER = "x-nonce";

export function newNonce(): string {
  return btoa(crypto.randomUUID());
}

export function buildCsp(nonce: string, dev = false): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    // Any https image: admins may paste external covers, logos and photos (schemas/admin.ts). Company icons no longer
    // come from Google in the browser (api/media/logo keeps them, 14 Nov 2026). Images cannot run code, so this stays
    // narrow where it matters.
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    `connect-src 'self' https://accounts.google.com/gsi/${dev ? " ws: wss:" : ""}`,
    "frame-src https://accounts.google.com/gsi/",
    "media-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}
