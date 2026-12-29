import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { as, makeMember, service, newPhone } from "./helpers";

// «قدّم طلبًا وسجّل للمؤتمر» (PLAN D122, migration 0053): the application stores came_for, and a member reads only
// their own flag through my_came_for(); a visitor reads nothing, and only «conference» can be stored.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);

const input = (email: string, came_for: "conference" | null) => ({
  full_name: "Test Applicant", email, phone: newPhone(), city: "Haifa", headline: "Engineer", company: "Acme", sector: "Software",
  years_experience: 4, linkedin_url: null, motivation: "Hello", referral_source: null, age_confirmed: true, date_of_birth: "1990-01-01",
  gender: "female" as const, academic_title: "bachelor", is_manager: false, mentoring_participated: false, locale: "ar", came_for,
});

/** An applicant whose application was approved, and who is now a member with the same email. */
async function approvedMember(came_for: "conference" | null) {
  const email = `came-${randomUUID().slice(0, 8)}@mashbak.test`;
  signIn(null);
  expect(await repo.createApplication(input(email, came_for))).toBe("ok");
  await service("update applications set status = 'approved', reviewed_at = now() where email = $1", [email]);
  return makeMember({ email });
}

beforeEach(() => { viewer.mockReset(); signIn(null); });
afterAll(closePools);

describe("came_for and my_came_for()", () => {
  it("stores «conference» from the card and null otherwise", async () => {
    const email = `came-${randomUUID().slice(0, 8)}@mashbak.test`;
    expect(await repo.createApplication(input(email, "conference"))).toBe("ok");
    expect((await service("select came_for from applications where email = $1", [email])).rows).toEqual([{ came_for: "conference" }]);
    await expect(service("update applications set came_for = 'other' where email = $1", [email])).rejects.toThrow(/came_for/);
  });

  it("a member reads only their own flag; another applicant gets null; a visitor and a stranger get nothing", async () => {
    const conf = await approvedMember("conference");
    const plain = await approvedMember(null);
    const stranger = await makeMember();
    signIn(conf);
    expect(await repo.myCameFor()).toEqual({ came_for: "conference", approved_at: expect.stringMatching(/Z$/) });
    signIn(plain);
    expect(await repo.myCameFor()).toEqual({ came_for: null, approved_at: expect.stringMatching(/Z$/) });
    signIn(stranger);
    expect(await repo.myCameFor()).toBeNull();
    expect((await as(null, "select * from public.my_came_for()")).rows).toEqual([]);
    // members still cannot read applications themselves
    expect((await as(conf, "select came_for from applications where came_for is not null")).rowCount).toBe(0);
  });

  it("only the web role may call my_came_for() (no grant to public)", async () => {
    const acl = (await service<{ acl: string }>("select proacl::text as acl from pg_proc where proname = 'my_came_for'")).rows[0].acl;
    expect(acl).not.toMatch(/[{,]=X/);
    expect((await service<{ ok: boolean }>("select has_function_privilege('mashbak_app', 'public.my_came_for()', 'execute') as ok")).rows[0].ok).toBe(true);
  });
});
