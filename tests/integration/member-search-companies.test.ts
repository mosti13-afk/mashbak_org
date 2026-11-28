import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Review 16 Nov 2026, UX-02: the members search (and the Home field that opens it) finds a member by their company's
// Arabic and Hebrew names, aliases and sector, as the Companies page does. Before, «تيفع» and «pharma» found nobody.
const viewer = vi.mocked(getViewer);
const tag = `ms${randomUUID().slice(0, 6)}`;
const slug = `${tag}-co`;
// Words no other company in the database carries, so the search finds only this test's members
const nameAr = `شركة${tag}`;
const nameHe = `חברה${tag}`;
const alias = `alias${tag}`;
const sector = `Sector${tag}`;

beforeEach(() => viewer.mockReset());
afterAll(async () => {
  await service("update profiles set company_id = null where company_id in (select id from companies where slug = $1)", [slug]);
  await service("delete from companies where slug = $1", [slug]);
  await closePools();
});

describe("members search by company", () => {
  it("finds a member through the company's Arabic and Hebrew names, an alias and the sector", async () => {
    const me = await makeMember();
    viewer.mockResolvedValue({ id: me } as Profile);
    const [{ id: company }] = (await service<{ id: string }>(
      "insert into companies (slug, name, name_ar, name_he, aliases, sector) values ($1, $2, $3, $4, $5, $6) returning id",
      [slug, `Co ${tag}`, nameAr, nameHe, [alias.toLowerCase()], sector],
    )).rows;
    const inside = await makeMember({ name: `${tag} inside` });
    await service("update profiles set company_id = $2, company = $3 where id = $1", [inside, company, `Co ${tag}`]);
    const outside = await makeMember({ name: `${tag} outside` });

    for (const q of [nameAr, nameHe, alias, sector, sector.toLowerCase()]) {
      const got = (await repo.listMembers({ viewerId: me, q })).map((m) => m.id);
      expect(got, q).toContain(inside);
      expect(got, q).not.toContain(outside);
    }
  });

  it("finds Teva's members by «تيفع» and «pharma» when the seed company is there", async () => {
    const [teva] = (await service<{ id: string; sector: string | null; name_ar: string | null }>("select id, sector, name_ar from companies where slug = 'teva'")).rows;
    if (!teva?.name_ar) return; // the content seed is not loaded in this database
    const me = await makeMember();
    viewer.mockResolvedValue({ id: me } as Profile);
    const m = await makeMember({ name: `${tag} teva` });
    await service("update profiles set company_id = $2, company = 'Teva' where id = $1", [m, teva.id]);
    expect((await repo.listMembers({ viewerId: me, q: teva.name_ar })).map((x) => x.id)).toContain(m);
    if (teva.sector) expect((await repo.listMembers({ viewerId: me, q: teva.sector })).map((x) => x.id)).toContain(m);
  });
});
