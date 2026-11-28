import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = "src/i18n/messages";
type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
function shape(v: Json, path = ""): string[] {
  if (Array.isArray(v)) return [`${path}[]`, ...v.flatMap((x, i) => shape(x, `${path}[${i}]`))];
  if (v && typeof v === "object") return Object.keys(v).sort().flatMap((k) => [`${path}.${k}`, ...shape(v[k] as Json, `${path}.${k}`)]);
  return [];
}

describe("message files (X1, CL-16)", () => {
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    it(`${file}: ar, en and he have the same keys`, () => {
      const data = JSON.parse(readFileSync(`${dir}/${file}`, "utf8")) as Record<string, Json>;
      expect(Object.keys(data).sort()).toEqual(["ar", "en", "he"]);
      expect(shape(data.en)).toEqual(shape(data.ar));
      expect(shape(data.he)).toEqual(shape(data.ar));
    });
  }
});
