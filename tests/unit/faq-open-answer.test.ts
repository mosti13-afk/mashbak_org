import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Faq } from "@/components/site/interactive";

// The first FAQ answer is already open when the page loads, so it must be readable from the first frame. When it faded
// in on load, axe sometimes sampled it mid-fade and the acceptance sweep failed on colour contrast for /en/faq (CL-17).
// The fade belongs to an answer the visitor opens, not to the page arriving.
const items = [
  { q: "How do I apply?", a: "In three steps." },
  { q: "Who can join?", a: "Arab professionals in Israel." },
];
const html = (firstOpen?: boolean) => renderToStaticMarkup(createElement(Faq, { items, firstOpen }));

describe("Faq as the page loads (CL-17)", () => {
  it("shows the open answer with no entry animation", () => {
    const out = html();
    expect(out).toContain("In three steps.");
    expect(out).not.toContain("animate-");
  });
  it("carries no entry animation when every answer starts closed either", () => {
    expect(html(false)).not.toContain("animate-");
  });
});
