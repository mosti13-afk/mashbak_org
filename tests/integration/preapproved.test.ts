import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { parsePreapproved } from "@/lib/preapproved";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { cleanupM5 } from "@/server/notify/bulk";
import { as, expectDenied, makeMember, service } from "./helpers";

// Auto-accept list (PLAN D123, migration 0054): admins keep it; an application whose email or phone is on it is accepted
// at once through auto_approve_listed(); visitors and members neither read nor write the list.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
beforeEach(() => { viewer.mockReset(); signIn(null); });
afterAll(closePools);

const mail = () => `d123-${randomUUID().slice(0, 8)}@mashbak.test`;
const phone = () => `+97250${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
const form = (email: string, tel: string) => ({
  full_name: "Invited Person", email, phone: tel, headline: "Engineer", years_experience: 6, motivation: "", age_confirmed: true, locale: "ar" as const,
});
/** Two applications with one number: from before D129, when the join form still took the second. */
const stored = (email: string, tel: string) =>
  service("insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, locale) values ('Invited Person', $1, $2, 'Engineer', 6, '', true, 'ar')", [email, tel]);
const statusOf = async (email: string) =>
  (await service<{ status: string; review_note: string | null }>("select status::text as status, review_note from applications where lower(email) = lower($1) order by created_at desc limit 1", [email])).rows[0];

async function admin() { const id = await makeMember({ role: "admin" }); signIn(id); return id; }
async function list(text: string) {
  await admin();
  const added = await repo.addPreapproved(parsePreapproved(text).entries, "conference");
  signIn(null);
  return added;
}

describe("the auto-accept list", () => {
  it("is for admins only: visitors and members read nothing and cannot add or remove", async () => {
    const email = mail();
    expect(await list(email)).toBe(1);
    const member = await makeMember();
    expect((await as(null, "select * from preapproved_contacts")).rowCount).toBe(0);
    expect((await as(member, "select * from preapproved_contacts")).rowCount).toBe(0);
    signIn(member);
    expect(await repo.listPreapproved()).toEqual([]);
    await expectDenied(as(member, "insert into preapproved_contacts (kind, value) values ('email', 'x@y.test')"));
    await expectDenied(as(null, "insert into preapproved_contacts (kind, value) values ('email', 'x@y.test')"));
    const row = (await service<{ id: string }>("select id from preapproved_contacts where value = $1", [email])).rows[0];
    await as(member, "delete from preapproved_contacts where id = $1", [row.id]);
    await as(member, "update preapproved_contacts set expires_at = now() + interval '1 year' where id = $1", [row.id]);
    expect((await service("select 1 from preapproved_contacts where id = $1 and expires_at < now() + interval '31 days'", [row.id])).rowCount).toBe(1);
    await admin();
    expect((await repo.listPreapproved()).some((e) => e.value === email)).toBe(true);
  });

  it("a second paste of the same contact counts once and gives it a fresh 30 days", async () => {
    const email = mail();
    expect(await list(`${email}\n${email.toUpperCase()}`)).toBe(1);
    await service("update preapproved_contacts set expires_at = now() + interval '2 days' where value = $1", [email]);
    expect(await list(email)).toBe(0);
    expect((await service("select 1 from preapproved_contacts where value = $1 and expires_at > now() + interval '29 days'", [email])).rowCount).toBe(1);
  });

  it("accepts an application by email at once, as an admin's acceptance would", async () => {
    const email = mail();
    await list(email);
    expect(await repo.createApplication(form(email.toUpperCase(), phone()))).toBe("ok");
    const r = await repo.autoApproveListed(email.toUpperCase());
    expect(r?.byEmail).toBe(true);
    const app = r?.app;
    expect(app?.status).toBe("approved");
    expect(await statusOf(email)).toEqual({ status: "approved", review_note: "auto: preapproved list" });
    expect((await service("select used_at from preapproved_contacts where value = $1", [email])).rows[0].used_at).not.toBeNull();
    expect((await service("select 1 from audit_log where action = 'application.auto_approve' and detail->>'id' = $1", [app!.id])).rowCount).toBe(1);
    // the applicant can now sign in: the application counts as accepted
    expect(await repo.createApplication(form(email, phone()))).toBe("duplicate");
  });

  it("accepts by phone written another way, and leaves an application that matches nothing pending", async () => {
    const tel = phone();
    const local = `0${tel.slice(4, 6)}-${tel.slice(6, 9)} ${tel.slice(9)}`; // 05X-XXX XXXX
    await list(local);
    const email = mail();
    expect(await repo.createApplication(form(email, `+972 0${tel.slice(4)}`))).toBe("ok");
    const r = await repo.autoApproveListed(email);
    expect(r?.app.status).toBe("approved");
    expect(r?.byEmail).toBe(false); // the page then shows the usual confirmation

    const other = mail();
    expect(await repo.createApplication(form(other, phone()))).toBe("ok");
    expect(await repo.autoApproveListed(other)).toBeNull();
    expect((await statusOf(other)).status).toBe("pending");
  });

  it("ignores an expired entry, and never touches an application that is not pending", async () => {
    const expired = mail();
    await list(expired);
    await service("update preapproved_contacts set expires_at = now() - interval '1 minute' where value = $1", [expired]);
    await repo.createApplication(form(expired, phone()));
    expect(await repo.autoApproveListed(expired)).toBeNull();
    expect((await statusOf(expired)).status).toBe("pending");
    // the daily cleanup deletes it
    expect((await cleanupM5()).preapproved).toBeGreaterThanOrEqual(1);
    expect((await service("select 1 from preapproved_contacts where value = $1", [expired])).rowCount).toBe(0);

    const rejected = mail();
    await repo.createApplication(form(rejected, phone()));
    await service("update applications set status = 'rejected', reviewed_at = now() where lower(email) = $1", [rejected]);
    await list(rejected);
    expect(await repo.autoApproveListed(rejected)).toBeNull();
    expect((await statusOf(rejected)).status).toBe("rejected");
  });

  it("a pending profile opened before acceptance becomes active", async () => {
    const email = mail();
    await list(email);
    expect(await repo.createApplication(form(email, phone()))).toBe("ok");
    // an account opened in between (for example by phone) waits as a pending profile
    const id = await makeMember({ email, status: "pending" });
    expect((await repo.autoApproveListed(email))?.app.status).toBe("approved");
    expect((await service<{ status: string }>("select status::text as status from profiles where id = $1", [id])).rows[0].status).toBe("active");
  });

  it("each entry is used once; pasting it again makes it usable again", async () => {
    const email = mail();
    await list(email);
    await repo.createApplication(form(email, phone()));
    expect(await repo.autoApproveListed(email)).not.toBeNull();
    // the person is rejected later and applies again: the used entry does not accept them a second time
    await service("update applications set status = 'rejected', reviewed_at = now() where lower(email) = $1", [email]);
    expect(await repo.createApplication(form(email, phone()))).toBe("ok");
    expect(await repo.autoApproveListed(email)).toBeNull();
    expect((await statusOf(email)).status).toBe("pending");
    await list(email);
    expect((await service("select used_at from preapproved_contacts where value = $1", [email])).rows[0].used_at).toBeNull();
    expect((await repo.autoApproveListed(email))?.app.status).toBe("approved");
  });

  it("a listed phone accepts one person: a second stranger with the same phone stays pending", async () => {
    const tel = phone();
    await list(tel);
    const first = mail();
    await repo.createApplication(form(first, tel));
    expect((await repo.autoApproveListed(first))?.byEmail).toBe(false);
    const stranger = mail();
    await stored(stranger, tel);
    expect(await repo.autoApproveListed(stranger)).toBeNull();
    expect((await statusOf(stranger)).status).toBe("pending");
  });

  it("a listed phone that another application or a member already carries accepts no one", async () => {
    const tel = phone();
    const earlier = mail();
    await repo.createApplication(form(earlier, tel)); // not listed yet: stays pending
    await list(tel.replace("+972", "0"));
    const next = mail();
    await stored(next, tel);
    expect(await repo.autoApproveListed(next)).toBeNull();

    const memberPhone = phone();
    await makeMember({ phone: memberPhone });
    await list(memberPhone);
    const other = mail();
    await stored(other, memberPhone);
    expect(await repo.autoApproveListed(other)).toBeNull();
    expect((await statusOf(other)).status).toBe("pending");
    expect((await service("select used_at from preapproved_contacts where value = $1", [memberPhone])).rows[0].used_at).toBeNull();
  });

  it("when both the email and the phone are listed, both entries are used", async () => {
    const [email, tel] = [mail(), phone()];
    await list(`${email}\n${tel}`);
    await repo.createApplication(form(email, tel));
    expect((await repo.autoApproveListed(email))?.byEmail).toBe(true);
    expect((await service("select count(*)::int as n from preapproved_contacts where value = any($1) and used_at is not null", [[email, tel]])).rows[0].n).toBe(2);
  });

  it("adding entries accepts a pending application that already matches, once; only admins can run it", async () => {
    const email = mail();
    await repo.createApplication(form(email, phone()));
    await list(email);
    expect((await statusOf(email)).status).toBe("pending");
    await admin();
    const now = await repo.approveListedPending();
    expect(now.filter((a) => a.email === email).map((a) => a.status)).toEqual(["approved"]);
    expect((await repo.approveListedPending()).some((a) => a.email === email)).toBe(false);
    expect((await statusOf(email)).status).toBe("approved");
    signIn(await makeMember());
    await expect(repo.approveListedPending()).rejects.toThrow();
    signIn(null);
    await expect(repo.approveListedPending()).rejects.toThrow();
  });
});
