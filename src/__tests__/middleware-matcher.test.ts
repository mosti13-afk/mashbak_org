import { describe, expect, it } from "vitest";
import { config } from "@/middleware";

// The matcher is a single path-to-regexp pattern made only of a regex group, so it reads as a plain RegExp.
const runsOn = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);

describe("middleware matcher", () => {
  it("leaves public videos alone so the About intro video loads", () => {
    expect(runsOn("/videos/mashbek-intro.mp4")).toBe(false);
  });

  it("still handles pages and still skips images", () => {
    expect(runsOn("/ar/about")).toBe(true);
    expect(runsOn("/about")).toBe(true);
    expect(runsOn("/logo_color.png")).toBe(false);
  });
});
