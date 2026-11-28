import { describe, expect, it } from "vitest";
import { placeCard, TOUR_PLACES, TOUR_STEPS } from "@/lib/tour";
import tour from "@/i18n/messages/tour.json";

// PLAN D91: where the tour card sits next to the place it points at, and copy for every step in every language.
describe("placeCard", () => {
  it("centres the card when there is no place", () => {
    expect(placeCard(null, 390, 844, 358, 240)).toEqual({ left: 16, top: 302 });
  });
  it("puts the card above a tab of the phone's bottom bar, inside the screen", () => {
    const p = placeCard({ left: 10, top: 780, width: 70, height: 60 }, 390, 844, 358, 240);
    expect(p.top).toBe(780 - 14 - 240);
    expect(p.left).toBe(16);
  });
  it("puts the card below an icon of the phone's top bar", () => {
    expect(placeCard({ left: 300, top: 6, width: 44, height: 44 }, 390, 844, 358, 240)).toEqual({ left: 16, top: 64 });
  });
  it("puts the card beside the desktop sidebar, on the side with room (right-to-left: the sidebar is on the right)", () => {
    const p = placeCard({ left: 1190, top: 200, width: 230, height: 48 }, 1440, 900, 360, 240);
    expect(p.left).toBe(1190 - 14 - 360);
    expect(p.top).toBe(224 - 120);
    const ltr = placeCard({ left: 20, top: 200, width: 230, height: 48 }, 1440, 900, 360, 240);
    expect(ltr.left).toBe(250 + 14);
  });
});

describe("tour copy", () => {
  it("has a text for every step in ar, en and he, and titles for the steps without a navigation label", () => {
    for (const l of ["ar", "en", "he"] as const) {
      for (const s of TOUR_STEPS) expect(tour[l].steps[s].b.length).toBeGreaterThan(10);
      expect(tour[l].steps.welcome.t && tour[l].steps.done.t).toBeTruthy();
    }
    expect(TOUR_PLACES).toEqual(["home", "members", "mashbakni", "events", "jobs", "activity", "account"]);
  });
});
