/**
 * security.txt (RFC 9116; audit 22 Nov 2026, S4): where a researcher reports a problem. The address is the one the
 * public site already shows. Expires is always one year ahead, so the file never goes stale by being forgotten.
 */
export function securityTxt(now: Date, siteUrl: string): string {
  const expires = new Date(now.getTime() + 365 * 86_400_000).toISOString().replace(/\.\d{3}Z$/, "Z");
  return [
    "Contact: mailto:info@mashbak.org",
    `Expires: ${expires}`,
    "Preferred-Languages: ar, he, en",
    `Canonical: ${siteUrl.replace(/\/+$/, "")}/.well-known/security.txt`,
    "",
  ].join("\n");
}
