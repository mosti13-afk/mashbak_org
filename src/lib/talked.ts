import { daysSinceEnd } from "@/lib/after-event";

// «تحدّثتما؟» (the Studio's idea, Mostafa's yes 7 Dec 2026, PLAN D121): the platform knows a تشبيك request was accepted
// but not whether the two members then talked, which is the value Mashbak promises. Seven days after the yes, Home asks
// the member who sent the request, once: «هل تحدّثت مع <الاسم>؟» «نعم» / «ليس بعد». «ليس بعد» brings the WhatsApp button
// back (the D76 opening text) for a week. Nothing is sent and the other member never sees the answer
// (connection_talked, migration 0052). This file only decides which accepted request, if any, Home asks about.

/** Ask from this many Jerusalem days after the yes ... */
export const TALKED_ASK_FROM = 7;
/** ... until this many (a request older than that is left alone). */
export const TALKED_ASK_UNTIL = 21;
/** After «ليس بعد», the WhatsApp reminder stays on Home for this many days. */
export const TALKED_REMIND_DAYS = 7;

export type TalkedAnswer = { answer: "yes" | "not_yet"; answered_at: string };

export interface TalkedCandidate {
  id: string;
  direction: "incoming" | "outgoing";
  status: string;
  responded_at: string | null;
}

export type TalkedPick<C> = { c: C; state: "ask" | "remind" };

/**
 * The accepted request Home shows: a reminder after «ليس بعد» first (the newest answer), else the question about the
 * request accepted longest ago inside the window. Only the requests the viewer sent; answered «نعم» never again.
 */
export function pickTalked<C extends TalkedCandidate>(cons: C[], answers: Map<string, TalkedAnswer>, now = new Date()): TalkedPick<C> | null {
  const mine = cons.filter((c) => c.direction === "outgoing" && c.status === "accepted" && !!c.responded_at);
  const remind = mine
    .map((c) => ({ c, a: answers.get(c.id) }))
    .filter((x) => x.a?.answer === "not_yet" && daysSinceEnd(x.a.answered_at, now) < TALKED_REMIND_DAYS)
    .sort((x, z) => z.a!.answered_at.localeCompare(x.a!.answered_at))[0];
  if (remind) return { c: remind.c, state: "remind" };
  const ask = mine
    .filter((c) => !answers.has(c.id))
    .filter((c) => { const d = daysSinceEnd(c.responded_at!, now); return d >= TALKED_ASK_FROM && d <= TALKED_ASK_UNTIL; })
    .sort((a, z) => a.responded_at!.localeCompare(z.responded_at!))[0];
  return ask ? { c: ask, state: "ask" } : null;
}
