import { Readable } from "node:stream";
import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { fixtureFetcher, fixturePath } from "@/server/careers/fixtures";
import { assertPublicUrl, createSafeFetch, isBlockedAddress, type Resolve, type Transport } from "@/server/careers/safe-fetch";

// Security (SSRF): docs/plans/M4.md decision 9, task A2.7. No network: injected resolver and transport.

describe("isBlockedAddress", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::", "fd00::1", "fe80::1",
    "::ffff:10.0.0.1", "::ffff:a00:1", "::ffff:169.254.169.254", "0:0:0:0:0:ffff:7f00:1", "ff02::1", "224.0.0.1", "255.255.255.255", "198.18.0.1",
    "192.0.0.8", "64:ff9b::a00:1", "not-an-ip", ""])("%j is blocked", (ip) => expect(isBlockedAddress(ip)).toBe(true));
  it.each(["8.8.8.8", "2606:4700::1111", "1.1.1.1", "::ffff:8.8.8.8", "172.32.0.1"])("%j is allowed", (ip) => expect(isBlockedAddress(ip)).toBe(false));

  // M4 review C10: IPv6 ranges that reach IPv4 space (6to4, Teredo, SIIT, local NAT64) and other reserved ranges.
  it.each([
    "2002:a00:1::1", "2002:7f00:1::", "2002:a9fe:a9fe::1", "2001:0:4136:e378:8000:63bf:3fff:fdd2", "2001::1", "::ffff:0:a00:1", "::ffff:0:7f00:1",
    "0:0:0:0:ffff:0:a9fe:a9fe", "64:ff9b:1::a00:1", "64:ff9b:1:ffff::1", "fec0::1", "feff::1", "100::1", "100::ffff:ffff:ffff:ffff", "2001:db8::1",
    "192.88.99.1", "192.0.2.10", "198.51.100.7", "203.0.113.200", "[2002:a00:1::1]",
  ])("%j is blocked (C10)", (ip) => expect(isBlockedAddress(ip)).toBe(true));
  it.each(["2001:4860:4860::8888", "2001:1::1", "2003::1", "64:ff9b:2::1", "100:0:0:1::1", "192.88.100.1", "2a00:1450:4001::200e"])(
    "%j is still allowed (C10)", (ip) => expect(isBlockedAddress(ip)).toBe(false));
});

describe("assertPublicUrl", () => {
  it.each(["http://example.com/jobs", "https://example.com:8443/jobs", "https://localhost/x", "https://metadata.google.internal/computeMetadata/v1/",
    "https://foo.internal/", "https://printer.local/", "https://app.localhost/", "https://127.0.0.1/", "https://[::1]/", "https://169.254.169.254/latest",
    "https://intranet/", "https://user:pw@example.com/", "ftp://example.com/", "not a url", "https://[::ffff:10.0.0.1]/"])("%j is refused", (u) =>
    expect(() => assertPublicUrl(u)).toThrow("blocked"));
  it.each(["https://boards.greenhouse.io/acme", "https://example.com:443/x", "https://8.8.8.8/", "https://careers.example.co.il/jobs?x=1"])("%j is allowed", (u) =>
    expect(assertPublicUrl(u).protocol).toBe("https:"));
});

const PUBLIC: Record<string, string> = { "careers.example.com": "93.184.216.34", "jobs.example.com": "93.184.216.35", "evil.example.com": "10.0.0.5", "mixed.example.com": "93.184.216.36" };
const resolve: Resolve = async (h) => {
  if (h === "mixed.example.com") return [{ address: "93.184.216.36", family: 4 }, { address: "127.0.0.1", family: 4 }];
  const a = PUBLIC[h];
  if (!a) throw new Error("ENOTFOUND");
  return [{ address: a, family: 4 }];
};
type Canned = { status: number; headers?: Record<string, string>; body?: Buffer | string | (() => AsyncIterable<Buffer>) };
function transport(routes: Record<string, Canned>, seen: string[] = []): Transport {
  return async (u, o) => {
    await o.resolve(u.hostname); // what the real connect does (custom lookup)
    seen.push(`${o.method} ${u.toString()}`);
    const r = routes[u.toString()];
    if (!r) return { status: 404, headers: {}, body: Readable.from([]) };
    const body = typeof r.body === "function" ? r.body() : Readable.from(r.body === undefined ? [] : [Buffer.from(r.body)]);
    return { status: r.status, headers: r.headers ?? {}, body };
  };
}

