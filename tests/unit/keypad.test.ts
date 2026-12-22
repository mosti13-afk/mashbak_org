import { describe, expect, it } from "vitest";
import { count } from "@/i18n/count";
import { CYCLE_MS, EMPTY, KEYMAP, MAX_NAME, cleanName, deleteLast, keyOf, press, pressPlan, pressesFor, touchesFor, storyBeats, typed } from "@/lib/keypad";

// /how-many-clicks («كم كبسة لتكتب اسمك؟», Mustafa 21 Dec 2026): the multi-tap keypad the page counts with.

describe("the old Arabic keypad", () => {
  it("counts the presses of a name the multi-tap way", () => {
    expect(pressesFor("مشبكني")).toBe(16);
    expect(pressesFor("مصطفى")).toBe(15); // ى is the 5th letter on 3 (no long press on this phone)
    expect(pressesFor("محمد")).toBe(5 + 2 + 5 + 1);
  });

  it("puts every Arabic letter on exactly one key, the hamzas and alif maqsura on 3", () => {
    const all = Object.values(KEYMAP).join("");
    expect(new Set(all).size).toBe(all.length);
    for (const ch of "ابتثجحخدذرزسشصضطظعغفقكلمنهوي") expect(keyOf(ch), ch).not.toBeNull();
    for (const ch of "أإآىؤئء") expect(keyOf(ch)?.key, ch).toBe("3");
  });

  it("walks a key's letters on quick repeats and starts a new letter after a pause or on another key", () => {
    let s = press(EMPTY, "8", 0);
    s = press(s, "8", 200);
    expect(s).toMatchObject({ text: "ق", count: 2, cycle: 1 });
    s = press(s, "8", 200 + CYCLE_MS); // paused: a new letter on the same key
    expect(s).toMatchObject({ text: "قف", count: 3 });
    s = press(s, "2", 200 + CYCLE_MS + 100);
    expect(s).toMatchObject({ text: "قفب", count: 4, lastKey: "2" });
    for (let i = 0; i < 4; i++) s = press(s, "2", 200 + CYCLE_MS + 150 + i * 10); // four more on 2 wrap around to ب
    expect(s.text).toBe("قفب");
    expect(s.count).toBe(8);
  });

  it("keys without letters change nothing, and 0 is a space", () => {
    for (const k of ["1", "*", "#"]) expect(press(EMPTY, k, 0)).toBe(EMPTY);
    expect(press(press(EMPTY, "7", 0), "0", 10).text).toBe("ن ");
  });

  it("plans the example key by key, with a pause between two letters on 7", () => {
    expect(pressPlan("مشبكني")).toEqual([["8", 5], ["4", 2], ["2", 1], ["8", 3], ["7", 1], ["7", 4]]);
  });

  it("says the number of presses with the right noun form", () => {
    expect(count("ar", "press", 1)).toBe("كبسة واحدة");
    expect(count("ar", "press", 2)).toBe("كبستان");
    expect(count("ar", "press", 5)).toBe("5 كبسات");
    expect(count("ar", "press", 16)).toBe("16 كبسة");
    expect(count("en", "press", 1)).toBe("1 press");
    expect(count("he", "press", 15)).toBe("15 לחיצות");
  });

  it("deleting a letter takes its presses off the count, so the count is always the cost of the screen", () => {
    const start = typed("مشبكني");
    expect(start.count).toBe(16);
    expect(deleteLast(start)).toMatchObject({ text: "مشبكن", count: 12, lastKey: null });
    let s = press(EMPTY, "8", 0);
    for (let i = 1; i < 5; i++) s = press(s, "8", i * 100); // م
    s = deleteLast(s);
    s = press(s, "2", 2000); // ب
    expect(s).toMatchObject({ text: "ب", count: 1 });
    expect(deleteLast(EMPTY)).toMatchObject({ text: "", count: 0 });
  });

  it("keeps only what the keypad can type from a shared name, and counts today's touches", () => {
    expect(cleanName("مصطفى")).toBe("مصطفى");
    expect(cleanName("  علي   حسن ")).toBe("علي حسن");
    expect(cleanName("<script>alert(1)</script>")).toBe("");
    expect(cleanName("Mustafa مصطفى 123")).toBe("مصطفى");
    expect(cleanName(null)).toBe("");
    expect([...cleanName("م".repeat(60))].length).toBe(MAX_NAME);
    expect(touchesFor("مشبكني")).toBe(6);
    expect(touchesFor("علي حسن")).toBe(7);
    expect(count("ar", "touch", 6)).toBe("6 لمسات");
    expect(count("ar", "touch", 2)).toBe("لمستان");
    expect(count("en", "touch", 1)).toBe("1 touch");
    expect(count("he", "touch", 5)).toBe("5 נגיעות");
  });
});

describe("share video timeline", () => {
  it("presses one per beat after four beats, rests a beat on the same key, and ends 17.5 beats after the last press", () => {
    const m = storyBeats("مصطفى");
    expect(m.presses.length).toBe(15);
    expect(m.presses[0].beat).toBe(4);
    expect(m.last).toBe(18);
    expect(m.result).toBe(19.5);
    expect(m.cta).toBe(24.5);
    expect(m.end).toBe(35.5);
    expect(m.letters).toEqual([8, 11, 12, 13, 18]);
    // مشبكني: ن and ي are both on 7, so one beat of rest between them (as in the story: 16 presses, last on beat 20)
    const s = storyBeats("مشبكني");
    expect(s.presses.length).toBe(16);
    expect(s.last).toBe(20);
  });
  it("goes twice as fast for long names", () => {
    const m = storyBeats("مصطفى مصطفى");
    expect(m.presses[1].beat - m.presses[0].beat).toBe(0.5);
  });
});
