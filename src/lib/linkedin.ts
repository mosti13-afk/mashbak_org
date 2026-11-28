// What people paste into "LinkedIn profile" (Mostafa, 15 Nov 2026: an applicant struggled with the link; PLAN D75):
// the address with or without https://, the address inside a sentence the app shares ("Check out my profile: …"),
// "in/name", or the profile name alone. All of them become one clean address; anything else is refused.

const HOST = /^(?:[a-z0-9-]+\.)*linkedin\.com$|^lnkd\.in$/i;
/** A profile name as LinkedIn writes it in the address: letters (any language, as %xx or as typed), digits, - and _. */
const NAME = /^[\p{L}\p{N}_%-]{3,100}$/u;

/** A linkedin.com (any subdomain) or lnkd.in address. */
export function isLinkedInUrl(u: string): boolean {
  try {
    return HOST.test(new URL(u).hostname);
  } catch { return false; }
}

/** The clean address for what was typed or pasted, or null when it is not a LinkedIn profile. */
export function normalizeLinkedIn(raw: string | null | undefined): string | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  // An address anywhere in the text, with or without the scheme
  // (not the tail of another host or path: "notlinkedin.com/…", "evil.example/linkedin.com/…")
  const found = text.match(/(?<![\p{L}\p{N}./@_-])(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:linkedin\.com|lnkd\.in)\/[^\s"'<>،؛]+/iu);
  if (found) {
    // Without the tracking tail a shared link carries ("?utm_source=share&utm_medium=member_ios") or a #fragment
    const url = (/^https?:\/\//i.test(found[0]) ? found[0] : `https://${found[0]}`).replace(/[?#].*$/, "").replace(/[.,;:!?)\]]+$/, "");
    return isLinkedInUrl(url) && url.length <= 300 ? url : null;
  }
  if (/\s/.test(text) || /^https?:/i.test(text) || text.includes(".")) return null; // a sentence or another site
  // "in/name", "/in/name/" or the name alone
  const name = text.replace(/^\/?(?:in\/)?/i, "").replace(/\/+$/, "").replace(/^@/, "");
  return NAME.test(name) && /\p{L}/u.test(name) ? `https://www.linkedin.com/in/${name}` : null;
}
