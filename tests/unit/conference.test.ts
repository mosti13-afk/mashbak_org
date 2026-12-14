import { describe, expect, it } from "vitest";
import { ApplicationSchema, toApplicationInput } from "@/lib/schemas/application";
import { CONFERENCE_CARD_DAYS, conferenceCta, showConferenceCard } from "@/lib/conference";

// «قدّم طلبًا وسجّل للمؤتمر» (PLAN D122): the application remembers the conference card, and Home shows one card that
// leads to the events page for 30 days after the approval, until the member registers for an upcoming event.

const base = {
  full_name: "Lina Haddad", email: "lina@example.test", phone: "050-441-1004", city: "حيفا", date_of_birth: "1995-04-02",
  academic_title: "bachelor", gender: "female", headline: "Data Analyst", company: "Intel", years: "3-5", sector: "technology",
  is_manager: "false", linkedin_url: "linkedin.com/in/lina-haddad", motivation: "", referral_source: "", privacy: "on",
} as Record<string, string | undefined>;

describe("came_for on the application", () => {
  it("keeps only «conference»; anything else, or nothing, is null", () => {
    const of = (v: string | undefined) => {
      const r = ApplicationSchema.safeParse({ ...base, came_for: v });
      expect(r.success).toBe(true);
      return r.success ? toApplicationInput(r.data, "ar").came_for : "parse failed";
    };
    expect(of("conference")).toBe("conference");
    expect(of(undefined)).toBeNull();
    expect(of("")).toBeNull();
    expect(of("CONFERENCE")).toBeNull();
    expect(of("event'; drop table applications;--")).toBeNull();
  });
});

describe("showConferenceCard", () => {
  const now = new Date("2027-01-05T10:00:00Z");
  const approved = (daysAgo: number) => ({ came_for: "conference", approved_at: new Date(now.getTime() - daysAgo * 86_400_000).toISOString() });
  const on = { comingOn: true, upcoming: [] };

  it("shows to a member approved from the card while the «قريبًا» card is on or an event is upcoming", () => {
    expect(showConferenceCard(approved(0), on, now)).toBe(true);
    expect(showConferenceCard(approved(CONFERENCE_CARD_DAYS), on, now)).toBe(true);
    expect(showConferenceCard(approved(3), { comingOn: false, upcoming: [{ my_registration: null }] }, now)).toBe(true);
  });

  it("not for other applications, without an approval time, after 30 days, or with nothing to book", () => {
    expect(showConferenceCard(null, on, now)).toBe(false);
    expect(showConferenceCard({ came_for: null, approved_at: now.toISOString() }, on, now)).toBe(false);
    expect(showConferenceCard({ came_for: "conference", approved_at: null }, on, now)).toBe(false);
    expect(showConferenceCard(approved(CONFERENCE_CARD_DAYS + 1), on, now)).toBe(false);
    expect(showConferenceCard(approved(2), { comingOn: false, upcoming: [] }, now)).toBe(false);
  });

  it("goes away once the member registered (or is on the waitlist) for an upcoming event; a cancelled one does not count", () => {
    expect(showConferenceCard(approved(2), { comingOn: true, upcoming: [{ my_registration: { status: "registered" } }] }, now)).toBe(false);
    expect(showConferenceCard(approved(2), { comingOn: true, upcoming: [{ my_registration: { status: "waitlist" } }] }, now)).toBe(false);
    expect(showConferenceCard(approved(2), { comingOn: true, upcoming: [{ my_registration: { status: "cancelled" } }] }, now)).toBe(true);
  });
});

describe("conferenceCta", () => {
  it("«حجز مقعد» only when the «قريبًا» card is off and an event is upcoming; otherwise the events page", () => {
    expect(conferenceCta(false, 2)).toBe("book");
    expect(conferenceCta(true, 2)).toBe("events");
    expect(conferenceCta(true, 0)).toBe("events");
    expect(conferenceCta(false, 0)).toBe("events");
  });
});
