import { readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileCompletion } from "@/components/app/ProfileCompletion";
import { CodeBoxes } from "@/components/auth/CodeBoxes";
import { DoneCard, EmptyState } from "@/components/shell/page";
import { PendingMain } from "@/components/shell/PendingMain";
import guidance from "@/i18n/messages/guidance.json";
import member from "@/i18n/messages/member-area.json";
import site from "@/i18n/messages/public-site.json";
import shell from "@/i18n/messages/app-shell-navigation.json";
import dropdowns from "@/server/seed/data/form-dropdown-options.json";
import { HAPTIC, buzz } from "@/lib/haptics";

// D116 (3 Dec 2026, Mostafa: "do all the changes"): the UI and UX review (claude/ui-ux-review-2026-12-03.md).

describe("haptics (UI-25)", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("has a tick, a read, a success and an error pattern", () => {
    expect(HAPTIC.tick).toBe(8);
    expect(HAPTIC.read).toBe(60);
    expect(HAPTIC.success).toEqual([12, 60, 24]);
    expect(HAPTIC.error).toEqual([40, 60, 40]);
  });
  it("does nothing where the browser cannot vibrate (iPhone) or the member asked for less motion", () => {
    vi.stubGlobal("navigator", {});
    expect(buzz("success")).toBe(false);
    const vibrate = vi.fn(() => true);
    vi.stubGlobal("navigator", { vibrate });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    expect(buzz("success")).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    expect(buzz("error")).toBe(true);
    expect(vibrate).toHaveBeenCalledWith([40, 60, 40]);
  });
});

describe("profile completion on the Profile page (UI-10)", () => {
  const copy = guidance.ar.next.completion;
  const out = renderToStaticMarkup(createElement(ProfileCompletion, {
    percent: 17, missing: ["photo", "field", "bio", "help", "cv", "city"], copy, sep: "، ",
    itemHref: (k) => `/ar/app/profile/edit/${k}`, href: "/ar/app/profile",
  }));
  it("shows three rows first and folds the rest under one line with the count", () => {
    const rows = out.split('data-testid="completion-rest"')[0];
    for (const k of ["photo", "field", "bio"]) expect(rows).toContain(`data-testid="completion-item-${k}"`);
    for (const k of ["help", "cv", "city"]) expect(rows).not.toContain(`data-testid="completion-item-${k}"`);
    expect(out).toContain('data-testid="completion-rest"');
    expect(out).toContain(`${copy.more} <span dir="ltr">(3)</span>`);
    // every part is still its own link
    for (const k of ["help", "cv", "city"]) expect(out).toContain(`href="/ar/app/profile/edit/${k}"`);
  });
});

describe("shared pieces", () => {
  it("an empty state can show Mashbakni's resting face (UI-13)", () => {
    const html = renderToStaticMarkup(createElement(EmptyState, { title: member.ar.requests.emptyUpdates, text: member.ar.requests.emptyUpdatesSub, face: "rest" }));
    expect(html).toContain('data-state="rest"');
    expect(html).toContain("لا تحديثات بعد.");
  });
  it("a done moment is announced, shows the answered face and its next step (UI-24)", () => {
    const html = renderToStaticMarkup(createElement(DoneCard, { title: "تم", actions: createElement("a", { href: "/x" }, "التالي") }));
    expect(html).toContain('role="status"');
    expect(html).toContain('data-state="answered"');
    expect(html).toContain('href="/x"');
    expect(html).toContain("toast-in");
  });
  it("the sign-in code is one real input under six boxes, so paste and the phone's suggestion work (UI-02)", () => {
    const html = renderToStaticMarkup(createElement(CodeBoxes, { label: site.ar.login.code }));
    expect(html.match(/<input/g)).toHaveLength(1);
    expect(html).toContain('autoComplete="one-time-code"');
    expect(html).toContain('inputMode="numeric"');
    expect(html.match(/grid h-14 place-items-center/g)).toHaveLength(6);
  });
});

describe("copy and data", () => {
  it("has the new words in all three languages", () => {
    for (const l of ["ar", "en", "he"] as const) {
      expect(shell[l].loading).toBeTruthy();
      expect(site[l].login.resendIn).toContain("{t}");
      expect(member[l].requests.emptyUpdates).toBeTruthy();
    }
    expect(member.ar.requests.emptyUpdates).not.toBe(member.ar.requests.empty);
  });
  it("no long dashes in the new copy", () => {
    const words = ["ar", "en", "he"].flatMap((l) => [shell[l as "ar"].loading, site[l as "ar"].login.resendIn, member[l as "ar"].requests.emptyUpdates, member[l as "ar"].requests.emptyUpdatesSub]);
    for (const w of words) expect(w).not.toMatch(/[–—]/);
  });
  it("the seed no longer carries the Egyptian cities of the reference database (UI-34)", () => {
    expect(dropdowns.some((d) => d.type === "CITY" && ["cairo", "alexandria", "giza", "mansoura"].includes(d.key))).toBe(false);
  });
});

describe("motion and loading (UI-01, UI-26)", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  it("has the three durations and the loading shimmer, stopped under reduced motion", () => {
    expect(css).toContain("--dur-fast: 150ms; --dur-base: 240ms; --dur-slow: 400ms;");
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.skel \{ animation: none; \} \}/);
    // the toast moves only (no fade that pales the text for a moment)
    expect(css).toContain("@keyframes toast-in { from { transform: translateY(8px); } to { transform: none; } }");
  });
  it("the page outline comes from the client on a link press, with no loading.tsx (a real 404 stays a 404, a live search keeps its field)", () => {
    const files = readdirSync("src/app", { recursive: true }).map(String);
    expect(files.filter((f) => f.endsWith("loading.tsx"))).toEqual([]);
    expect(readFileSync("src/app/[locale]/app/layout.tsx", "utf8")).toContain("<PendingMain>{children}</PendingMain>");
    expect(readFileSync("src/components/shell/PageLoading.tsx", "utf8")).toContain('role="status"');
  });
  it("PendingMain shows the page as it is until a link is pressed", () => {
    const html = renderToStaticMarkup(createElement(PendingMain, null, createElement("p", null, "الصفحة")));
    expect(html).toContain("الصفحة");
    expect(html).not.toContain("page-loading");
  });
});
