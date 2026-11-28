import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { readBodyCapped, readFileField } from "@/server/storage/http";

// Review R7: the upload body is capped while it is read, whatever Content-Length says (chunked bodies included).
function streamRequest(chunks: number, chunkSize: number, headers: Record<string, string> = {}) {
  let sent = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(ctrl) {
      if (sent++ >= chunks) return ctrl.close();
      ctrl.enqueue(new Uint8Array(chunkSize));
    },
  });
  return { req: new Request("http://localhost/api/upload", { method: "POST", body, headers, duplex: "half" } as RequestInit), pulled: () => sent };
}

describe("readBodyCapped (R7)", () => {
  it("stops reading a chunked body as soon as it passes the limit", async () => {
    const { req, pulled } = streamRequest(1000, 64 * 1024, { "transfer-encoding": "chunked" });
    expect(await readBodyCapped(req, 256 * 1024)).toBeNull();
    expect(pulled()).toBeLessThan(10); // never buffered the whole 64 MB
  });

  it("returns the bytes when the body fits", async () => {
    const { req } = streamRequest(3, 1024);
    expect((await readBodyCapped(req, 4096))?.byteLength).toBe(3072);
  });

  it("readFileField answers 413 for an oversized body without a Content-Length", async () => {
    const { req } = streamRequest(200, 64 * 1024, { "content-type": "multipart/form-data; boundary=x" });
    const res = await readFileField(req, "file", 1024 * 1024);
    expect(res).toBeInstanceOf(Response);
    expect((res as Response).status).toBe(413);
  });

  it("readFileField still parses a normal multipart upload", async () => {
    const form = new FormData();
    form.set("file", new File([new Uint8Array([37, 80, 68, 70, 45, 49])], "cv.pdf", { type: "application/pdf" }));
    const res = await readFileField(new Request("http://localhost/api/upload", { method: "POST", body: form }), "file", 1024);
    expect(res).not.toBeInstanceOf(Response);
    expect((res as { bytes: Buffer }).bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });
});
