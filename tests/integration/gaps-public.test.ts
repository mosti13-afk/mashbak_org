import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({ getViewer: vi.fn(async () => null), requireMember: vi.fn(), requireAdmin: vi.fn() }));
// A fresh client address per call, so the per-IP limits never decide a test
vi.mock("@/server/request", () => ({ clientIp: async () => `test-${Math.random().toString(36).slice(2)}` }));
vi.mock("@/server/notify/hooks", () => ({ onApplicationSubmitted: vi.fn(async () => {}), onApplicationReviewed: vi.fn(async () => {}) }));

import { sendLoginCode } from "@/app/actions";
import { submitApplication } from "@/server/actions/apply";
import { requestLoginCode } from "@/server/auth/codes";
import { canSignIn } from "@/server/auth/gate";
import { signInWithIdentity } from "@/server/auth/identity";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Public-site gaps, against the real database.
// Application (P7, V3, docs/plans/M2.md decision 9): a member who applies again is told to sign in, not that an
// application is under review.
// Sign-in (CL-6; spec "Applicant: sees a 'your application is under review' state at login", docs/specs/03-auth.md): the
// gate answers "pending" for an email that only has a pending application, on the email code, Google and LinkedIn paths.

const email = (tag: string) => `${tag}-${randomUUID().slice(0, 8)}@mashbak.test`;

async function application(e: string, status: "pending" | "approved" | "rejected") {
  await service(
    `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status, reviewed_at)
     values ('Gap Applicant', $1, '+972500000963', 'Engineer', 3, '', true, $2::application_status, case when $2 = 'pending' then null else now() end)`,
    [e, status],
  );
}

const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
/** A complete application form in English. */
const applicationForm = (e: string) => form({
  locale: "en", full_name: "Lina Haddad", email: e, phone: "050-441-1004", city: "حيفا", date_of_birth: "1995-04-02", academic_title: "bachelor",
  gender: "female", headline: "Data Analyst", company: "Intel", years: "3-5", sector: "technology", is_manager: "false",
  linkedin_url: "linkedin.com/in/lina-haddad", motivation: "", referral_source: "", whatsapp_opt_in: "on", privacy: "on", channels_consent: "on",
});
async function redirected(p: Promise<unknown>): Promise<string> {
  const e = (await p.then(() => null, (x: unknown) => x)) as { url?: string } | null;
  expect(e?.url, "expected a redirect").toBeTruthy();
  return e!.url!;
}
const applications = async (e: string) => (await service("select 1 from applications where lower(email) = $1", [e])).rows.length;
const codes = async (e: string) => (await service("select 1 from login_codes where email = $1", [e])).rows.length;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterAll(closePools);

// ?error=member and ?error=dup are only reached by a form that passed validation (an invalid one gets ?error=1), and
// both redirect before anything is stored, suggested or counted, so these tests leave only their own rows behind.
describe("submitApplication: the email already belongs to a member (P7, V3)", () => {
  it("an active member's email redirects to ?error=member and stores nothing", async () => {
    const e = email("member");
    await makeMember({ email: e });
    expect(await redirected(submitApplication(applicationForm(e)))).toBe("/en/application?error=member");
    expect(await redirected(submitApplication(applicationForm(e.toUpperCase())))).toBe("/en/application?error=member");
    expect(await applications(e)).toBe(0);
  });

  it("a pending profile can sign in but is not a member yet, so applying again keeps ?error=dup (under review)", async () => {
    const e = email("pendprofile");
    await makeMember({ email: e, status: "pending" });
    expect(await canSignIn(e)).toBe("ok");
    expect(await redirected(submitApplication(applicationForm(e)))).toBe("/en/application?error=dup");
    expect(await applications(e)).toBe(0);
  });

  it("a pending application's email stays ?error=dup", async () => {
    const e = email("pending");
    await application(e, "pending");
    expect(await redirected(submitApplication(applicationForm(e)))).toBe("/en/application?error=dup");
    expect(await applications(e)).toBe(1);
  });

  it("a suspended member's email stays ?error=dup (no invitation to sign in)", async () => {
    const e = email("suspended");
    await makeMember({ email: e, status: "suspended" });
    expect(await redirected(submitApplication(applicationForm(e)))).toBe("/en/application?error=dup");
    expect(await applications(e)).toBe(0);
  });
});

describe("canSignIn: a pending applicant is under review, not unknown (CL-6)", () => {
  it("pending application only: pending; approved: ok; rejected or none: notfound; suspended profile: suspended", async () => {
    const [pending, approved, rejected, none, suspended] = ["pending", "approved", "rejected", "none", "suspended"].map(email);
    await application(pending, "pending");
    await application(approved, "approved");
    await application(rejected, "rejected");
    await makeMember({ email: suspended, status: "suspended" });
    expect(await canSignIn(pending)).toBe("pending");
    expect(await canSignIn(pending.toUpperCase())).toBe("pending");
    expect(await canSignIn(approved)).toBe("ok");
    expect(await canSignIn(rejected)).toBe("notfound");
    expect(await canSignIn(none)).toBe("notfound");
    expect(await canSignIn(suspended)).toBe("suspended");
  });

  it("a profile decides before a pending application: member ok, suspended member suspended; rejected then applied again: pending", async () => {
    const [member, suspended, again] = ["member", "susp", "again"].map(email);
    await makeMember({ email: member });
    await application(member, "pending");
    await makeMember({ email: suspended, status: "suspended" });
    await application(suspended, "pending");
    await application(again, "rejected");
    await application(again, "pending");
    expect(await canSignIn(member)).toBe("ok");
    expect(await canSignIn(suspended)).toBe("suspended");
    expect(await canSignIn(again)).toBe("pending");
  });

  it("the email code path answers pending and stores no code; the action lands on ?error=pending and keeps next", async () => {
    const e = email("code");
    await application(e, "pending");
    expect(await requestLoginCode(e, `test-${randomUUID()}`, "en")).toBe("pending");
    expect(await redirected(sendLoginCode(form({ locale: "en", email: e })))).toBe("/en/login?error=pending");
    expect(await redirected(sendLoginCode(form({ locale: "en", email: e, next: "/en/app/events" })))).toBe("/en/login?error=pending&next=%2Fen%2Fapp%2Fevents");
    expect(await codes(e)).toBe(0);
  });

  it("the Google and LinkedIn path answers pending and creates no user", async () => {
    const e = email("oauth");
    await application(e, "pending");
    expect(await signInWithIdentity("google", `sub-${randomUUID()}`, e)).toBe("pending");
    expect(await signInWithIdentity("linkedin", `sub-${randomUUID()}`, e)).toBe("pending");
    expect((await service("select 1 from users where lower(email) = $1", [e])).rows).toHaveLength(0);
  });
});
