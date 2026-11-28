// The wording helpers of an in-app notification. Pure (no database, no env), so the demo seed writes its notifications
// the way notify() does (D101: the demo Activity showed whole letters with their greeting, production did not).

/**
 * The in-app text of a notification (review 16 Nov 2026, MSG-06): the email body without its greeting paragraph
 * ("أهلًا رنا،", "Hi Rana,", "מזל טוב רנה!"), so ten items in Activity do not read like ten letters. The rest is one line
 * (Activity shows two lines of it): a sentence that ends in punctuation is followed by a space, a bare line such as
 * "الموعد: ..." by " · ". A body whose first paragraph is not a short greeting line is kept whole.
 */
export function inAppBody(body: string): string {
  const parts = body.split("\n\n");
  const first = parts[0]?.trim() ?? "";
  if (parts.length < 2 || first.includes("\n") || first.length > 60 || !/[،,!]$/.test(first)) return body;
  const lines = parts.slice(1).flatMap((x) => x.split("\n")).map((x) => x.trim()).filter(Boolean);
  return lines.reduce((acc, line) => (!acc ? line : `${acc}${/[.!?؟:»”)]$/.test(acc) ? " " : " · "}${line}`), "");
}

/**
 * The name a message greets a member by (review 16 Nov 2026, MSG-15): the first word of the display name, as the event
 * WhatsApp messages do, with the compound first names kept whole ("عبد الله", "Abed Elrahman"). Admin emails keep the
 * full name.
 */
export function greetingName(full: string | null | undefined): string {
  const words = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  if (words.length > 1 && /^(عبد|عبدال|abd|abed|abdel|abdul|עבד|עבדאל)$/i.test(words[0])) return `${words[0]} ${words[1]}`;
  return words[0];
}
