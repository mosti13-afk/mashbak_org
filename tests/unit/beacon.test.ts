import { beforeEach, describe, expect, it } from "vitest";
import { beaconBody, resetBeacon } from "@/lib/beacon";

// Review R13: the referrer goes with the first beacon of the page lifetime only; funnel steps fire once.
describe("beaconBody (R13)", () => {
  beforeEach(resetBeacon);

  it("sends the referrer only with the first beacon", () => {
    expect(JSON.parse(beaconBody("page_view", "/ar", "https://google.com/")!)).toEqual({ e: "page_view", p: "/ar", r: "https://google.com/" });
    expect(JSON.parse(beaconBody("page_view", "/ar/about", "https://google.com/")!)).toEqual({ e: "page_view", p: "/ar/about" });
    expect(JSON.parse(beaconBody("page_view", "/ar", "https://google.com/")!)).toEqual({ e: "page_view", p: "/ar" });
  });

  it("sends each funnel step once per path", () => {
    expect(beaconBody("application_started", "/ar/application", "")).not.toBeNull();
    expect(beaconBody("application_started", "/ar/application", "")).toBeNull();
    expect(beaconBody("application_step2", "/ar/application", "")).not.toBeNull();
    expect(beaconBody("application_step2", "/ar/application", "")).toBeNull();
    expect(beaconBody("application_started", "/en/application", "")).not.toBeNull();
    // page views are not deduplicated (each client navigation is a view)
    expect(beaconBody("page_view", "/ar", "")).not.toBeNull();
    expect(beaconBody("page_view", "/ar", "")).not.toBeNull();
  });
});
