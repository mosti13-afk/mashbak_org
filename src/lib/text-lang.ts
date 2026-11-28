// The language of a short piece of member text (a job title, a headline, a company or a city), so a screen reader
// reads "Senior Hardware Program Manager" with an English voice inside an Arabic or Hebrew page (review 16 Nov 2026,
// A11Y-18, WCAG 3.1.2). Only Latin letters and no Arabic or Hebrew letters: "en". Anything else inherits the page.

const LATIN = /[A-Za-z]/;
const RTL_LETTERS = /[֐-׿؀-ۿݐ-ݿࢠ-ࣿיִ-﷿ﹰ-﻿]/;

export function langOf(text: string | null | undefined): "en" | undefined {
  if (!text) return undefined;
  return LATIN.test(text) && !RTL_LETTERS.test(text) ? "en" : undefined;
}
