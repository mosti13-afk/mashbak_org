import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { canSignInAsMember } from "@/server/auth/gate";
import { linkIdentity, signInWithIdentity } from "@/server/auth/identity";
import { closePools, withService } from "@/server/db";
import { makeMember, service } from "./helpers";

// Google and LinkedIn identities (CL-6; docs/specs/03-auth.md "Account matching", docs/plans/M2.md decision 4).

const email = (tag: string) => `${tag}-${randomUUID().slice(0, 8)}@mashbak.test`;
const sub = () => `sub-${randomUUID()}`;

async function approvedApplicant(e: string) {
  const row = {
    full_name: "Google Applicant", email: e, phone: "+972500000961", headline: "Product Manager", company: "Wix", sector: "technology",
    city: "حيفا", years_experience: 4, motivation: "", age_confirmed: true, gender: "male", date_of_birth: "1993-01-20",
    academic_title: "bachelor", is_manager: false, mentoring_participated: true, locale: "en", whatsapp_opt_in: true, sms_opt_in: false,
    status: "approved", reviewed_at: new Date().toISOString(),
  };
  const cols = Object.keys(row).join(", ");
  await service(`insert into applications (${cols}) select ${cols} from jsonb_populate_record(null::applications, $1::jsonb)`, [JSON.stringify(row)]);
}

const identities = async (userId: string) =>
  (await service<{ provider: string; subject: string }>("select provider, subject from user_identities where user_id = $1 order by provider", [userId])).rows;

afterAll(closePools);

describe("signInWithIdentity (CL-6)", () => {
  it("creates the user, the google identity and an active profile for an approved applicant; a second sign-in reuses them", async () => {
    const e = email("google-applicant");
    const s = sub();
    await approvedApplicant(e);
    const first = await signInWithIdentity("google", s, e.toUpperCase());
    expect(first).toEqual({ userId: expect.any(String) });
    const userId = (first as { userId: string }).userId;
    const user = (await service<{ email: string; verified: boolean }>("select email::text, email_verified_at is not null as verified from users where id = $1", [userId])).rows[0];
    expect(user).toEqual({ email: e, verified: true });
    expect(await identities(userId)).toEqual([{ provider: "google", subject: s }]);
    const profile = (await service<{ status: string; full_name_en: string; headline: string }>("select status, full_name_en, headline from profiles where id = $1", [userId])).rows[0];
    expect(profile).toMatchObject({ status: "active", headline: "Product Manager" });

    expect(await signInWithIdentity("google", s, e)).toEqual({ userId });
    expect((await service("select 1 from users where lower(email) = $1", [e])).rowCount).toBe(1);
    expect(await identities(userId)).toHaveLength(1);
  });

  it("links a provider to an existing member by verified email, next to the email identity", async () => {
    const e = email("existing-member");
    const id = await makeMember({ email: e });
    await withService((c) => linkIdentity(c, e, "email", e));
    const s = sub();
    expect(await signInWithIdentity("linkedin", s, e)).toEqual({ userId: id });
    expect(await identities(id)).toEqual([{ provider: "email", subject: e }, { provider: "linkedin", subject: s }]);
  });

  it("refuses an unknown email as notfound and creates nothing", async () => {
    const e = email("stranger");
    expect(await signInWithIdentity("google", sub(), e)).toBe("notfound");
    expect((await service("select 1 from users where lower(email) = $1", [e])).rowCount).toBe(0);
  });

  it("refuses a pending applicant as pending (under review at login)", async () => {
    const e = email("pending");
    await service(
      `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed)
       values ('Pending Person', $1, '+972500000962', 'Engineer', 3, '', true)`,
      [e],
    );
    expect(await signInWithIdentity("google", sub(), e)).toBe("pending");
  });

  it("refuses a suspended member", async () => {
    const e = email("suspended");
    await makeMember({ email: e, status: "suspended" });
    expect(await signInWithIdentity("google", sub(), e)).toBe("suspended");
  });

  it("refuses a (provider, subject) already linked to another account, even when the new email is a member", async () => {
    const a = email("owner");
    const b = email("other");
    const aId = await makeMember({ email: a });
    await makeMember({ email: b });
    const s = sub();
    expect(await signInWithIdentity("google", s, a)).toEqual({ userId: aId });
    // Same Google account now claims b's email: never reaches b
    expect(await signInWithIdentity("google", s, b)).toBe("notfound");
    expect((await service("select 1 from user_identities where provider = 'google' and subject = $1", [s])).rowCount).toBe(1);
  });

  it("refuses an empty subject or email", async () => {
    expect(await signInWithIdentity("google", "", email("x"))).toBe("notfound");
    expect(await signInWithIdentity("google", sub(), "  ")).toBe("notfound");
  });
});

describe("canSignInAsMember (application form: member who applies again)", () => {
  it("is true only for an active profile: a pending or suspended one keeps the under review message", async () => {
    const [active, pending, suspended] = [email("active"), email("pendingprofile"), email("susp")];
    await makeMember({ email: active });
    await makeMember({ email: pending, status: "pending" });
    await makeMember({ email: suspended, status: "suspended" });
    expect(await canSignInAsMember(active.toUpperCase())).toBe(true);
    expect(await canSignInAsMember(pending)).toBe(false);
    expect(await canSignInAsMember(suspended)).toBe(false);
    expect(await canSignInAsMember(email("nobody"))).toBe(false);
  });
});
