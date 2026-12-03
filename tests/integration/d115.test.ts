import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { repo } from "@/lib/data";
import { memberDetail } from "@/server/admin/member-detail";
import { linkIdentity } from "@/server/auth/identity";
import { closePools, withService } from "@/server/db";
import { makeMember, service } from "./helpers";

// PLAN D115 (Mostafa, 3 Dec 2026: "Build them"; security review of D114).
afterAll(async () => {
  await closePools();
});

const mail = () => `d115-${randomUUID().slice(0, 8)}@mashbak.test`;
const form = (email: string, phone = "+972501150115") => ({
  full_name: "Second Try", email, phone, headline: "Engineer", years_experience: 5, motivation: "", age_confirmed: true, locale: "en" as const,
});
const applied = (email: string) => service<{ status: string }>("select status::text as status from applications where lower(email) = lower($1) order by created_at", [email]);
const setStatus = (email: string, status: string) =>
  service("update applications set status = $2::application_status, reviewed_at = now() where lower(email) = lower($1)", [email, status]);

describe("a second application for an email that is already with us (D115)", () => {
  it("is refused while the first is under review, and after it was accepted, before any sign-in", async () => {
    const email = mail();
    expect(await repo.createApplication(form(email))).toBe("ok");
    expect(await repo.createApplication(form(email, "+972501150116"))).toBe("duplicate");
    // Accepted, the person has not signed in yet: before D115 anyone could apply again with this email and another
    // phone, and the account was later built from the newer application
    await setStatus(email, "approved");
    expect(await repo.createApplication(form(email, "+972501150117"))).toBe("duplicate");
    expect(await repo.createApplication(form(email.toUpperCase(), "+972501150117"))).toBe("duplicate");
    expect((await applied(email)).rows).toHaveLength(1);
  });

  it("is still possible after a rejection, and refused for a member's email", async () => {
    const email = mail();
    expect(await repo.createApplication(form(email))).toBe("ok");
    await setStatus(email, "rejected");
    expect(await repo.createApplication(form(email))).toBe("ok");
    expect((await applied(email)).rows.map((r) => r.status)).toEqual(["rejected", "pending"]);

    const member = mail();
    await makeMember({ email: member });
    expect(await repo.createApplication(form(member))).toBe("duplicate");
  });
});

describe("the admin member page says whether the sign-in email was proven (D115)", () => {
  it("not proven for an account nobody signed in to by email or provider; proven after a code or a provider", async () => {
    const admin = await makeMember({ role: "admin" });
    const email = mail();
    const id = await makeMember({ email });
    expect((await memberDetail(admin, id))?.email_verified).toBe(false);
    await withService((c) => linkIdentity(c, email, "email", email));
    expect((await memberDetail(admin, id))?.email_verified).toBe(true);
  });
});
