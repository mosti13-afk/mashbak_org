import { describe, expect, it } from "vitest";
import { ConnectionSchema, LocaleSchema, PrefsSchema, RespondConnectionSchema } from "@/lib/schemas/community";
import { CATEGORIES, CHANNELS } from "@/lib/notify/prefs";

// A12 (notification settings), A11 (account language), spec 7.6 (chat requests); docs/plans/M3.md task A2.4.
const ID = "8f8e0c7a-1d2b-4c3d-9e4f-5a6b7c8d9e0f";

describe("PrefsSchema (A12)", () => {
  it("gives all 15 category by channel booleans plus the three master switches", () => {
    const p = PrefsSchema.parse({ notify_email: "on", "events.email": "on", "requests.whatsapp": "on" });
    expect(p.notify_email).toBe(true);
    expect(p.notify_whatsapp).toBe(false);
    expect(p.notify_sms).toBe(false);
    const flat = CATEGORIES.flatMap((c) => CHANNELS.map((ch) => p.notify_prefs[c]?.[ch]));
    expect(flat).toHaveLength(15);
    expect(flat.every((b) => typeof b === "boolean")).toBe(true);
    expect(p.notify_prefs.events?.email).toBe(true);
    expect(p.notify_prefs.requests?.whatsapp).toBe(true);
    expect(p.notify_prefs.digest?.email).toBe(false);
  });

  it("reads an empty form as everything off (unchecked boxes are absent)", () => {
    const p = PrefsSchema.parse({});
    expect(Object.values(p.notify_prefs).flatMap((c) => Object.values(c ?? {}))).toEqual(Array(15).fill(false));
  });
});

describe("LocaleSchema (A11)", () => {
  it("accepts member-area paths", () => {
    expect(LocaleSchema.parse({ to: "en", path: "/app/account" })).toEqual({ to: "en", path: "/app/account" });
    expect(LocaleSchema.safeParse({ to: "he", path: "/app" }).success).toBe(true);
    expect(LocaleSchema.safeParse({ to: "he", path: "/app/activity?tab=sent" }).success).toBe(true);
  });

  it("refuses paths outside /app, absolute and protocol-relative URLs, and unknown locales", () => {
    for (const path of ["/admin", "/apply", "/application", "https://evil.example/app", "//evil.example/app", "/app//evil.example", "/app\\evil", "app/account", ""]) {
      expect(LocaleSchema.safeParse({ to: "en", path }).success, path).toBe(false);
    }
    expect(LocaleSchema.safeParse({ to: "fr", path: "/app" }).success).toBe(false);
  });
});

describe("ConnectionSchema (spec 7.6)", () => {
  it("needs a member id and a message of 5 to 600 characters", () => {
    expect(ConnectionSchema.safeParse({ to: ID, message: "Hello there" }).success).toBe(true);
    expect(ConnectionSchema.safeParse({ to: ID, message: "Hi" }).success).toBe(false);
    expect(ConnectionSchema.safeParse({ to: ID, message: "x".repeat(601) }).success).toBe(false);
    expect(ConnectionSchema.safeParse({ to: "not-a-uuid", message: "Hello there" }).success).toBe(false);
  });

  it("parses accept and decline", () => {
    expect(RespondConnectionSchema.parse({ id: ID, accept: "1" }).accept).toBe(true);
    expect(RespondConnectionSchema.parse({ id: ID, accept: "0" }).accept).toBe(false);
    expect(RespondConnectionSchema.safeParse({ id: ID, accept: "yes" }).success).toBe(false);
  });
});
