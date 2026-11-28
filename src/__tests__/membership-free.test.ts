import { describe, expect, it } from "vitest";
import ar from "@/i18n/dict/ar";
import en from "@/i18n/dict/en";
import he from "@/i18n/dict/he";

const allStrings = (v: unknown): string[] =>
  typeof v === "string" ? [v] : v && typeof v === "object" ? Object.values(v).flatMap(allStrings) : [];

describe("site copy does not feature that membership is free", () => {
  it.each([["ar", ar], ["en", en], ["he", he]] as const)("%s", (_l, dict) => {
    const hits = allStrings(dict).filter((s) => /العضوية مجانية|membership is free|החברות חינם/i.test(s));
    expect(hits).toEqual([]);
  });
});
