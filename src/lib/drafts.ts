/* Messages Mashbakni drafted for the member (product review 11 Nov 2026: the draft could only be copied by hand).
   The prompt asks the model to wrap every drafted message in « » and to open it with the recipient's first name.
   findDrafts reads an answer and returns each draft with the member it is for, when that is unambiguous; the chat
   then offers "Send to <name>", which opens that member's page with the message ready to review. Pure and linear. */

/** `kind: "about"`: not a message to a member but a suggested About me for the member's own profile (PLAN D95); the
    chat offers "Save to my profile" for it and never "Send to". */
export interface Draft { text: string; to?: { id: string; name: string }; kind?: "about" }

/** The words Mashbakni is told to introduce a suggested About me with, in each language (the prompt quotes them). */
export const ABOUT_LEAD = { ar: "نبذة مقترحة لملفك", en: "Suggested About me for your profile", he: "תיאור מוצע לפרופיל שלך" } as const;
const ABOUT_LINE = /نبذة مقترحة|suggested about me|תיאור מוצע/i;

export const DRAFT_MIN = 40;
/** The chat request field takes 600 characters. */
export const DRAFT_MAX = 600;
export const DRAFT_STORE = "mashbak:draft";

const MEMBER_LINK = /\[([^\][\n]{1,120})\]\(\/(?:ar|en|he)\/app\/members\/([0-9a-f-]{36})\)/g;

const LETTER = /[\p{L}\p{N}]/u;
/** One-letter Arabic prefixes that attach to a name: و (and), ل (to/for), ب (with), ف (so), ك (like). */
const PREFIX = "ولبفك";
/** Whether `name` stands as a word of its own in `hay`, never inside another word ("علي" is not in "عليك", "Ali" is not
    in "Alice"); a one-letter Arabic prefix is allowed ("لعمر"). Combining marks after the name still end it. */
function hasWord(hay: string, name: string): boolean {
  for (let i = hay.indexOf(name); i >= 0; i = hay.indexOf(name, i + 1)) {
    const prev = hay[i - 1] ?? "";
    const startOk = !LETTER.test(prev) || (PREFIX.includes(prev) && !LETTER.test(hay[i - 2] ?? ""));
    if (startOk && !LETTER.test(hay[i + name.length] ?? "")) return true;
  }
  return false;
}

/** Words a draft may open with that are not a name. */
const GREETING = new Set(["hello", "hi", "hey", "there", "dear", "good", "morning", "afternoon", "evening", "greetings",
  "مرحبا", "أهلا", "اهلا", "هلا", "السلام", "عليكم", "صباح", "مساء", "الخير", "النور", "تحية", "طيبة",
  "שלום", "היי", "הי", "בוקר", "ערב", "טוב", "רב"]);
/** Whether the draft's opening clause is a greeting that names nobody ("Hello," or "مرحبًا،"); only then may it go to
    the one member the answer links. Marks are dropped first, so مرحباً, مرحبًا and مرحبا are the same word. */
function greetsNobody(body: string): boolean {
  const opening = body.split(/[،,.!؟?:;\n]/)[0] ?? "";
  return opening.replace(/\p{M}/gu, "").toLowerCase().split(/\s+/).filter(Boolean).every((w) => GREETING.has(w));
}

/** "[Name](/ar/app/members/ID)" becomes "Name", so a draft never carries markdown. */
const plain = (s: string) => s.replace(/\[([^\][\n]{1,200})\]\([^()\s]{1,300}\)/g, "$1").replace(/\*\*/g, "").replace(/[ \t]+\n/g, "\n").trim();

export function findDrafts(answer: string): Draft[] {
  const text = answer.slice(0, 8000);
  const members: { id: string; name: string; first: string }[] = [];
  for (const m of text.matchAll(MEMBER_LINK)) {
    if (members.some((x) => x.id === m[2])) continue;
    const name = m[1].trim();
    members.push({ id: m[2], name, first: name.split(/\s+/)[0] ?? "" });
  }
  const out: Draft[] = [];
  let from = 0;
  for (;;) {
    const open = text.indexOf("«", from);
    if (open < 0) break;
    const close = text.indexOf("»", open + 1);
    if (close < 0) break;
    from = close + 1;
    const body = plain(text.slice(open + 1, close));
    if (body.length < DRAFT_MIN || body.length > DRAFT_MAX * 2) continue;
    // Who it is for: the one member the draft greets; else the one member named in the line that introduces it;
    // else the only member in the answer, when the answer links them before the draft and the draft greets nobody by
    // name. Anything less clear gets no "Send to" button, only "Copy" (staging, 11 Nov: a draft for a member the
    // answer did not link was offered to the one member linked after it, in a closing tip; review, 11 Nov: names are
    // whole words, so "عليك" is not علي, and a draft greeting someone else never goes to the only linked member).
    const only = (hay: string) => { const hit = members.filter((m) => m.first.length >= 2 && hasWord(hay, m.first)); return hit.length === 1 ? hit[0] : undefined; };
    const lead = text.slice(Math.max(0, open - 200), open).trimEnd().split("\n").pop() ?? "";
    // A suggested About me (PLAN D95) is for the member's own profile: it is never offered to send to anyone
    if (ABOUT_LINE.test(lead)) {
      out.push({ text: body.slice(0, DRAFT_MAX), kind: "about" });
      if (out.length === 5) break;
      continue;
    }
    const before = text.slice(0, open);
    const sole = members.length === 1 && before.includes(`/app/members/${members[0].id})`) && greetsNobody(body) ? members[0] : undefined;
    const to = only(body.slice(0, 80)) ?? only(lead) ?? sole;
    out.push({ text: body.slice(0, DRAFT_MAX), to: to && { id: to.id, name: to.name } });
    if (out.length === 5) break;
  }
  return out;
}
