// The old Arabic phone keypad behind /how-many-clicks («كم كبسة لتكتب اسمك؟», conference campaign, 21 Dec 2026):
// which letters sit on which number key, and what one press does. Pure, so the page and the tests share it.

/** Letters on each key, in the order repeated presses walk through them. 0 is a space; 1, * and # carry none. */
export const KEYMAP: Readonly<Record<string, string>> = {
  "2": "بتةث", "3": "اأإآىؤئء", "4": "سشصض", "5": "دذرز", "6": "جحخ", "7": "نهوي", "8": "فقكلم", "9": "طظعغ", "0": " ",
};

/** Every key on the phone, in keypad order. */
export const KEY_NAMES = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"] as const;
export type KeyName = (typeof KEY_NAMES)[number];

/** A second press on the same key within this many milliseconds moves to its next letter; later, it starts a new one. */
export const CYCLE_MS = 1100;

export type Typing = {
  text: string;
  count: number;
  /** The key whose letters are in hand, or null once the visitor paused or pressed another kind of key. */
  lastKey: string | null;
  lastAt: number;
  /** Index of the current letter on lastKey. */
  cycle: number;
  /** Presses behind each character of text, so deleting a letter takes its presses off the count. */
  presses: number[];
};

export const EMPTY: Typing = { text: "", count: 0, lastKey: null, lastAt: 0, cycle: 0, presses: [] };

export const isKey = (k: string): k is KeyName => (KEY_NAMES as readonly string[]).includes(k);

/** One press at time `now` (ms). Keys without letters leave the text and the count as they are. */
export function press(s: Typing, key: string, now: number): Typing {
  const letters = KEYMAP[key];
  if (!letters) return s;
  if (key === s.lastKey && now - s.lastAt < CYCLE_MS && letters.length > 1) {
    const cycle = (s.cycle + 1) % letters.length;
    const presses = [...s.presses.slice(0, -1), (s.presses.at(-1) ?? 0) + 1];
    return { text: s.text.slice(0, -1) + letters[cycle], count: s.count + 1, lastKey: key, lastAt: now, cycle, presses };
  }
  return { text: s.text + letters[0], count: s.count + 1, lastKey: key, lastAt: now, cycle: 0, presses: [...s.presses, 1] };
}

/** Deletes the last character and its presses: the count stays the cost of what is on the screen. */
export function deleteLast(s: Typing): Typing {
  if (!s.text) return { ...s, lastKey: null };
  const presses = s.presses.slice(0, -1);
  return { ...EMPTY, text: s.text.slice(0, -1), count: presses.reduce((a, b) => a + b, 0), presses };
}

/** The state of a word already typed (the opening example). */
export function typed(word: string): Typing {
  const presses = [...word].map((ch) => keyOf(ch)?.presses ?? 0);
  return { ...EMPTY, text: word, count: presses.reduce((a, b) => a + b, 0), presses };
}

/** The key and position of one character, or null when the keypad cannot type it. */
export function keyOf(ch: string): { key: string; presses: number } | null {
  for (const [key, letters] of Object.entries(KEYMAP)) {
    const i = letters.indexOf(ch);
    if (i >= 0) return { key, presses: i + 1 };
  }
  return null;
}

/** The presses that type `word`, key by key (letters on the same key in a row need a pause between them). */
export function pressPlan(word: string): [string, number][] {
  return [...word].flatMap((ch) => {
    const k = keyOf(ch);
    return k ? [[k.key, k.presses] as [string, number]] : [];
  });
}

/** How many presses `word` takes (مشبكني = 16, مصطفى = 15). */
export const pressesFor = (word: string) => pressPlan(word).reduce((n, [, p]) => n + p, 0);

/** The example the page opens with and shows on demand. */
export const EXAMPLE = "مشبكني";

/** Longest name a shared link carries (characters, spaces included). */
export const MAX_NAME = 24;

/**
 * A name from a shared link (?name=), made safe to show and to type on the keypad: only characters the keypad has
 * (Arabic letters and the space), spaces collapsed, at most MAX_NAME characters. "" when nothing usable is left.
 */
export function cleanName(raw: string | null | undefined): string {
  const kept = [...(raw ?? "").normalize("NFC")].map((ch) => (/\s/.test(ch) ? " " : ch)).filter((ch) => ch === " " || keyOf(ch) !== null);
  const name = kept.join("").replace(/ +/g, " ").trim().slice(0, MAX_NAME).trim();
  return /[^ ]/.test(name) ? name : "";
}

/** Touches the same text takes on today's keyboard: one per character (مشبكني = 6, "علي حسن" = 7). */
export const touchesFor = (text: string) => [...text.trim()].length;

/** Beats per second of the share video's music (128 bpm). */
export const STORY_BPM = 128;

/**
 * The share video's timeline in beats, as in the campaign's website story (22 Dec 2026): four beats of intro, then
 * one press per beat (half a beat for names over 20 presses), a beat of rest where the next letter sits on the same
 * key, the result a beat and a half after the last press, the call to action five beats later, the end eleven after.
 */
export function storyBeats(word: string) {
  const plan = pressPlan(word);
  const n = plan.reduce((s, [, p]) => s + p, 0);
  const step = n > 20 ? 0.5 : 1;
  const presses: { beat: number; key: string }[] = [];
  const letters: number[] = []; // beat of each letter's last press
  let x = 4;
  plan.forEach(([key, times], j) => {
    if (j && plan[j - 1][0] === key) x += step;
    for (let i = 0; i < times; i++) { presses.push({ beat: x, key }); x += step; }
    letters.push(x - step);
  });
  const last = presses.at(-1)?.beat ?? 3;
  const result = last + 1.5, cta = result + 5;
  return { presses, letters, last, result, cta, end: cta + 11 };
}
