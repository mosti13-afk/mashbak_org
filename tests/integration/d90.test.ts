import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { canSignIn } from "@/server/auth/gate";
import { editMember, memberDetail } from "@/server/admin/member-detail";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// PLAN D90: Admin > Members > one member. The admin reads the member (RLS as admin), corrects names, email and phone;
// a new email moves the email sign-in identity, a new phone drops the verification and the phone identity, a taken
// email is refused, and every change is audited with the field names.
let started: Date;
beforeAll(async () => { started = await dbNow(); });
afterAll(async () => {
  await service("delete from audit_log where action = 'member.update' and created_at >= $1", [started]);
  await cleanupSince(started);
  await closePools();
});

describe("member page", () => {
  it("shows the member to an admin and nothing to a member", async () => {
    const admin = await makeMember({ role: "admin" });
    const other = await makeMember();
    const id = await makeMember({ name: "رنا", phone: "+972501234590" });
    const d = await memberDetail(admin, id);
    expect(d).toMatchObject({ id, full_name_ar: "رنا", phone: "+972501234590", groups: [], events: [], messages: [] });
    expect(await memberDetail(other, id).catch(() => null)).not.toMatchObject({ phone: "+972501234590" });
  });

  it("changes email and phone, moves the identities and audits the fields", async () => {
    const admin = await makeMember({ role: "admin" });
    const old = `t-${randomUUID()}@mashbak.test`;
    const id = await makeMember({ email: old, phone: "+972501234591" });
    await service("update profiles set phone_verified_at = now(), phone_verified_via = 'twilio' where id = $1", [id]);
    await service("insert into user_identities (user_id, provider, subject) values ($1, 'email', $2), ($1, 'phone', '+972501234591')", [id, old]);
    const fresh = `t-${randomUUID()}@mashbak.test`;
    const r = await editMember(admin, id, { full_name_ar: "رنا حداد", full_name_en: "Rana Haddad", email: fresh.toUpperCase().toLowerCase(), phone: "+972501234592" });
    expect(r).toEqual({ result: "ok", fields: ["full_name_ar", "full_name_en", "email", "phone"] });
    const p = (await service<{ email: string; phone: string; phone_verified_at: Date | null; phone_verified_via: string | null }>(
      "select email, phone, phone_verified_at, phone_verified_via from profiles where id = $1", [id])).rows[0];
    expect(p).toMatchObject({ email: fresh, phone: "+972501234592", phone_verified_at: null, phone_verified_via: null });
    expect((await service("select email::text from users where id = $1", [id])).rows[0].email).toBe(fresh);
    const ids = (await service<{ provider: string; subject: string }>("select provider, subject from user_identities where user_id = $1 order by provider", [id])).rows;
    expect(ids).toEqual([{ provider: "email", subject: fresh }]);
    const audit = (await service<{ detail: { member: string; fields: string[] } }>(
      "select detail from audit_log where action = 'member.update' and actor = $1 order by id desc limit 1", [admin])).rows[0];
    expect(audit.detail).toEqual({
      member: id, fields: ["full_name_ar", "full_name_en", "email", "phone"],
      email: { from: old, to: fresh }, phone: { from: "+972501234591", to: "+972501234592" },
    });
  });

  it("closes the old address: the application moves, old codes are spent, the old address cannot sign in", async () => {
    const admin = await makeMember({ role: "admin" });
    const old = `t-${randomUUID()}@mashbak.test`;
    await service(`insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status) values ('Old', $1, '+972501234594', 'x', 5, 'Join', true, 'approved')`, [old]);
    const id = await makeMember({ email: old });
    await service("insert into login_codes (email, code_hash, expires_at) values ($1, 'x', now() + interval '10 minutes')", [old]);
    expect(await canSignIn(old)).toBe("ok");
    const fresh = `t-${randomUUID()}@mashbak.test`;
    expect((await editMember(admin, id, { full_name_ar: "Old", full_name_en: "Old", email: fresh, phone: null })).result).toBe("ok");
    expect(await canSignIn(old)).not.toBe("ok");
    expect(await canSignIn(fresh)).toBe("ok");
    expect((await service("select count(*)::int as n from applications where email = $1", [fresh])).rows[0].n).toBe(1);
    expect((await service("select count(*)::int as n from login_codes where email = $1 and consumed_at is null", [old])).rows[0].n).toBe(0);
    await service("delete from applications where email = $1", [fresh]);
  });

  it("refuses an address that has someone else's application", async () => {
    const admin = await makeMember({ role: "admin" });
    const theirs = `t-${randomUUID()}@mashbak.test`;
    await service(`insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status) values ('Other', $1, '+972501234595', 'x', 5, 'Join', true, 'pending')`, [theirs]);
    const id = await makeMember({ name: "Nour" });
    expect((await editMember(admin, id, { full_name_ar: "Nour", full_name_en: "Nour", email: theirs, phone: null })).result).toBe("email_taken");
    await service("delete from applications where email = $1", [theirs]);
  });

  it("refuses an email that belongs to another account and changes nothing", async () => {
    const admin = await makeMember({ role: "admin" });
    const taken = `t-${randomUUID()}@mashbak.test`;
    await makeMember({ email: taken });
    const id = await makeMember({ name: "Sami" });
    const before = (await service<{ email: string }>("select email from profiles where id = $1", [id])).rows[0].email;
    expect(await editMember(admin, id, { full_name_ar: "سامي", full_name_en: "Sami", email: taken, phone: null })).toEqual({ result: "email_taken", fields: [] });
    expect((await service("select email, full_name_ar from profiles where id = $1", [id])).rows[0]).toEqual({ email: before, full_name_ar: "Sami" });
  });

  it("does nothing when nothing changed", async () => {
    const admin = await makeMember({ role: "admin" });
    const id = await makeMember({ name: "Lina", phone: "+972501234593" });
    const email = (await service<{ email: string }>("select email from profiles where id = $1", [id])).rows[0].email;
    expect((await editMember(admin, id, { full_name_ar: "Lina", full_name_en: "Lina", email, phone: "+972501234593" })).result).toBe("unchanged");
  });
});
