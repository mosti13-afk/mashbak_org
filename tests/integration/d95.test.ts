import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.hoisted(() => { process.env.AI_FAKE = "1"; process.env.AI_MONTHLY_CAP_USD = "50"; });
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

import { POST as chat } from "@/app/api/mashbakni/route";
import { ABOUT_LEAD, findDrafts } from "@/lib/drafts";
import { getViewer } from "@/lib/session";
import { saveAbout, saveProfile, undoPrefs } from "@/server/actions/profile";
import jobPage from "@/i18n/messages/job-page.json";
import guidance from "@/i18n/messages/guidance.json";
import { closePools } from "@/server/db";
import { as, makeMember, service } from "./helpers";

// PLAN D95 (Mostafa, 22 Nov 2026): Mashbakni saves the work preferences a member states in the chat ("save by itself"),
// the profile asks the same four questions, and an About me suggested in the chat is saved on the member's own tap.

const viewer = vi.mocked(getViewer);
const ORIGIN = "http://localhost:3000";
const row = async (id: string) => (await service<Record<string, unknown>>("select * from profiles where id = $1", [id])).rows[0] as unknown as Profile;
const ask = async (id: string, content: string, locale = "en", requestId = randomUUID(), extra: Record<string, unknown> = {}) => {
  viewer.mockResolvedValue(await row(id));
  const res = await chat(new Request(`${ORIGIN}/api/mashbakni`, {
    method: "POST", headers: { host: "localhost:3000", "content-type": "application/json", origin: ORIGIN },
    body: JSON.stringify({ requestId, locale, messages: [{ role: "user", content }], ...extra }),
  }));
  // the header holds what was saved and, after "|", what those kinds held before
  const header = res.headers.get("x-mashbakni-saved");
  return { saved: header?.split("|")[0] ?? null, before: header?.split("|")[1] ?? null, limit: res.headers.get("x-mashbakni-limit"), text: await res.text() };
};

