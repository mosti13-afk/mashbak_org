/**
 * A name as typed for a search: lower case, no Arabic vowel marks or tatweel, no Hebrew points, one form for the letters
 * people write both ways (أ إ آ as ا, ى as ي, ة as ه), single spaces. For matching what a person types at the door
 * against a list of names (PLAN D97); the names shown stay as they are.
 */
export function foldName(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640\u0591-\u05C7]/g, "") // Arabic vowel marks and tatweel, Hebrew points
    .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627") // alef with hamza or madda
    .replace(/\u0649/g, "\u064A") // alef maqsura as ya
    .replace(/\u0629/g, "\u0647") // ta marbuta as ha
    .replace(/\s+/g, " ")
    .trim();
}

/** Every word typed appears somewhere in the name, in any order: "saba george" finds "George Saba". */
export function nameMatches(name: string, typed: string): boolean {
  const n = foldName(name);
  return foldName(typed).split(" ").filter(Boolean).every((w) => n.includes(w));
}
