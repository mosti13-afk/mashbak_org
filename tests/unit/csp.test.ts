import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { buildCsp, NONCE_HEADER } from "@/lib/csp";
import { proxy } from "@/proxy";

// Content-Security-Policy (M6 hardening; docs/specs/09-testing-qa.md "security headers present").
describe("buildCsp", () => {
  const csp = buildCsp("abc123");
  const directive = (name: string) => csp.split("; ").find((d) => d.startsWith(`${name} `));

  it("allows only nonced scripts and what they load, never eval in production", () => {
    expect(directive("script-src")).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(buildCsp("x", true)).toContain("'unsafe-eval'");
  });

  it("locks down objects, base, framing and form targets", () => {
    for (const d of ["object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'", "form-action 'self'", "default-src 'self'"]) {
      expect(csp.split("; ")).toContain(d);
    }
  });

  it("lets Google sign-in load its frame and calls, and nothing else from outside", () => {
    expect(directive("frame-src")).toBe("frame-src https://accounts.google.com/gsi/");
    expect(directive("connect-src")).toBe("connect-src 'self' https://accounts.google.com/gsi/");
  });

  it("shows images from any https host (admin-entered covers, logos and photos)", () => {
    expect(directive("img-src")).toBe("img-src 'self' data: blob: https:");
  });
});

describe("proxy CSP header", () => {
  it("sends a fresh nonce on every page and the same nonce to Next.js", async () => {
    const a = await proxy(new NextRequest("http://localhost:3000/ar/faq"));
    const b = await proxy(new NextRequest("http://localhost:3000/ar/faq"));
    const nonceOf = (v: string | null) => /'nonce-([^']+)'/.exec(v ?? "")?.[1];
    const na = nonceOf(a.headers.get("content-security-policy"));
    expect(na).toBeTruthy();
    expect(na).not.toBe(nonceOf(b.headers.get("content-security-policy")));
    // NextResponse.next({ request: { headers } }) exposes overridden request headers as x-middleware-request-*
    expect(a.headers.get(`x-middleware-request-${NONCE_HEADER}`)).toBe(na);
    expect(nonceOf(a.headers.get("x-middleware-request-content-security-policy"))).toBe(na);
  });

  it("leaves API routes alone", async () => {
    const res = await proxy(new NextRequest("http://localhost:3000/api/health"));
    expect(res.headers.get("content-security-policy")).toBeNull();
  });
});
