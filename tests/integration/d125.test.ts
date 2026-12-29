import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { audienceFilter } from "@/lib/data/pg/map";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { DEMO_ADMIN_ID } from "@/server/seed/demo";
import { cleanupSince, dbNow, makeMember, service, newPhone } from "./helpers";

// PLAN D125 (21 Dec 2026): up to three fields of work, in the application and in the profile.
const viewer = vi.mocked(getViewer);
const tag = `d125${randomUUID().slice(0, 6)}`;
const f1 = `${tag}-tech`, f2 = `${tag}-finance`, f3 = `${tag}-law`;
let t0: Date;
beforeAll(async () => { t0 = await dbNow(); });
beforeEach(() => viewer.mockReset());
afterAll(async () => { await cleanupSince(t0); await service("delete from applications where email like 'd125-%'"); await closePools(); });

describe("a third field of work", () => {
  it("is saved by the member, shown to other members, and found by the field filter, the search and a message to one field", async () => {
    const me = await makeMember();
    const three = await makeMember({ name: `${tag} three` });
    viewer.mockResolvedValue({ id: three } as Profile);
    await repo.updateProfile(three, { sector: f1, sector_2: f2, sector_3: f3 });

    viewer.mockResolvedValue({ id: me } as Profile);
    expect((await repo.getMember(three, me))?.sector_3).toBe(f3);
    expect((await repo.listMembers({ viewerId: me, sector: f3 })).map((m) => m.id)).toEqual([three]);
    expect((await repo.listMembers({ viewerId: me, q: f3 })).map((m) => m.id)).toEqual([three]);
    const a = audienceFilter(`sector:${f3}`, 1);
    expect((await service<{ id: string }>(`select p.id from profiles p where ${a.sql}`, [a.val])).rows.map((r) => r.id)).toEqual([three]);
  });

  it("can never repeat the first or the second field", async () => {
    const id = await makeMember();
    await service("update profiles set sector = $2, sector_2 = $3 where id = $1", [id, f1, f2]);
    await expect(service("update profiles set sector_3 = $2 where id = $1", [id, f1])).rejects.toThrow(/profiles_sector_3_check/);
    await expect(service("update profiles set sector_3 = $2 where id = $1", [id, f2])).rejects.toThrow(/profiles_sector_3_check/);
  });

  it("travels from the application to the profile at first sign-in", async () => {
    const addr = `d125-${randomUUID().slice(0, 8)}@mashbak.test`;
    expect(await repo.createApplication({
      full_name: "X", email: addr, phone: newPhone(), headline: "H", sector: f1, sector_2: f2, sector_3: f3,
      years_experience: 5, motivation: "", age_confirmed: true,
    })).toBe("ok");
    const id = (await service<{ id: string }>("select id from applications where email = $1", [addr])).rows[0].id;
    viewer.mockResolvedValue({ id: DEMO_ADMIN_ID, role: "admin", status: "active" } as Profile);
    await repo.reviewApplication(id, "approved", null);
    await service("insert into users (email) values ($1)", [addr]); // first sign-in
    const p = (await service<{ sector: string; sector_2: string; sector_3: string }>(
      "select sector, sector_2, sector_3 from profiles where lower(email) = lower($1)", [addr])).rows[0];
    expect([p.sector, p.sector_2, p.sector_3]).toEqual([f1, f2, f3]);
  });
});