beforeEach(() => {
  viewer.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterAll(closePools);

describe("Mashbakni saves the work preferences a member states (D95)", () => {
  it("his example is saved to the member's own profile, and the page is told what was saved", async () => {
    const id = await makeMember();
    const r = await ask(id, "oh no, I want something in the north, hybrid, full time");
    expect(r.saved).toBe("region=north;mode=hybrid;type=full_time");
    expect(r.before).toBe("region=;mode=;type=");
    expect(r.text.length).toBeGreaterThan(20);
    expect(await row(id)).toMatchObject({ job_regions: ["north"], job_modes: ["hybrid"], job_types: ["full_time"], job_manage: null });
  });

  it("saying the same again saves nothing new; a new kind is added and the others stay", async () => {
    const id = await makeMember();
    await ask(id, "I want something in the north, hybrid");
    expect((await ask(id, "I want something in the north, hybrid")).saved).toBeNull();
    expect((await ask(id, "أنا أفضّل العمل بدوام جزئي", "ar")).saved).toBe("type=part_time");
    expect((await ask(id, "I prefer an individual contributor role")).saved).toBe("manage=no");
    expect(await row(id)).toMatchObject({ job_regions: ["north"], job_modes: ["hybrid"], job_types: ["part_time"], job_manage: "no" });
    // a kind said again replaces that kind only
    const again = await ask(id, "I'm looking for remote work now");
    expect(again.saved).toBe("mode=remote");
    expect(again.before).toBe("mode=hybrid"); // the page says what was replaced
    expect(await row(id)).toMatchObject({ job_regions: ["north"], job_modes: ["remote"], job_types: ["part_time"] });
  });

  it("'Undo' puts back what the kinds held before, and only the four preference fields", async () => {
    const id = await makeMember();
    await service("update profiles set job_regions = '{north,centre}', job_manage = 'yes', headline = 'Keep me', bio = 'Keep too' where id = $1", [id]);
    const r = await ask(id, "I'm looking for jobs in Nazareth, I don't want to manage a team");
    expect(r.saved).toBe("region=north;manage=no");
    expect(r.before).toBe("region=north,centre;manage=yes");
    expect(await row(id)).toMatchObject({ job_regions: ["north"], job_manage: "no" });
    viewer.mockResolvedValue(await row(id));
    const code = `${r.saved}|${r.before}`;
    expect(await undoPrefs(code, "en")).toEqual({ ok: true });
    expect(await row(id)).toMatchObject({ job_regions: ["north", "centre"], job_manage: "yes", headline: "Keep me", bio: "Keep too" });
    // the same note again: the profile no longer holds what was saved, so nothing is overwritten
    viewer.mockResolvedValue(await row(id));
    await service("update profiles set job_regions = '{south}' where id = $1", [id]);
    viewer.mockResolvedValue(await row(id));
    expect(await undoPrefs(code, "en")).toEqual({ ok: false });
    expect((await row(id)).job_regions).toEqual(["south"]);
    // anything else in the code is ignored, and a code with nothing to put back is refused
    expect(await undoPrefs("bio=hacked;headline=x|bio=old", "en")).toEqual({ ok: false });
    expect(await undoPrefs("region=south|region=north;mode=remote;bio=hacked", "en")).toEqual({ ok: true });
    expect(await row(id)).toMatchObject({ job_regions: ["north"], job_modes: [], headline: "Keep me", bio: "Keep too" });
  });

  it("what a member turns down is never saved as wanted", async () => {
    const id = await makeMember();
    for (const m of ["I want to leave the north", "الشمال ما بناسبني", "הצפון לא מתאים לי", "I want anything but onsite", "ما عاد بدي دوام كامل", "I want to give up remote work",
      "بدي أطلع من الشمال", "I'm looking for a part time bookkeeper in Haifa", "My current role is not managerial. I want a step up"]) expect((await ask(id, m)).saved, m).toBeNull();
    expect(await row(id)).toMatchObject({ job_regions: [], job_modes: [], job_types: [], job_manage: null });
  });

  it("a question the app filled in (a job's title, a member's name) saves nothing, marked by the page or not", async () => {
    const id = await makeMember();
    const title = "Looking for a part time bookkeeper in Haifa, I want remote";
    for (const l of ["ar", "en", "he"] as const) {
      const job = jobPage[l].ask.replace("{title}", title).replace("{company}", "I prefer hybrid");
      const intro = guidance[l].next.introAsk.replace("{name}", "Sami I Want Remote");
      for (const m of [job, intro]) {
        expect((await ask(id, m, l)).saved, m).toBeNull();
        expect((await ask(id, m, l, randomUUID(), { prefilled: true })).saved, m).toBeNull();
      }
    }
    // the page's mark alone is enough, whatever the text says
    expect((await ask(id, "I want something in the north, hybrid, full time", "en", randomUUID(), { prefilled: true })).saved).toBeNull();
    expect(await row(id)).toMatchObject({ job_regions: [], job_modes: [], job_types: [], job_manage: null });
  });

  it("a question, or a message about people, saves nothing", async () => {
    const id = await makeMember();
    for (const q of ["Who works in the north?", "Are there hybrid jobs at Acme?", "I want to meet someone who works remote"]) expect((await ask(id, q)).saved, q).toBeNull();
    expect(await row(id)).toMatchObject({ job_regions: [], job_modes: [], job_types: [], job_manage: null });
  });

  it("a refused call (the same request twice) saves nothing", async () => {
    const id = await makeMember();
    const requestId = randomUUID();
    await ask(id, "Hello", "en", requestId);
    const again = await ask(id, "I want something in the south", "en", requestId);
    expect(again.limit).toBe("duplicate");
    expect(again.saved).toBeNull();
    expect((await row(id)).job_regions).toEqual([]);
  });

  it("the preferences are private: not in what members or Mashbakni see of others, and only known values are stored", async () => {
    const cols = (await service<{ table_name: string; column_name: string }>(
      "select table_name, column_name from information_schema.columns where table_schema = 'public' and column_name in ('job_regions', 'job_modes', 'job_types', 'job_manage')")).rows;
    expect([...new Set(cols.map((c) => c.table_name))]).toEqual(["profiles"]);
    const id = await makeMember();
    const other = await makeMember();
    await service("update profiles set job_regions = '{north}' where id = $1", [id]);
    expect((await as(other, "select job_regions from profiles where id = $1", [id])).rows).toEqual([]);
    await expect(service("update profiles set job_regions = '{mars}' where id = $1", [id])).rejects.toThrow(/profiles_job_regions_known/);
    await expect(service("update profiles set job_manage = 'maybe' where id = $1", [id])).rejects.toThrow(/profiles_job_manage_known/);
  });
});

describe("the same four questions on the profile (D95)", () => {
  async function looking(id: string, fields: Record<string, string | string[]>) {
    viewer.mockResolvedValue(await row(id));
    const f = new FormData();
    f.set("locale", "en");
    f.set("section", "looking");
    for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
    return ((await saveProfile(f).then(() => null, (x: unknown) => x)) as { url?: string } | null)?.url;
  }

  it("saves the ticked values, drops unknown ones, and 'either' clears managing people", async () => {
    const id = await makeMember();
    expect(await looking(id, { job_regions: ["north", "jerusalem", "mars"], job_modes: ["hybrid", "remote"], job_types: ["full_time"], job_manage: "no" })).toBe("/en/app/profile?saved=looking");
    expect(await row(id)).toMatchObject({ job_regions: ["north", "jerusalem"], job_modes: ["hybrid", "remote"], job_types: ["full_time"], job_manage: "no" });
    // nothing ticked: anything suits
    expect(await looking(id, { job_manage: "any" })).toBe("/en/app/profile?saved=looking");
    expect(await row(id)).toMatchObject({ job_regions: [], job_modes: [], job_types: [], job_manage: null });
  });
});

describe("an About me suggested in the chat (D95)", () => {
  it("the fake reply to a request for one carries the introducing line, and the page reads it as an About me", async () => {
    const id = await makeMember();
    const r = await ask(id, "اقتراح نبذة لملفي الشخصي", "ar");
    expect(r.text).toContain(`${ABOUT_LEAD.ar}:`);
    const d = findDrafts(r.text);
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ kind: "about" });
    expect(d[0].to).toBeUndefined();
  });

  it("is saved as the member's own bio on their tap, and nothing else changes", async () => {
    const id = await makeMember();
    await service("update profiles set headline = 'Keep me', expertise = '{Tax}', bio = 'Old' where id = $1", [id]);
    viewer.mockResolvedValue(await row(id));
    const text = "I work in data analysis and help teams make clearer decisions.\nHappy to talk with people starting out.";
    expect(await saveAbout(text, "en")).toEqual({ ok: true });
    expect(await row(id)).toMatchObject({ bio: "I work in data analysis and help teams make clearer decisions. Happy to talk with people starting out.", headline: "Keep me", expertise: ["Tax"] });
  });

  it("refuses a text that is not a suggestion's length, and keeps the bio", async () => {
    const id = await makeMember();
    await service("update profiles set bio = 'Old bio' where id = $1", [id]);
    viewer.mockResolvedValue(await row(id));
    expect(await saveAbout("short", "en")).toEqual({ ok: false });
    expect(await saveAbout("x".repeat(700), "en")).toEqual({ ok: false });
    expect(await saveAbout(undefined as unknown as string, "en")).toEqual({ ok: false });
    expect((await row(id)).bio).toBe("Old bio");
  });
});
