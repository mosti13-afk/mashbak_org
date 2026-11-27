import { describe, expect, it } from "vitest";
import UnknownRoute from "@/app/[locale]/[...rest]/page";

describe("unknown route under a locale", () => {
  it("hands over to the branded not-found page (HTTP 404)", () => {
    let digest = "";
    try {
      UnknownRoute();
    } catch (e) {
      digest = String((e as { digest?: string }).digest ?? "");
    }
    expect(digest).toContain("404");
  });
});
