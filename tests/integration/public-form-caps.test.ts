import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Security review 11 Nov (pre-launch). Public forms: the per-IP limits do not hold back a client with many addresses,
// and every accepted application mailed the address typed in the form plus each admin; every contact message mailed
// each admin. Overall day caps keep the forms from mailing strangers or using up the mailbox that also sends sign-in
// codes; past a cap the submission is still stored and admins see it in the admin area.
// Admin review: the `redirect` field goes through the shared path validator (docs/WORKFLOW.md section 6).
const h = vi.hoisted(() => ({ viewer: null as null | { id: string; role: string; status: string } }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => ({
  getViewer: vi.fn(async () => h.viewer),
  requireMember: vi.fn(async () => h.viewer),
  requireAdmin: vi.fn(async () => h.viewer),
}));
// A fresh client address per call, so the per-IP limits never decide a test
vi.mock("@/server/request", () => ({ clientIp: async () => `test-${randomUUID()}` }));
vi.mock("@/server/notify/hooks", () => ({
  onApplicationSubmitted: vi.fn(async () => {}),
  onApplicationReviewed: vi.fn(async () => {}),
  onContact: vi.fn(async () => {}),
}));

import { submitApplication, reviewApplication } from "@/server/actions/apply";
import { submitContact } from "@/server/actions/contact";
import { closePools } from "@/server/db";
import { onApplicationSubmitted, onContact } from "@/server/notify/hooks";
import { makeMember, service, newPhone } from "./helpers";

const DAY_MS = 24 * 60 * 60 * 1000;
const email = (tag: string) => `${tag}-${randomUUID().slice(0, 8)}@mashbak.test`;
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const applicationForm = (e: string) => form({
  locale: "en", full_name: "Lina Haddad", email: e, phone: newPhone(), city: "حيفا", date_of_birth: "1995-04-02", academic_title: "bachelor",
  gender: "female", headline: "Data Analyst", company: "Intel", years: "3-5", sector: "technology", is_manager: "false",
  linkedin_url: "linkedin.com/in/lina-haddad", motivation: "", referral_source: "", whatsapp_opt_in: "on", privacy: "on", channels_consent: "on",
});
const contactForm = (e: string) => form({ locale: "en", name: "Sami Khoury", email: e, phone: "", subject: "Question", message: "Hello there" });
async function redirected(p: Promise<unknown>): Promise<string> {
  const e = (await p.then(() => null, (x: unknown) => x)) as { url?: string } | null;
  expect(e?.url, "expected a redirect").toBeTruthy();
  return e!.url!;
}
/** Puts a day counter at its cap, the way hit() windows it (UTC day). */
async function fill(key: string, count: number) {
  const windowStart = new Date(Math.floor(Date.now() / DAY_MS) * DAY_MS);
  await service(
    "insert into rate_limits (key, window_start, count) values ($1, $2, $3) on conflict (key, window_start) do update set count = excluded.count",
    [key, windowStart, count],
  );
}

beforeEach(async () => {
  vi.mocked(onApplicationSubmitted).mockClear();
  vi.mocked(onContact).mockClear();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  await service("delete from rate_limits where key in ('apply:mail:all', 'contact:alert:all')");
});
afterAll(async () => {
  await service("delete from rate_limits where key in ('apply:mail:all', 'contact:alert:all')");
  await closePools();
});

describe("application mail cap", () => {
  it("mails for an application under the day cap", async () => {
    const e = email("cap-under");
    expect(await redirected(submitApplication(applicationForm(e)))).toBe("/en/application?ok=1");
    expect(onApplicationSubmitted).toHaveBeenCalledTimes(1);
  });

  it("stores an application past the day cap of 2,000 but sends no mail for it", async () => {
    await fill("apply:mail:all", 2000);
    const e = email("cap-over");
    expect(await redirected(submitApplication(applicationForm(e)))).toBe("/en/application?ok=1");
    expect((await service("select 1 from applications where lower(email) = $1", [e])).rows).toHaveLength(1);
    expect(onApplicationSubmitted).not.toHaveBeenCalled();
  });
});

describe("contact admin alert cap", () => {
  it("alerts admins for a message under the day cap", async () => {
    expect(await redirected(submitContact(contactForm(email("contact-under"))))).toBe("/en/contact?ok=1");
    expect(vi.mocked(onContact).mock.calls[0]?.[1]).toMatchObject({ adminAlert: true });
  });

  it("stores a message past the day cap of 200 without alerting admins", async () => {
    await fill("contact:alert:all", 200);
    const e = email("contact-over");
    expect(await redirected(submitContact(contactForm(e)))).toBe("/en/contact?ok=1");
    expect((await service("select 1 from contact_messages where lower(email) = $1", [e])).rows).toHaveLength(1);
    expect(vi.mocked(onContact).mock.calls[0]?.[1]).toMatchObject({ adminAlert: false });
  });
});

describe("reviewApplication redirect", () => {
  it("returns to the applications list when the redirect field leaves it after normalisation", async () => {
    const admin = await makeMember({ role: "admin" });
    h.viewer = { id: admin, role: "admin", status: "active" };
    try {
      for (const redirect of ["/ar/admin/applications/../../../en/app", "/ar/admin/applications/..\\..\\..\\/evil.example", "/ar/admin/applicationsx"]) {
        const id = (await service<{ id: string }>(
          `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed)
           values ('Review Target', $1, '+972500000964', 'Engineer', 3, '', true) returning id`,
          [email("review")],
        )).rows[0].id;
        const to = await redirected(reviewApplication(form({ locale: "ar", id, status: "approved", silent: "on", redirect })));
        expect(to, redirect).toBe("/ar/admin/applications?done=approved");
      }
      // A filtered list keeps its query
      const id = (await service<{ id: string }>(
        `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed)
         values ('Review Target', $1, '+972500000964', 'Engineer', 3, '', true) returning id`,
        [email("review")],
      )).rows[0].id;
      expect(await redirected(reviewApplication(form({ locale: "ar", id, status: "rejected", silent: "on", redirect: "/ar/admin/applications?status=pending" }))))
        .toBe("/ar/admin/applications?status=pending&done=rejected");
    } finally {
      h.viewer = null;
    }
  });
});

describe("contact spam (D63)", () => {
  it("a name the admins marked three times: stored as spam, nobody is mailed, the sender sees the usual thank you", async () => {
    const name = `Robert ${randomUUID().slice(0, 8)}`;
    for (let i = 0; i < 3; i++) {
      await service("insert into contact_messages (name, email, message, locale, spam_at) values ($1, $2, 'Buy now', 'en', now())", [name, email("spam-seed")]);
    }
    const from = email("spam-new");
    expect(await redirected(submitContact(form({ locale: "en", name, email: from, phone: "", subject: "Offer", message: "Buy now, today only" })))).toBe("/en/contact?ok=1");
    expect(onContact).not.toHaveBeenCalled();
    const row = (await service<{ spam: boolean; spam_auto: boolean }>("select spam_at is not null as spam, spam_auto from contact_messages where email = $1", [from])).rows[0];
    expect(row).toEqual({ spam: true, spam_auto: true });
    // Another name is not touched
    const other = email("contact-ok");
    expect(await redirected(submitContact(contactForm(other)))).toBe("/en/contact?ok=1");
    expect(onContact).toHaveBeenCalledTimes(1);
    await service("delete from contact_messages where name = $1", [name]);
  });
});
