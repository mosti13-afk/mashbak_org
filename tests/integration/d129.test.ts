import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { repo } from "@/lib/data";
import { editMember } from "@/server/admin/member-detail";
import { closePools } from "@/server/db";
import { phoneVerifiedByOther } from "@/server/notify/verify";
import { as, expectDenied, makeMember, newPhone, service } from "./helpers";

// One account per phone number (PLAN D129, Mustafa 29 Dec 2026, migration 0061).
afterAll(closePools);

const mail = () => `d129-${randomUUID().slice(0, 8)}@mashbak.test`;
const form = (email: string, phone: string) => ({
  full_name: "Same Person", email, phone, headline: "Engineer", years_experience: 5, motivation: "", age_confirmed: true, locale: "ar" as const,
});
const setStatus = (email: string, status: string) => service("update applications set status = $2::application_status where email = $1", [email, status]);

describe("the join form takes a phone number once", () => {
  it("refuses a second email with the number while the first is under review and after it was accepted, however it is written", async () => {
    const tel = newPhone();
    const local = tel.slice(4);
    const first = mail();
    expect(await repo.createApplication(form(first, tel))).toBe("ok");
    for (const status of ["pending", "approved"]) {
      await setStatus(first, status);
      for (const spelling of [tel, `0${local}`, `00972${local}`, `+9720${local}`, `972${local}`, local]) {
        expect(await repo.createApplication(form(mail(), spelling)), `${status} ${spelling}`).toBe("phone");
      }
    }
    // the same email again keeps its own answer
    expect(await repo.createApplication(form(first, tel))).toBe("duplicate");
  });

  it("finds a stored number that is missing its first 0", async () => {
    const tel = newPhone();
    expect(await repo.createApplication(form(mail(), tel.slice(4)))).toBe("ok");
    expect(await repo.createApplication(form(mail(), tel))).toBe("phone");
  });

  it("refuses a member's number, and allows it again after a rejection", async () => {
    const tel = newPhone();
    await makeMember({ phone: tel });
    expect(await repo.createApplication(form(mail(), tel))).toBe("phone");

    const again = newPhone();
    const rejected = mail();
    expect(await repo.createApplication(form(rejected, again))).toBe("ok");
    await setStatus(rejected, "rejected");
    expect(await repo.createApplication(form(mail(), again))).toBe("ok");
  });

  it("two forms at once with one number and two emails: exactly one is stored", async () => {
    const tel = newPhone();
    const results = await Promise.all([repo.createApplication(form(mail(), tel)), repo.createApplication(form(mail(), tel))]);
    expect(results.sort()).toEqual(["ok", "phone"]);
    expect((await service("select 1 from applications where phone = $1", [tel])).rowCount).toBe(1);
  });

  it("the check runs only through the app role", async () => {
    const acl = (await service<{ a: string }>("select proacl::text as a from pg_proc where proname = 'application_phone_taken'")).rows[0].a;
    expect(acl).not.toMatch(/[{,]=X/);
    expect((await as<{ t: boolean }>(null, "select application_phone_taken($1) as t", [newPhone()])).rows[0].t).toBe(false);
    await expectDenied(as(null, "select preapproved_accept(gen_random_uuid())")); // unchanged by 0061
  });
});

describe("a member's number cannot move to a second account", () => {
  it("an admin cannot give a member a number another member has, and can save a member's own number again", async () => {
    const admin = await makeMember({ role: "admin" });
    const tel = newPhone();
    const email = mail();
    const owner = await makeMember({ email, phone: `0${tel.slice(4)}` });
    const otherMail = mail();
    const other = await makeMember({ email: otherMail });
    const names = { full_name_ar: "س", full_name_en: "S" };
    expect((await editMember(admin, other, { ...names, email: otherMail, phone: tel })).result).toBe("phone_taken");
    expect((await service<{ phone: string | null }>("select phone from profiles where id = $1", [other])).rows[0].phone).toBeNull();
    expect((await editMember(admin, owner, { ...names, email, phone: tel })).result).toBe("ok");
  });

  it("a number another member confirmed is taken; one they only typed is not", async () => {
    const tel = newPhone();
    const holder = await makeMember({ phone: tel });
    const me = await makeMember();
    expect(await phoneVerifiedByOther(me, tel)).toBe(false);
    await service("update profiles set phone_verified_at = now(), phone_verified_via = 'simulated' where id = $1", [holder]);
    expect(await phoneVerifiedByOther(me, `0${tel.slice(4)}`)).toBe(true);
    expect(await phoneVerifiedByOther(holder, tel)).toBe(false);
  });
});
