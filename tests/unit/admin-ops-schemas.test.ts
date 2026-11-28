import { describe, expect, it } from "vitest";
import { CheckinSchema, CompanySchema, EventSchema, JobModerationSchema, slugify } from "@/lib/schemas/admin-ops";

// Admin event, company, check-in and job moderation forms (docs/plans/M3.md section 2, D4, D5, D6, CL-11).
const ID = "0b9d6a8e-3f1c-4b7a-9c2d-5e6f7a8b9c0d";
const event = (o: Record<string, string> = {}) => ({
  id: "", title_ar: "لقاء", starts_at: "2026-11-24T18:30", ends_at: "2026-11-24T20:30", capacity: "2",
  cancellation_deadline_hours: "12", status: "published", ...o,
});

describe("EventSchema", () => {
  it("reads datetime-local values as Asia/Jerusalem time", () => {
    const r = EventSchema.parse(event());
    expect(r.starts_at).toBe("2026-11-24T16:30:00.000Z"); // UTC+2 in November
    expect(r.ends_at).toBe("2026-11-24T18:30:00.000Z");
    expect(EventSchema.parse(event({ starts_at: "2026-07-01T10:00", ends_at: "2026-07-01T11:00" })).starts_at).toBe("2026-07-01T07:00:00.000Z"); // UTC+3
    expect(r.capacity).toBe(2);
    expect(r.registration_ends_at).toBeNull();
    expect([r.waitlist_enabled, r.send_24h_reminder, r.send_2h_reminder]).toEqual([false, false, false]);
  });

  it("keeps checkboxes, the program and the registration end", () => {
    const r = EventSchema.parse(event({ send_2h_reminder: "on", waitlist_enabled: "on", program_id: ID, registration_ends_at: "2026-11-24T12:00" }));
    expect([r.send_2h_reminder, r.waitlist_enabled, r.program_id]).toEqual([true, true, ID]);
    expect(r.registration_ends_at).toBe("2026-11-24T10:00:00.000Z");
  });

  it("refuses an end before the start", () => {
    const r = EventSchema.safeParse(event({ ends_at: "2026-11-24T17:00" }));
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]).toMatchObject({ path: ["ends_at"], message: "before_start" });
  });

  it("refuses a registration end after the start", () => {
    const r = EventSchema.safeParse(event({ registration_ends_at: "2026-11-24T19:00" }));
    expect(r.error?.issues[0]).toMatchObject({ path: ["registration_ends_at"], message: "after_start" });
  });

  it("refuses an online event without an https link", () => {
    expect(EventSchema.safeParse(event({ is_online: "on" })).error?.issues[0].path).toEqual(["online_url"]);
    expect(EventSchema.safeParse(event({ is_online: "on", online_url: "http://zoom.us/j/1" })).success).toBe(false);
    expect(EventSchema.safeParse(event({ is_online: "on", online_url: "https://zoom.us/j/1" })).success).toBe(true);
  });

  it("refuses a missing Arabic title, a capacity out of range and an unknown status", () => {
    expect(EventSchema.safeParse(event({ title_ar: " " })).success).toBe(false);
    expect(EventSchema.safeParse(event({ capacity: "0" })).success).toBe(false);
    expect(EventSchema.safeParse(event({ capacity: "5001" })).success).toBe(false);
    expect(EventSchema.safeParse(event({ status: "archived" })).success).toBe(false);
    expect(EventSchema.safeParse(event({ cancellation_deadline_hours: "169" })).success).toBe(false);
  });

  it("accepts uploaded and https covers only", () => {
    expect(EventSchema.parse(event({ cover_url: `/api/media/event/${ID}/${ID}.webp` })).cover_url).toBe(`/api/media/event/${ID}/${ID}.webp`);
    expect(EventSchema.parse(event({ cover_url: "https://example.com/c.jpg" })).cover_url).toBe("https://example.com/c.jpg");
    expect(EventSchema.safeParse(event({ cover_url: "javascript:alert(1)" })).success).toBe(false);
  });
});

describe("CompanySchema", () => {
  it("generates the slug from the name and lower-cases aliases", () => {
    const r = CompanySchema.parse({ name: "Check Point Software", aliases: "CheckPoint, צ'ק פוינט\nCHECKPOINT", location_filter: "israel" });
    expect(r.slug).toBe("check-point-software");
    expect(r.aliases).toEqual(["checkpoint", "צ'ק פוינט"]);
    expect(r.website).toBeNull();
  });

  it("keeps a given slug, lower-cased, and refuses a slug that cannot be made", () => {
    expect(CompanySchema.parse({ name: "Wix", slug: "WIX-com", location_filter: "all" }).slug).toBe("wix-com");
    expect(CompanySchema.safeParse({ name: "מונדיי", location_filter: "israel" }).error?.issues[0].path).toEqual(["slug"]);
    expect(slugify("  Monday.com  ")).toBe("monday-com");
  });

  it("adds https to bare website links", () => {
    expect(CompanySchema.parse({ name: "Wix", website: "wix.com", location_filter: "all" }).website).toBe("https://wix.com");
  });

  it("careers_url is https only (bare hosts get https://, http:// is refused)", () => {
    expect(CompanySchema.parse({ name: "Wix", careers_url: "careers.wix.com", location_filter: "all" }).careers_url).toBe("https://careers.wix.com");
    expect(CompanySchema.safeParse({ name: "Wix", careers_url: "http://careers.wix.com", location_filter: "all" }).success).toBe(false);
    expect(CompanySchema.parse({ name: "Wix", careers_url: "", location_filter: "all" }).careers_url).toBeNull();
  });
});

describe("CheckinSchema", () => {
  it("extracts the code from the full QR link", () => {
    const r = CheckinSchema.parse({ event_id: ID, code: `https://mashbak.org/ar/admin/events/${ID}?tab=checkin&code=A1B2C3D4E5F60718` });
    expect(r.code).toBe("a1b2c3d4e5f60718");
    // the door link the ticket QR carries since 13 Nov 2026
    expect(CheckinSchema.parse({ event_id: ID, code: `https://mashbak.org/ar/app/events/${ID}/door?code=A1B2C3D4E5F60718` }).code).toBe("a1b2c3d4e5f60718");
  });

  it("accepts a typed code with spaces in any case", () => {
    expect(CheckinSchema.parse({ event_id: ID, code: " a1b2 C3D4 e5f6 0718 " }).code).toBe("a1b2c3d4e5f60718");
  });

  it("refuses a code of the wrong length or alphabet", () => {
    expect(CheckinSchema.safeParse({ event_id: ID, code: "a1b2c3d4" }).success).toBe(false);
    expect(CheckinSchema.safeParse({ event_id: ID, code: "zzzzzzzzzzzzzzzz" }).success).toBe(false);
  });
});

describe("JobModerationSchema", () => {
  it("reads open as a flag", () => {
    expect(JobModerationSchema.parse({ id: ID, open: "0" })).toEqual({ id: ID, open: false });
    expect(JobModerationSchema.safeParse({ id: ID, open: "yes" }).success).toBe(false);
  });
});
