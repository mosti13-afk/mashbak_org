import { beforeEach, describe, expect, it, vi } from "vitest";

// clientIp() is the address every per-IP rate limit counts (sign-in codes, Google, LinkedIn, application, contact).
// Security review 11 Nov: an IPv6 subscriber holds a whole /64, so counting each full address let one client rotate
// through 2^64 of them; IPv6 now counts by its /64.
let forwarded = "";
vi.mock("next/headers", () => ({ headers: async () => new Headers(forwarded ? { "x-forwarded-for": forwarded } : {}) }));

import { addressBucket, clientIp } from "@/server/request";

describe("clientIp", () => {
  beforeEach(() => {
    forwarded = "";
  });

  it("counts two addresses of one IPv6 /64 as one client", async () => {
    forwarded = "2001:db8:1:2:aaaa:bbbb:cccc:1";
    const a = await clientIp();
    forwarded = "2001:db8:1:2::ffff:9";
    expect(await clientIp()).toBe(a);
    forwarded = "2001:db8:1:3::1";
    expect(await clientIp()).not.toBe(a);
  });

  it("takes the last X-Forwarded-For entry (Cloud Run appends the real client)", async () => {
    forwarded = "198.51.100.7, 203.0.113.5";
    expect(await clientIp()).toBe("203.0.113.5");
    forwarded = "";
    expect(await clientIp()).toBe("unknown");
  });
});

describe("addressBucket", () => {
  it("keeps IPv4 addresses as they are", () => {
    expect(addressBucket("203.0.113.5")).toBe("203.0.113.5");
  });

  it("cuts IPv6 to its /64, whatever the notation", () => {
    expect(addressBucket("2001:DB8:0001:0002:aaaa:bbbb:cccc:dddd")).toBe("2001:db8:1:2::/64");
    expect(addressBucket("2001:db8:1:2::1")).toBe("2001:db8:1:2::/64");
    expect(addressBucket("[2001:db8:1:2::1]")).toBe("2001:db8:1:2::/64");
    expect(addressBucket("2001:db8::")).toBe("2001:db8:0:0::/64");
    expect(addressBucket("::1")).toBe("0:0:0:0::/64");
  });

  it("reads an IPv4-mapped IPv6 address as the IPv4 address", () => {
    expect(addressBucket("::ffff:203.0.113.5")).toBe("203.0.113.5");
    expect(addressBucket("::ffff:cb00:7105")).toBe("203.0.113.5");
  });

  it("keeps anything else as given (trimmed), so a malformed header still has its own bucket", () => {
    expect(addressBucket("  not-an-ip ")).toBe("not-an-ip");
  });
});
