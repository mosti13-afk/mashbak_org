import { readFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// PLAN D73 (Mostafa, 15 Nov 2026): companies nobody could place leave the directory, "and if a member is working
// currently in that company, keep it". Migration 0025 against rows shaped like the ones production holds.
const SQL = readFileSync("db/migrations/0025_remove_unplaced_companies.sql", "utf8");
const company = async (slug: string, name: string, o: { website?: string; partner?: boolean; aliases?: string[] } = {}) =>
  (await service<{ id: string }>(
    `insert into companies (slug, name, aliases, website, is_partner) values ($1, $2, $3, $4, $5)
     on conflict (slug) do update set name = excluded.name, aliases = excluded.aliases, website = excluded.website, is_partner = excluded.is_partner returning id`,
    [slug, name, o.aliases ?? [name.toLowerCase()], o.website ?? null, o.partner ?? false],
  )).rows[0].id;
const there = async (slug: string) => (await service("select 1 from companies where slug = $1", [slug])).rowCount === 1;

afterAll(async () => {
  await service("delete from companies where slug = any($1)", [["loop", "switch", "fever", "lighthouse", "maximize", "kan-erev"]]);
  await closePools();
});

describe("migration 0025", () => {
  it("removes a listed company nobody is tied to, and keeps one with a member, a job, a website or the partner mark", async () => {
    const loop = await company("loop", "Loop");
    await company("switch", "switch");
    await company("fever", "Fever");
    await company("lighthouse", "lighthouse", { website: "https://lighthouse.example" });
    await company("maximize", "Maximize", { partner: true });
    const [linked, typed] = [await makeMember(), await makeMember()];
    await service("update profiles set company_id = $2 where id = $1", [linked, loop]);
    await service("update profiles set company = '  SWITCH ', company_id = null where id = $1", [typed]); // typed by hand, not linked
    const [{ id: job }] = (await service<{ id: string }>(
      "insert into jobs (title, company, company_id, description) values ('Planner', 'Fever', (select id from companies where slug = 'fever'), 'x') returning id")).rows;
    try {
      await service(SQL);
      expect([await there("loop"), await there("switch"), await there("fever"), await there("lighthouse"), await there("maximize")]).toEqual([true, true, true, true, true]);
      // The member leaves, the job closes and is deleted: the next run removes them
      await service("update profiles set company_id = null, company = null where id = any($1)", [[linked, typed]]);
      await service("delete from jobs where id = $1", [job]);
      await service(SQL);
      expect([await there("loop"), await there("switch"), await there("fever"), await there("lighthouse"), await there("maximize")]).toEqual([false, false, false, true, true]);
    } finally {
      await service("delete from jobs where id = $1", [job]);
    }
  });

  it("\"כאן ערב\" joins KAN: its member moves to KAN and the row goes", async () => {
    const old = await company("kan-erev", "כאן ערב", { aliases: ["כאן ערב"] });
    const m = await makeMember();
    await service("update profiles set company_id = $2 where id = $1", [m, old]);
    await service(SQL);
    expect(await there("kan-erev")).toBe(false);
    const [kan] = (await service<{ id: string; aliases: string[] }>("select id, aliases from companies where slug = 'kan'")).rows;
    expect(kan.aliases).toContain("כאן ערב");
    expect((await service<{ company_id: string }>("select company_id from profiles where id = $1", [m])).rows[0].company_id).toBe(kan.id);
  });
});
