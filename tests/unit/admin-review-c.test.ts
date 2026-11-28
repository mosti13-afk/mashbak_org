import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Notice, Tabs } from "@/components/ui";
import ops from "@/i18n/messages/admin-ops.json";
import { NO_ATTENTION, navBadges, needsYou } from "@/lib/admin-attention";
import { groupEmails, matchesRegistration } from "@/lib/admin-search";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { hidesLogText } from "@/lib/private-log";
import { SETTING_GROUPS, SETTING_KEYS, UNUSED_SETTING_KEYS, settingsLayout } from "@/lib/schemas/settings";

// Review of 16 Nov 2026, package C (Admin). Each block names the finding it covers.

describe("CON-06: one date and time shape, 24-hour in every language", () => {
  const iso = "2026-11-19T17:00:00Z"; // 19:00 in Jerusalem
  // The clock stays in the year of `iso`: a date in another year gets its year added (audit 22 Nov 2026, B3), which
  // would turn "19 Nov · 19:00" into "19 Nov 2026 · 19:00" from 1 January 2027 on
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-11-22T12:00:00Z"), toFake: ["Date"] }));
  afterEach(() => vi.useRealTimers());
  it("fmtDateTime joins the date and a 24-hour time with a middle dot", () => {
    for (const l of ["ar", "en", "he"] as const) {
      const s = fmtDateTime(iso, l);
      expect(s, l).toMatch(/ · 19:00$/);
      expect(s, l).not.toMatch(/[٠-٩]|PM|AM/);
    }
  });
  it("fmtDateTime drops time parts passed with the date options", () => {
    expect(fmtDateTime(iso, "en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })).toBe("19 Nov · 19:00");
  });
  it("fmtDate asked for an hour keeps the 24-hour clock in Arabic (was 07:00 م)", () => {
    const s = fmtDate(iso, "ar", { hour: "2-digit", minute: "2-digit" });
    expect(s).toContain("19:00");
    expect(s).not.toMatch(/\s[مص]$/);
  });
});

describe("ADM-01 to ADM-04: what waits on the team", () => {
  it("Needs you keeps the order and hides zeros", () => {
    const rows = needsYou({ ...NO_ATTENTION, pending: 3, deletion: 1, contact: 2 });
    expect(rows.map((r) => r.key)).toEqual(["pending", "deletion", "contact"]);
    expect(needsYou(NO_ATTENTION)).toEqual([]);
  });
  it("a deletion request 21 days old makes its row urgent and the members badge red", () => {
    const a = { ...NO_ATTENTION, deletion: 2, deletionLate: 1 };
    expect(needsYou(a).find((r) => r.key === "deletion")?.urgent).toBe(true);
    expect(navBadges(a)).toMatchObject({ members: 2, membersTone: "red" });
    expect(navBadges({ ...a, deletionLate: 0 }).membersTone).toBe("navy");
  });
  it("the notifications badge is unread WhatsApp plus failed sends of 7 days", () => {
    expect(navBadges({ ...NO_ATTENTION, unreadWa: 2, failed7d: 3 }).notifications).toBe(5);
  });
});

describe("UI-02, ADM-12: settings grouped, unused keys hidden", () => {
  const layout = settingsLayout([...SETTING_KEYS, "SOME_NEW_KEY"]);
  const shown = layout.flatMap((g) => g.keys);
  it("hides the 18 keys the site never reads", () => {
    expect(UNUSED_SETTING_KEYS).toHaveLength(18);
    for (const k of UNUSED_SETTING_KEYS) expect(shown, k).not.toContain(k);
  });
  it("shows the groups in order, home first with the hero numbers, and keeps an unknown key under other", () => {
    expect(layout.map((g) => g.group)).toEqual(["home", "about", "contact", "limits", "other"]);
    expect(layout[0].keys[0]).toBe("HERO_FACTS");
    expect(layout.at(-1)?.keys).toEqual(["SOME_NEW_KEY"]);
  });
  it("every grouped key has a name in ar, en and he", () => {
    for (const l of ["ar", "en", "he"] as const) {
      const labels = ops[l].settings.labels as Record<string, string>;
      for (const k of SETTING_GROUPS.flatMap((g) => g.keys)) expect(labels[k], `${l} ${k}`).toBeTruthy();
    }
  });
});

describe("SEC-05: private member messages leave the send log view once final", () => {
  it("hides the text of a chat request after it was sent, failed, skipped or simulated", () => {
    for (const s of ["sent", "failed", "skipped", "simulated"]) expect(hidesLogText("connection_request", s), s).toBe(true);
  });
  it("keeps it while pending (retries) and for every other template", () => {
    expect(hidesLogText("connection_request", "pending")).toBe(false);
    expect(hidesLogText("event_registered", "sent")).toBe(false);
    expect(hidesLogText(null, "sent")).toBe(false);
  });
});

describe("ADM-10, ADM-20: searching registrations and pasting group emails", () => {
  const p = { names: ["هدى خوري", "Huda Khoury"], email: "huda@example.com", phone: "+972541234567" };
  it("finds a registration by either name spelling, email, or a phone typed either way", () => {
    expect(matchesRegistration("هدى", p)).toBe(true);
    expect(matchesRegistration("khoury", p)).toBe(true);
    expect(matchesRegistration("HUDA@", p)).toBe(true);
    expect(matchesRegistration("054-123", p)).toBe(true);
    expect(matchesRegistration("+972 54 1234567", p)).toBe(true);
    expect(matchesRegistration("12", p)).toBe(false);
    expect(matchesRegistration("rami", p)).toBe(false);
  });
  it("splits pasted emails by line, comma or space, drops invalid and repeated ones, caps at 50", () => {
    expect(groupEmails("A@x.co\nb@x.co, a@x.co; not-an-email  c@x.co")).toEqual(["a@x.co", "b@x.co", "c@x.co"]);
    expect(groupEmails(Array.from({ length: 60 }, (_, i) => `m${i}@x.co`).join("\n"))).toHaveLength(50);
  });
});

describe("A11Y-06 and UI-01: Notice roles and one tab look", () => {
  it("a red notice is an alert, the others a status", () => {
    expect(renderToStaticMarkup(Notice({ tone: "red", children: "x" }))).toContain('role="alert"');
    expect(renderToStaticMarkup(Notice({ children: "x" }))).toContain('role="status"');
    expect(renderToStaticMarkup(Notice({ tone: "amber", children: "x" }))).toContain('role="status"');
  });
  it("Tabs are the .seg switcher, the chosen tab marked aria-current, no navy fill; more than three wrap on a phone", () => {
    const items = (n: number) => Array.from({ length: n }, (_, i) => ({ href: `/t${i}`, label: `T${i}`, active: i === 1 }));
    const five = renderToStaticMarkup(createElement(Tabs, { items: items(5) }));
    expect(five).toContain('class="seg mb-5 max-sm:grid max-sm:grid-cols-2');
    expect(five).toContain('aria-current="page"');
    expect(five).not.toContain("bg-navy");
    expect(renderToStaticMarkup(createElement(Tabs, { items: items(2) }))).not.toContain("max-sm:grid");
  });
});
