import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import onboarding from "@/i18n/messages/onboarding.json";
import { repo } from "@/lib/data";
import { jobFieldTerms } from "@/lib/job-fields";
import { helpOptionTexts } from "@/lib/onboarding-answers";
import { regionPlaces } from "@/lib/regions";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// PLAN D67: the filters of the members and jobs pages, in the database (field, region, kind of help, partner companies).
const viewer = vi.mocked(getViewer);
const tag = `ff${randomUUID().slice(0, 6)}`;
const made: string[] = [];
const member = async (set: string, vals: unknown[]) => {
  const id = await makeMember({ name: `${tag} ${made.length}` });
  await service(`update profiles set ${set} where id = $1`, [id, ...vals]);
  made.push(id);
  return id;
};

beforeEach(() => viewer.mockReset());
afterAll(async () => {
  await service("delete from jobs where title like $1", [`%${tag}%`]);
  await service("delete from companies where slug like $1", [`${tag}-%`]);
  await closePools();
});

describe("members", () => {
  it("kind of help finds the option in whatever language it was saved, and nobody else", async () => {
    const me = await makeMember();
    viewer.mockResolvedValue({ id: me } as Profile);
    const ar = await member("help_offers = $2::text[]", [[onboarding.ar.help.options[2]]]);
    const en = await member("help_offers = $2::text[]", [[onboarding.en.help.options[2], "FP&A"]]);
    const other = await member("help_offers = $2::text[]", [[onboarding.ar.help.options[0]]]);
    const got = (await repo.listMembers({ viewerId: me, q: tag, helps: helpOptionTexts(2) })).map((m) => m.id);
    expect(got).toEqual(expect.arrayContaining([ar, en]));
    expect(got).not.toContain(other);
    expect((await repo.listMembers({ viewerId: me, q: tag, helps: helpOptionTexts(0) })).map((m) => m.id)).toEqual([other]);
  });

  it("region narrows by the member's city, together with the search", async () => {
    const me = await makeMember();
    viewer.mockResolvedValue({ id: me } as Profile);
    const haifa = await member("city = $2", ["حيفا"]);
    const rahat = await member("city = $2", ["رهط"]);
    const none = await member("city = null", []);
    const north = (await repo.listMembers({ viewerId: me, q: tag, places: regionPlaces("north") })).map((m) => m.id);
    expect(north).toContain(haifa);
    expect(north).not.toContain(rahat);
    expect(north).not.toContain(none);
    expect((await repo.listMembers({ viewerId: me, q: tag, places: regionPlaces("south") })).map((m) => m.id)).toContain(rahat);
  });
});

describe("jobs", () => {
  it("field looks for whole words in the title; region looks in the city and the place; partners only keeps partner companies", async () => {
    const me = await makeMember();
    viewer.mockResolvedValue({ id: me } as Profile);
    const [{ id: partner }] = (await service<{ id: string }>("insert into companies (slug, name, is_partner) values ($1, $2, true) returning id", [`${tag}-p`, `${tag} Partner`])).rows;
    const [{ id: plain }] = (await service<{ id: string }>("insert into companies (slug, name) values ($1, $2) returning id", [`${tag}-n`, `${tag} Plain`])).rows;
    const job = async (title: string, city: string | null, location: string | null, company: string) =>
      (await service<{ id: string }>(
        "insert into jobs (title, company, company_id, city, location, posted_by) values ($1, $2, $3, $4, $5, $6) returning id",
        [`${title} ${tag}`, `${tag} Co`, company, city, location, me])).rows[0].id;
    const accountant = await job("Senior Accountant", "حيفا", null, partner);
    const developer = await job("Backend Developer", null, "Tel Aviv, Israel", plain);
    const designer = await job("ASIC Design Engineer", null, "Haifa", plain); // "design" alone is not the design field
    const ids = async (o: Partial<Parameters<typeof repo.listJobs>[0]>) => (await repo.listJobs({ viewerId: me, q: tag, ...o })).map((j) => j.id);

    expect(await ids({ titleTerms: jobFieldTerms("finance") })).toEqual([accountant]);
    expect(await ids({ titleTerms: jobFieldTerms("software") })).toEqual([developer]);
    expect(await ids({ titleTerms: jobFieldTerms("design") })).toEqual([]);
    expect((await ids({ places: regionPlaces("north") })).sort()).toEqual([accountant, designer].sort());
    expect(await ids({ places: regionPlaces("centre") })).toEqual([developer]);
    expect(await ids({ partnersOnly: true })).toEqual([accountant]);
    expect(await ids({ titleTerms: jobFieldTerms("finance"), places: regionPlaces("centre") })).toEqual([]);
    // Words with characters that mean something in a pattern are searched as plain text
    expect(await ids({ titleTerms: ["fp&a", "c++", "(x"] })).toEqual([]);
  });
});
