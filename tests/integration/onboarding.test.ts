import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => {
  const getViewer = vi.fn();
  return { getViewer, requireMember: vi.fn(() => getViewer()) };
});

import { getViewer } from "@/lib/session";
import copy from "@/i18n/messages/onboarding.json";
import { saveOnboarding } from "@/server/actions/onboarding";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// The welcome page shows the saved answers as ticked chips, so saving it replaces them: an unticked answer goes, and an
// answer saved in another language is the same chip. The member's own words stay (staging test 11 Nov 2026: an
// unticked goal stayed on the profile, because the save merged the old answers back in).

type Answers = { career_goals: string[]; help_offers: string[]; current_interests: string[]; bio: string | null };
type Locale = "ar" | "en" | "he";
const viewer = vi.mocked(getViewer);
const answers = async (id: string) =>
  (await service<Answers>("select career_goals, help_offers, current_interests, bio from profiles where id = $1", [id])).rows[0];

/** Submits the welcome page as the member, who is read from the database each time, as the real session does. */
async function save(id: string, locale: Locale, o: { goals?: number[]; help?: number[]; challenges?: number[]; goal?: string; other?: string; bio?: string }) {
  viewer.mockResolvedValue({ id, role: "member", status: "active", ...(await answers(id)) } as unknown as Profile);
  const f = new FormData();
  f.set("locale", locale);
  for (const i of o.goals ?? []) f.append("goals", String(i));
  for (const i of o.help ?? []) f.append("help", String(i));
  for (const i of o.challenges ?? []) f.append("challenges", String(i));
  if (o.goal) f.set("goal", o.goal);
  if (o.other) f.set("challenge_other", o.other);
  if (o.bio !== undefined) f.set("bio", o.bio);
  const e = (await saveOnboarding(f).then(() => null, (x: unknown) => x)) as { url?: string } | null;
  expect(e?.url).toBe(`/${locale}/app?welcome=1`);
  return answers(id);
}

const G = (l: Locale, i: number) => copy[l].goals.options[i];
const H = (l: Locale, i: number) => copy[l].help.options[i];

beforeEach(() => viewer.mockReset());
afterAll(closePools);

describe("saveOnboarding: the ticked chips replace the saved answers", () => {
  it("unticking a saved goal or help offer removes it; the member's own words stay", async () => {
    const id = await makeMember();
    await service("update profiles set career_goals = $2, help_offers = $3 where id = $1", [id, ["My own goal"], ["Free help text"]]);

    const first = await save(id, "en", { goals: [0, 3], help: [1, 2] });
    expect(first.career_goals).toEqual(["My own goal", G("en", 0), G("en", 3)]);
    expect(first.help_offers).toEqual(["Free help text", H("en", 1), H("en", 2)]);

    const second = await save(id, "en", { goals: [3], help: [] });
    expect(second.career_goals).toEqual(["My own goal", G("en", 3)]);
    expect(second.help_offers).toEqual(["Free help text"]);
  });

  it("an answer saved in another language is the same chip: kept once in the new language, and removed when unticked", async () => {
    const id = await makeMember();
    await save(id, "he", { goals: [0], help: [3] });

    const ar = await save(id, "ar", { goals: [0, 1], help: [3] });
    expect(ar.career_goals).toEqual([G("ar", 0), G("ar", 1)]);
    expect(ar.help_offers).toEqual([H("ar", 3)]);

    const unticked = await save(id, "ar", { goals: [1], help: [] });
    expect(unticked.career_goals).toEqual([G("ar", 1)]);
    expect(unticked.help_offers).toEqual([]);
  });

  it("mentoring (13 Nov 2026) is a request for the admins, never a saved offer or a label", async () => {
    const id = await makeMember();
    const a = await save(id, "en", { goals: [0], help: [1, 4] });
    expect(a.help_offers).toEqual([H("en", 1)]);
    const p = (await service<{ m: boolean; r: Date | null }>("select open_to_mentoring as m, mentor_requested_at as r from profiles where id = $1", [id])).rows[0];
    expect(p.m).toBe(false);
    expect(p.r).not.toBeNull();
  });

  it("the goal in the member's own words goes first; challenges are replaced, with the member's own words last", async () => {
    const id = await makeMember();
    const a = await save(id, "en", { goals: [2], goal: "Lead a data team", challenges: [0, 5], other: "Commute" });
    expect(a.career_goals).toEqual(["Lead a data team", G("en", 2)]);
    expect(a.current_interests).toEqual([copy.en.challenges.options[0], copy.en.challenges.options[5], "Commute"]);

    const b = await save(id, "en", { goals: [2], challenges: [5], other: "Commute" });
    expect(b.career_goals).toEqual(["Lead a data team", G("en", 2)]);
    expect(b.current_interests).toEqual([copy.en.challenges.options[5], "Commute"]);
  });

  it("saving the page with the current bio in its field keeps a long bio whole (the field shows the profile's bio)", async () => {
    const id = await makeMember();
    const long = `${"A long introduction. ".repeat(30).trim()}`; // 629 characters, within the profile editor's 1500
    await service("update profiles set bio = $2 where id = $1", [id, long]);
    const a = await save(id, "en", { goals: [0], bio: long });
    expect(a.bio).toBe(long);
  });

  it("line breaks the browser sends as CRLF do not count twice against the bio limit", async () => {
    const id = await makeMember();
    const bio = `${"x".repeat(69)}\n`.repeat(20).trim(); // 1399 characters with 19 line breaks
    const long = `${bio}\n${"y".repeat(100)}`; // 1500, at the limit
    await service("update profiles set bio = $2 where id = $1", [id, long]);
    const a = await save(id, "en", { goals: [0], bio: long.replace(/\n/g, "\r\n") });
    expect(a.bio).toBe(long);
  });
});
