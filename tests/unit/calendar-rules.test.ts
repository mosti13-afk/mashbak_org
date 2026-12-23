import { describe, expect, it } from "vitest";
import { calendarAction, calendarDetails, detailsHash, guestList, mergeAttendees } from "@/server/calendar/rules";

// PLAN D85: the shared Google Calendar event of a Mashbak event. Details, the hidden guest list, the guests and what
// each sync does.
const E = {
  id: "3f2b1c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d",
  title: { ar: "عشاء القادة", en: "Leaders dinner" },
  description: { ar: "لقاء عن أول دور إداري" },
  location: { ar: "حيفا" },
  is_online: false,
  online_url: null,
  starts_at: "2026-12-01T17:00:00Z",
  ends_at: "2026-12-01T19:00:00Z",
};

describe("calendarDetails", () => {
  it("builds an Arabic invite with the event page link, Jerusalem time and the guest list hidden", () => {
    const d = calendarDetails(E, "https://mashbak.org/");
    expect(d.summary).toBe("عشاء القادة");
    expect(d.location).toBe("حيفا");
    expect(d.start).toEqual({ dateTime: "2026-12-01T17:00:00.000Z", timeZone: "Asia/Jerusalem" });
    expect(d.description).toContain(`https://mashbak.org/ar/app/events/${E.id}`);
    expect(d.description).toContain("لقاء عن أول دور إداري");
    expect(d).toMatchObject({ guestsCanSeeOtherGuests: false, guestsCanInviteOthers: false, guestsCanModify: false });
    expect(d.description).not.toMatch(/[—–]/);
  });

  it("uses the online link as the place of an online event", () => {
    expect(calendarDetails({ ...E, is_online: true, online_url: "https://meet.example/x" }, "https://mashbak.org").location).toBe("https://meet.example/x");
  });

  it("changes the hash only when the details change", () => {
    const a = detailsHash(calendarDetails(E, "https://mashbak.org"));
    expect(detailsHash(calendarDetails(E, "https://mashbak.org"))).toBe(a);
    expect(detailsHash(calendarDetails({ ...E, starts_at: "2026-12-01T18:00:00Z" }, "https://mashbak.org"))).not.toBe(a);
  });
});

describe("guestList", () => {
  it("lower-cases, removes duplicates and odd values, and sorts", () => {
    expect(guestList(["Rana@Example.com", "rana@example.com", null, "not-an-email", " omar@x.org "])).toEqual([{ email: "omar@x.org" }, { email: "rana@example.com" }]);
  });
});

describe("mergeAttendees", () => {
  const rana = { email: "rana@example.com", responseStatus: "accepted", comment: "see you" };
  const omar = { email: "omar@x.org", responseStatus: "declined" };

  it("keeps every answer when a guest joins, and the new guest has none yet", () => {
    expect(mergeAttendees([{ email: "omar@x.org" }, { email: "new@x.org" }, { email: "rana@example.com" }], [rana, omar]))
      .toEqual({ attendees: [omar, { email: "new@x.org" }, rana], changed: true });
  });

  it("removes only the guest who left", () => {
    expect(mergeAttendees([{ email: "rana@example.com" }], [rana, omar])).toEqual({ attendees: [rana], changed: true });
  });

  it("sees no change in the same guests, also when Google writes the address its own way", () => {
    const google = { email: "RanaK@gmail.com", responseStatus: "accepted" };
    expect(mergeAttendees([{ email: "rana.k@googlemail.com" }], [google])).toEqual({ attendees: [google], changed: false });
    expect(mergeAttendees([{ email: "a.b@x.org" }], [{ email: "ab@x.org" }]).changed).toBe(true); // dots count elsewhere
  });
});

describe("calendarAction", () => {
  const base = { published: true, ended: false, guests: 3, hasCalendarEvent: true, detailsChanged: false };
  it("creates, updates, changes guests only, deletes or leaves alone", () => {
    expect(calendarAction({ ...base, hasCalendarEvent: false })).toBe("create");
    expect(calendarAction({ ...base, detailsChanged: true })).toBe("update");
    expect(calendarAction(base)).toBe("guests");
    expect(calendarAction({ ...base, published: false })).toBe("delete");
    expect(calendarAction({ ...base, guests: 0 })).toBe("delete");
    expect(calendarAction({ ...base, guests: 0, hasCalendarEvent: false })).toBe("none");
    expect(calendarAction({ ...base, ended: true, detailsChanged: true })).toBe("none");
  });
});
