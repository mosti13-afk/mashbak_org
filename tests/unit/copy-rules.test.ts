import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// CL-16: copy rules over every source text file. Patterns are written as escapes so this file never matches itself.
const ROOTS = ["src", "db"];
const EXTENSIONS = /\.(ts|tsx|json|css|sql|md)$/;
const MESSAGES = /src[\\/]i18n[\\/]messages[\\/]/;
const RULES: { name: string; re: RegExp; only?: RegExp }[] = [
  { name: "en dash (U+2013)", re: /–/ },
  { name: "em dash (U+2014)", re: /—/ },
  { name: "misspelled Hebrew brand name (use משבק)", re: /משבכ/ },
  { name: "orange #F0AB5D", re: /#f0ab5d/i },
  { name: "heart emoji", re: /[❤♥\u{1F493}-\u{1F49F}\u{1F5A4}\u{1F90D}\u{1F90E}\u{1F9E1}]/u },
  // Never compare Mashbak to WhatsApp groups (docs/plans/M4.md decision 14): "WhatsApp group" in en, ar and he message files.
  {
    name: "comparison with WhatsApp groups",
    re: /WhatsApp group|\u0645\u062c\u0645\u0648\u0639\u0629 \u0627\u0644\u0648\u0627\u062a\u0633\u0627\u0628|\u05e7\u05d1\u05d5\u05e6\u05ea \u05d4\u05d5\u05d5\u05d0\u05d8\u05e1\u05d0\u05e4/i,
    only: MESSAGES,
  },
];

function walk(dir: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return EXTENSIONS.test(name) ? [path] : [];
  });
}

describe("copy rules (CL-16)", () => {
  const files = ROOTS.flatMap(walk);

  it("finds the source files", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const rule of RULES) {
    it(`no ${rule.name}`, () => {
      const hits: string[] = [];
      for (const file of files) {
        if (rule.only && !rule.only.test(file)) continue;
        readFileSync(file, "utf8")
          .split("\n")
          .forEach((line, i) => {
            if (rule.re.test(line)) hits.push(`${file}:${i + 1}: ${line.trim().slice(0, 160)}`);
          });
      }
      expect(hits, `found ${rule.name}:\n${hits.join("\n")}`).toEqual([]);
    });
  }
});

// Review of 16 Nov 2026 (CT-01, CON-03): every UI string, one by one, in all message files and the notification templates.
// Hebrew is gender-inclusive without slash forms (docs/DOMAIN-RULES.md "Copy"); a spaced hyphen is not a dash either.
const MESSAGE_DIR = join(process.cwd(), "src/i18n/messages");
const TEMPLATES = join(process.cwd(), "src/server/notify/templates.json");
// Owned by the messages package of the 16 Nov round (package A), which rewrites their Hebrew; see the todo below.
const MESSAGES_PACKAGE = new Set(["templates.json", "notify-vars.json"]);
const HEBREW_SLASH = /[֐-׿]\/[֐-׿]/;
const SPACED_HYPHEN = /\S - \S/;
const STRING_RULES: { name: string; re: RegExp }[] = [
  { name: "Hebrew slash form (such as את/ה)", re: HEBREW_SLASH },
  { name: "em or en dash", re: /[–—]/ },
  { name: "spaced hyphen used as a dash", re: SPACED_HYPHEN },
  { name: "heart emoji", re: /[❤♥\u{1F493}-\u{1F49F}\u{1F5A4}\u{1F90D}\u{1F90E}\u{1F9E1}]/u },
  { name: "misspelled Hebrew brand name", re: /משבכ/ },
];

const baseName = (file: string) => file.split(/[\\/]/).pop() ?? file;
function strings(file: string): { where: string; text: string }[] {
  const out: { where: string; text: string }[] = [];
  const walk = (o: unknown, where: string) => {
    if (typeof o === "string") out.push({ where, text: o });
    else if (Array.isArray(o)) o.forEach((v, i) => walk(v, `${where}.${i}`));
    else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, `${where}.${k}`);
  };
  walk(JSON.parse(readFileSync(file, "utf8")), baseName(file));
  return out;
}
const allFiles = [...readdirSync(MESSAGE_DIR).filter((f) => f.endsWith(".json")).map((f) => join(MESSAGE_DIR, f)), TEMPLATES];
const appFiles = allFiles.filter((f) => !MESSAGES_PACKAGE.has(baseName(f)));
const packageAFiles = allFiles.filter((f) => MESSAGES_PACKAGE.has(baseName(f)));
const hitsFor = (re: RegExp, files: string[]) => files.flatMap(strings).filter((s) => re.test(s.text)).map((s) => `${s.where}: ${s.text.slice(0, 80)}`);

describe("copy rules per UI string (review 16 Nov 2026)", () => {
  it("reads every message file and the templates", () => {
    expect(appFiles.length).toBeGreaterThan(15);
    expect(packageAFiles).toHaveLength(2);
    expect(strings(TEMPLATES).length).toBeGreaterThan(50);
  });

  it("the patterns catch what they are meant to catch", () => {
    expect(HEBREW_SLASH.test("את/ה")).toBe(true);
    expect(HEBREW_SLASH.test("מנטור/ית")).toBe(true);
    expect(HEBREW_SLASH.test("Twilio/SMS, 9:00/17:00, https://mashbak.org/he")).toBe(false);
    expect(SPACED_HYPHEN.test("Sunday - Thursday")).toBe(true);
    expect(SPACED_HYPHEN.test("sign-in, e-mail, -5, 20-minute chat")).toBe(false);
  });

  for (const rule of STRING_RULES) {
    it(`no ${rule.name} in the app's message files`, () => {
      const hits = hitsFor(rule.re, appFiles);
      expect(hits, hits.join("\n")).toEqual([]);
    });
    it(`no ${rule.name} in templates.json and notify-vars.json`, () => {
      const hits = hitsFor(rule.re, packageAFiles);
      expect(hits, hits.join("\n")).toEqual([]);
    });
  }
});
