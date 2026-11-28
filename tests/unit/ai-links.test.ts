import { describe, expect, it } from "vitest";
import { filterLinks, HOLD, linkFilterStream } from "@/server/ai/links";

// CL-13, decision 13: links in Mashbakni's answer reach the member only when they were written into the prompt.
const OK = "/ar/app/members/11111111-1111-4111-8111-111111111111";
const FAKE = "/ar/app/members/00000000-0000-4000-8000-000000000000";
const allowed = new Set([OK, "/ar/app/jobs/22222222-2222-4222-8222-222222222222"]);

async function viaStream(chunks: string[]): Promise<string> {
  const src = new ReadableStream<string>({ start(c) { for (const x of chunks) c.enqueue(x); c.close(); } });
  const reader = src.pipeThrough(linkFilterStream(allowed)).getReader();
  let out = "";
  for (;;) { const { done, value } = await reader.read(); if (done) break; out += value; }
  return out;
}

describe("link filter (CL-13)", () => {
  it("keeps an allowed link", () => {
    expect(filterLinks(`Meet [Lina](${OK}) soon.`, allowed)).toBe(`Meet [Lina](${OK}) soon.`);
  });

  it("strips an unknown id to its label", () => {
    expect(filterLinks(`Meet [Sami](${FAKE}).`, allowed)).toBe("Meet Sami.");
  });

  it("strips external links, including https and javascript:", () => {
    expect(filterLinks("See [docs](https://evil.example.com/x) and [x](javascript:alert(1)).", allowed)).toBe("See docs and x).");
  });

  it("leaves plain brackets and text alone", () => {
    expect(filterLinks("a [note] here (and this) [", allowed)).toBe("a [note] here (and this) [");
    expect(filterLinks("[a](/ar/app/x y)", allowed)).toBe("[a](/ar/app/x y)");
  });

  it("handles a link split across 1-character chunks", async () => {
    const text = `Hi [Lina](${OK}) and [Sami](${FAKE})!`;
    expect(await viaStream([...text])).toBe(`Hi [Lina](${OK}) and Sami!`);
  });

  it("restarts at a second [ inside a label", () => {
    expect(filterLinks(`[a [Sami](${FAKE})`, allowed)).toBe("[a Sami");
  });

  it("an unclosed [ followed by 10 KB flushes after HOLD characters, in linear time", async () => {
    const body = "x".repeat(10_000);
    const t = performance.now();
    const chunks = ["[", ...body.match(/.{1,100}/g)!];
    const src = new ReadableStream<string>({ start(c) { for (const x of chunks) c.enqueue(x); c.close(); } });
    const reader = src.pipeThrough(linkFilterStream(allowed)).getReader();
    let out = "";
    let firstAt = -1;
    let seen = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (firstAt < 0 && value) firstAt = seen;
      seen += 1;
      out += value;
    }
    expect(performance.now() - t).toBeLessThan(100);
    // Nothing was held beyond HOLD characters: the first output came within the first HOLD / 100 + 1 chunks.
    expect(firstAt).toBeLessThanOrEqual(Math.ceil(HOLD / 100) + 1);
    // The "[" is dropped so no link can form from the flushed text later.
    expect(out).toBe(body);
    expect(filterLinks(`[${"y".repeat(500)}](${FAKE})`, allowed)).toBe(`${"y".repeat(500)}](${FAKE})`);
  });
});
