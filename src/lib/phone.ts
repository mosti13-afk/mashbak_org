// Phone numbers for WhatsApp, SMS and verification (docs/plans/M5.md section 2; frozen after Phase A).
// Pure and linear time; untrusted input is length-capped before parsing (lesson i).

const MAX_INPUT = 32;
const SEPARATORS = new Set([" ", "\t", "-", ".", "(", ")", "/", " "]);

/** ASCII digit for 0-9, Arabic-Indic (U+0660..0669) and Extended Arabic-Indic (U+06F0..06F9) digits; else -1. */
function digitOf(code: number): number {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 0x660 && code <= 0x669) return code - 0x660;
  if (code >= 0x6f0 && code <= 0x6f9) return code - 0x6f0;
  return -1;
}

/** E.164 from user input, or null. Input longer than 32 characters is refused before parsing (lesson i). Keeps digits and one
 *  leading +; "00" prefix to +; a leading 0 is Israeli (0501234567 to +972501234567); without +, 00 or 0 only 972... is
 *  accepted (a national number missing its 0 must not become a foreign one); result 8 to 15 digits after +.
 *  Separators (spaces, - . ( ) /) are dropped; any other character, or a + that is not first, makes the input invalid.
 *  Arabic-Indic digits are read as Western digits. A trunk 0 after +972 ("+972 050...") is dropped. */
export function toE164(raw: string): string | null {
  if (typeof raw !== "string" || raw.length > MAX_INPUT) return null;
  let digits = "";
  let plus = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const d = digitOf(raw.charCodeAt(i));
    if (d >= 0) digits += String(d);
    else if (ch === "+" && !plus && digits === "") plus = true;
    else if (!SEPARATORS.has(ch)) return null;
  }
  if (!plus) {
    if (digits.startsWith("00")) digits = digits.slice(2);
    else if (digits.startsWith("0")) digits = `972${digits.slice(1)}`;
    else if (!digits.startsWith("972")) return null; // "501234567" is not +501..., and other countries need + or 00
  }
  if (digits.startsWith("9720")) digits = `972${digits.slice(4)}`;
  if (digits.length < 8 || digits.length > 15 || digits.startsWith("0")) return null;
  return `+${digits}`;
}

/** Digits without + for Meta's "to" field and for webhook "from" comparison. */
export function waDigits(e164: string): string {
  return e164.startsWith("+") ? e164.slice(1) : e164;
}

/** Same number after normalisation (both sides through toE164). */
export function samePhone(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const x = toE164(a);
  return x !== null && x === toE164(b);
}
