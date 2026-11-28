import type { Locale } from "@/i18n/config";
import dict from "@/i18n/messages/app-dictionary.json";

// The first WhatsApp message after a chat request is accepted (Mostafa, 15 Nov 2026: "مرحبًا، تواصلنا عبر مشبك" said
// too little; he chose the wording with the names and the sender's work; PLAN D76). The link opens WhatsApp with the
// text already written; the member can still change it. Both members see the button, so there are two wordings: the
// one who asked thanks for the acceptance, the one who accepted says so.

type Me = { full_name_ar?: string | null; full_name_en?: string | null; headline?: string | null; company?: string | null };
type Other = { full_name_ar?: string | null; full_name_en?: string | null };
const nameOf = (p: Other, locale: Locale) => ((locale === "ar" ? p.full_name_ar || p.full_name_en : p.full_name_en || p.full_name_ar) ?? "").trim();
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/**
 * `asked`: the viewer sent the request (the other member accepted it). The other member is greeted by first name; the
 * sender gives their full name, and their role and company when the profile has them.
 */
export function waOpening(locale: Locale, me: Me, other: Other, asked: boolean): string {
  const T = dict[locale].app.connections;
  const name = nameOf(other, locale).split(/\s+/)[0] ?? "";
  const mine = nameOf(me, locale);
  const role = (me.headline ?? "").trim();
  const company = (me.company ?? "").trim();
  const who = role && company ? fill(T.waWhoWork, { me: mine, role, company }) : role ? fill(T.waWhoRole, { me: mine, role }) : mine;
  // A profile without a name on either side falls back to the short sentence
  if (!name || !mine) return T.waText;
  return fill(asked ? T.waAsked : T.waAccepted, { name, who });
}