describe("createSafeFetch", () => {
  it("fetches, decompresses gzip and br, sends the bot user agent and no cookies", async () => {
    let sent: Record<string, string> = {};
    const t: Transport = async (u, o) => {
      sent = o.headers;
      await o.resolve(u.hostname);
      const gz = u.pathname === "/gz";
      return { status: 200, headers: { "content-encoding": gz ? "gzip" : "br" }, body: Readable.from([gz ? zlib.gzipSync("hello gzip") : zlib.brotliCompressSync("hello br")]) };
    };
    const f = createSafeFetch({ resolve, transport: t });
    expect((await f("https://careers.example.com/gz", { headers: { Cookie: "a=b", Authorization: "x" } })).text).toBe("hello gzip");
    expect(sent["user-agent"]).toMatch(/MashbakJobsBot/);
    expect(sent.cookie).toBeUndefined();
    expect(sent.authorization).toBeUndefined();
    expect((await f("https://careers.example.com/br")).text).toBe("hello br");
  });

  it("refuses a host that resolves to a private address, including one of several", async () => {
    const f = createSafeFetch({ resolve, transport: transport({}) });
    await expect(f("https://evil.example.com/")).rejects.toThrow("blocked");
    await expect(f("https://mixed.example.com/")).rejects.toThrow("blocked");
  });

  it("follows redirects, re-validating each target; a redirect to a blocked target is refused", async () => {
    const seen: string[] = [];
    const f = createSafeFetch({ resolve, transport: transport({
      "https://careers.example.com/a": { status: 302, headers: { location: "/b" } },
      "https://careers.example.com/b": { status: 301, headers: { location: "https://jobs.example.com/c" } },
      "https://jobs.example.com/c": { status: 200, body: "ok" },
      "https://careers.example.com/to-private": { status: 302, headers: { location: "https://evil.example.com/" } },
      "https://careers.example.com/to-metadata": { status: 307, headers: { location: "http://169.254.169.254/computeMetadata/v1/" } },
      "https://careers.example.com/to-ip": { status: 303, headers: { location: "https://10.0.0.1/" } },
    }, seen) });
    const r = await f("https://careers.example.com/a");
    expect(r).toMatchObject({ status: 200, url: "https://jobs.example.com/c", text: "ok" });
    expect(seen).toEqual(["GET https://careers.example.com/a", "GET https://careers.example.com/b", "GET https://jobs.example.com/c"]);
    await expect(f("https://careers.example.com/to-private")).rejects.toThrow("blocked");
    await expect(f("https://careers.example.com/to-metadata")).rejects.toThrow("blocked");
    await expect(f("https://careers.example.com/to-ip")).rejects.toThrow("blocked");
  });

  it("stops after 5 redirects", async () => {
    const routes: Record<string, Canned> = {};
    for (let i = 0; i < 10; i++) routes[`https://careers.example.com/${i}`] = { status: 302, headers: { location: `/${i + 1}` } };
    await expect(createSafeFetch({ resolve, transport: transport(routes) })("https://careers.example.com/0")).rejects.toThrow("redirects");
  });

  it("aborts beyond maxBytes", async () => {
    const f = createSafeFetch({ resolve, transport: transport({ "https://careers.example.com/big": { status: 200, body: "x".repeat(5000) } }) });
    await expect(f("https://careers.example.com/big", { maxBytes: 1000 })).rejects.toThrow("too_large");
    expect((await f("https://careers.example.com/big", { maxBytes: 5000 })).text).toHaveLength(5000);
  });

  it("times out", async () => {
    const hang: Transport = (_u, o) => new Promise((_, ko) => o.signal.addEventListener("abort", () => ko(new Error("aborted"))));
    await expect(createSafeFetch({ resolve, transport: hang })("https://careers.example.com/slow", { timeoutMs: 30 })).rejects.toThrow("timeout");
    const slowBody: Transport = async () => ({ status: 200, headers: {}, body: (async function* () { yield Buffer.from("a"); await new Promise((r) => setTimeout(r, 200)); yield Buffer.from("b"); })() });
    await expect(createSafeFetch({ resolve, transport: slowBody })("https://careers.example.com/slow", { timeoutMs: 30 })).rejects.toThrow("timeout");
  });

  it("refuses http:// and odd ports before any lookup", async () => {
    const seen: string[] = [];
    const f = createSafeFetch({ resolve, transport: transport({}, seen) });
    await expect(f("http://careers.example.com/")).rejects.toThrow("blocked");
    await expect(f("https://careers.example.com:8443/")).rejects.toThrow("blocked");
    expect(seen).toEqual([]);
  });
});

describe("fixture fetcher", () => {
  it("answers from index.json, 404 for unknown URLs, refuses traversal and blocked URLs", async () => {
    const f = fixtureFetcher("tests/fixtures/careers");
    expect((await f("https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true")).status).toBe(200);
    expect((await f("https://example.com/unknown")).status).toBe(404);
    await expect(f("https://localhost/x")).rejects.toThrow("blocked");
    expect(fixturePath("/srv/fx", "../../etc/passwd")).toBeNull();
    expect(fixturePath("/srv/fx", "/etc/passwd")).toBeNull();
    expect(fixturePath("/srv/fx", "a/b.json")).toBe("/srv/fx/a/b.json");
  });
});
