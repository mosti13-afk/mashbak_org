import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { audienceFilter } from "@/lib/data/pg/map";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// PLAN D107: a second field of work (profiles.sector_2), in the database.
const viewer = vi.mocked(getViewer);
const tag = `d107${randomUUID().slice(0, 6)}`;
const f1 = `${tag}-tech`, f2 = `${tag}-finance`;

beforeEach(() => viewer.mockReset());
afterAll(closePools);

describe("a second field of work", () => {
  it("is saved by the member, shown to other members, and found by the field filter and the search", async () => {
    const me = await makeMember();
    const two = await makeMember({ name: `${tag} two` });
    const one = await makeMember({ name: `${tag} one` });
    await service("update profiles set sector = $2 where id = $1", [one, f1]);
    viewer.mockResolvedValue({ id: two } as Profile);
    await repo.updateProfile(two, { sector: f1, sector_2: f2 });

    viewer.mockResolvedValue({ id: me } as Profile);
    const seen = await repo.getMember(two, me);
    expect(seen?.sector).toBe(f1);
    expect(seen?.sector_2).toBe(f2);
    const inSecond = (await repo.listMembers({ viewerId: me, sector: f2 })).map((m) => m.id);
    expect(inSecond).toEqual([two]);
    const inFirst = (await repo.listMembers({ viewerId: me, sector: f1 })).map((m) => m.id);
    expect(inFirst).toEqual(expect.arrayContaining([one, two]));
    expect((await repo.listMembers({ viewerId: me, q: f2 })).map((m) => m.id)).toEqual([two]);
  });

  it("can never repeat the first field", async () => {
    const id = await makeMember();
    await service("update profiles set sector = $2 where id = $1", [id, f1]);
    await expect(service("update profiles set sector_2 = $2 where id = $1", [id, f1])).rejects.toThrow(/profiles_sector_2_check/);
  });

  it("a message to one field reaches members who named it as their second", async () => {
    const id = await makeMember({ name: `${tag} audience` });
    await service("update profiles set sector = $2, sector_2 = $3 where id = $1", [id, f1, `${tag}-law`]);
    const a = audienceFilter(`sector:${tag}-law`, 1);
    const { rows } = await service<{ id: string }>(`select p.id from profiles p where ${a.sql}`, [a.val]);
    expect(rows.map((r) => r.id)).toEqual([id]);
  });
});
