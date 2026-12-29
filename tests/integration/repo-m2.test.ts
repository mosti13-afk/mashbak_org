import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditAction, Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { demoId, DEMO_ADMIN_ID, DEMO_MEMBER_ID } from "@/server/seed/demo";
import { defaultSettings } from "@/server/seed/content";
import { makeMember, service, newPhone } from "./helpers";

// The M2 repo methods (docs/plans/M2.md task B2) against the seed. getViewer is mocked; RLS decides the rest.
// Every admin write leaves exactly one audit_log row with the right action (decision 10).
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const asAdmin = () => signIn(DEMO_ADMIN_ID);

const auditCount = async (action: AuditAction) =>
  (await service<{ n: number }>("select count(*)::int as n from audit_log where action = $1", [action])).rows[0].n;
/** Runs fn and expects exactly one new audit row with this action, by the demo admin. */
async function audited(action: AuditAction, fn: () => Promise<unknown>) {
  const before = await auditCount(action);
  const total = (await service<{ n: number }>("select count(*)::int as n from audit_log")).rows[0].n;
  await fn();
  expect(await auditCount(action), action).toBe(before + 1);
  expect((await service<{ n: number }>("select count(*)::int as n from audit_log")).rows[0].n, `${action}: one row in total`).toBe(total + 1);
  const last = (await service<{ actor: string; detail: Record<string, unknown> }>("select actor, detail from audit_log where action = $1 order by id desc limit 1", [action])).rows[0];
  expect(last.actor).toBe(DEMO_ADMIN_ID);
  return last.detail;
}

const L = (s: string) => ({ ar: s, en: s, he: s });

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(closePools);

describe("content writes (admin, audited)", () => {
  it("saveSettings upserts with updated_by and audits the keys; resetSetting restores the default", async () => {
    asAdmin();
    const detail = await audited("settings.save", () => repo.saveSettings({ CONTACT_REQUEST_COOLDOWN_DAYS: 3, NEW_TEST_KEY: { a: 1 } }));
    expect(detail).toEqual({ keys: ["CONTACT_REQUEST_COOLDOWN_DAYS", "NEW_TEST_KEY"] });
    const row = (await service<{ value: number; updated_by: string }>("select value, updated_by from site_settings where key = 'CONTACT_REQUEST_COOLDOWN_DAYS'")).rows[0];
    expect(row).toEqual({ value: 3, updated_by: DEMO_ADMIN_ID });
    expect((await repo.getSettings()).CONTACT_REQUEST_COOLDOWN_DAYS).toBe(3);
    await audited("settings.reset", () => repo.resetSetting("CONTACT_REQUEST_COOLDOWN_DAYS"));
    expect((await repo.getSettings()).CONTACT_REQUEST_COOLDOWN_DAYS).toBe(defaultSettings.CONTACT_REQUEST_COOLDOWN_DAYS);
    await expect(repo.resetSetting("NOT_A_DEFAULT")).rejects.toThrow(/unknown setting/);
    await service("delete from site_settings where key = 'NEW_TEST_KEY'");
  });

  it("a member's settings write is refused and leaves nothing", async () => {
    signIn(DEMO_MEMBER_ID);
    await expect(repo.saveSettings({ CONTACT_REQUEST_COOLDOWN_DAYS: 1 })).rejects.toMatchObject({ code: "42501" });
    expect((await repo.getSettings()).CONTACT_REQUEST_COOLDOWN_DAYS).toBe(defaultSettings.CONTACT_REQUEST_COOLDOWN_DAYS);
  });

  it("upsertProgram inserts, updates and deleteProgram removes, each audited", async () => {
    asAdmin();
    const p = (await repo.listPrograms({ all: true }))[0];
    const slug = `test-${randomUUID().slice(0, 8)}`;
    const insert = await audited("program.save", () => repo.upsertProgram({ ...p, id: "", slug, title: L("Test program"), is_active: false }));
    const created = (await service<{ id: string; title: Record<string, string> }>("select id, title from programs where slug = $1", [slug])).rows[0];
    expect(insert).toEqual({ id: created.id, slug });
    expect(created.title.en).toBe("Test program");
    await audited("program.save", () => repo.upsertProgram({ ...p, id: created.id, slug, title: L("Renamed"), is_active: false }));
    expect((await repo.listPrograms({ all: true })).find((x) => x.id === created.id)?.title.en).toBe("Renamed");
    expect((await repo.listPrograms()).some((x) => x.slug === slug)).toBe(false); // inactive: hidden from visitors
    await audited("program.delete", () => repo.deleteProgram(created.id));
    expect((await service("select 1 from programs where id = $1", [created.id])).rowCount).toBe(0);
  });

  it("upsertFaq and upsertReview insert and update; deletes are audited", async () => {
    asAdmin();
    await audited("faq.save", () => repo.upsertFaq({ id: "", question: L("Q test?"), answer: L("A"), sort_order: 99, is_active: true }));
    const faq = (await repo.listFaqs({ all: true })).find((f) => f.question.en === "Q test?")!;
    await audited("faq.save", () => repo.upsertFaq({ ...faq, answer: L("A2") }));
    expect((await repo.listFaqs()).find((f) => f.id === faq.id)?.answer.en).toBe("A2");
    await audited("faq.delete", () => repo.deleteFaq(faq.id));

    await audited("review.save", () =>
      repo.upsertReview({ id: "", name: L("Test person"), role_title: L("Role"), organization: "Org", photo_url: null, headline: L("Headline"), quote: L("Quote"), sort_order: 9, is_active: true, created_at: "" }),
    );
    const review = (await repo.listReviews({ all: true })).find((r) => r.name.en === "Test person")!;
    expect(review.organization).toBe("Org");
    expect(review.headline.en).toBe("Headline");
    await audited("review.save", () => repo.upsertReview({ ...review, organization: null }));
    await audited("review.delete", () => repo.deleteReview(review.id));
    expect((await repo.listReviews({ all: true })).some((r) => r.id === review.id)).toBe(false);
  });
});

describe("dropdowns", () => {
  it("suggestDropdown stores a pending inactive option; visitors never see it, admins do with all", async () => {
    const key = `Suggested city ${randomUUID().slice(0, 6)}`;
    await repo.suggestDropdown("CITY", key);
    await repo.suggestDropdown("CITY", key); // second suggestion: no error, no duplicate
    const row = (await service<{ status: string; is_active: boolean; sort_order: number }>("select status, is_active, sort_order from dropdown_options where type = 'CITY' and key = $1", [key])).rows;
    expect(row).toEqual([{ status: "pending", is_active: false, sort_order: 999 }]);
    expect((await repo.listDropdowns()).some((d) => d.key === key)).toBe(false);
    expect((await repo.listDropdowns({ all: true })).some((d) => d.key === key)).toBe(false); // anonymous all: approved only
    asAdmin();
    const all = await repo.listDropdowns({ all: true });
    const opt = all.find((d) => d.key === key)!;
    expect(opt).toMatchObject({ type: "CITY", status: "pending", is_active: false });
    expect(all.every((d) => d.id > 0)).toBe(true); // no built-in fallback rows

    const detail = await audited("dropdown.approve", () => repo.upsertDropdown({ id: opt.id, type: "CITY", key, status: "approved", is_active: true, label: L(key) }));
    expect(detail).toMatchObject({ id: opt.id, type: "CITY", key });
    signIn(null);
    expect((await repo.listDropdowns()).find((d) => d.key === key)?.label.en).toBe(key);
    asAdmin();
    // An existing key is edited by id; the id-less (bulk add) path never overwrites an existing key (review R18).
    await audited("dropdown.save", () => repo.upsertDropdown({ id: opt.id, type: "CITY", key, sort_order: 5 }));
    expect((await service<{ sort_order: number; status: string }>("select sort_order, status from dropdown_options where id = $1", [opt.id])).rows[0]).toEqual({ sort_order: 5, status: "approved" });
    await audited("dropdown.save", () => repo.upsertDropdown({ type: "CITY", key: `${key} new`, label: L("x"), sort_order: 1, is_active: true, status: "approved" }));
    await audited("dropdown.delete", () => repo.deleteDropdown(opt.id));
    await service("delete from dropdown_options where type = 'CITY' and key = $1", [`${key} new`]);
  });
});

describe("applications and contact messages", () => {
  const input = (email: string) => ({
    full_name: "Test Applicant", email, phone: newPhone(), city: "Haifa", headline: "Engineer", company: "Acme", sector: "Software",
    years_experience: 4, linkedin_url: null, motivation: "Hello", referral_source: "event", age_confirmed: true, date_of_birth: "1990-01-01",
    gender: "female" as const, academic_title: "bachelor", is_manager: false, mentoring_participated: false, locale: "he", whatsapp_opt_in: false, sms_opt_in: false,
  });

  it("createApplication stores a pending application anonymously and returns duplicate for a second one", async () => {
    const email = `apply-${randomUUID().slice(0, 8)}@mashbak.test`;
    expect(await repo.createApplication(input(email))).toBe("ok");
    expect(await repo.createApplication(input(email.toUpperCase()))).toBe("duplicate");
    const row = (await service<{ status: string; locale: string; whatsapp_opt_in: boolean; referral_source: string }>(
      "select status, locale, whatsapp_opt_in, referral_source from applications where email = $1", [email])).rows;
    expect(row).toEqual([{ status: "pending", locale: "he", whatsapp_opt_in: false, referral_source: "event" }]);
    expect(viewer).not.toHaveBeenCalled();
  });

  it("an existing member's email is a duplicate", async () => {
    expect(await repo.createApplication(input("demo-member@mashbak.test"))).toBe("duplicate");
  });

  it("createContactMessage stores the locale; listMessages passes it through", async () => {
    const email = `contact-${randomUUID().slice(0, 8)}@mashbak.test`;
    await repo.createContactMessage({ name: "Visitor", email, phone: null, subject: null, message: "Hi there", locale: "he" });
    asAdmin();
    const m = (await repo.listMessages()).find((x) => x.email === email)!;
    expect(m).toMatchObject({ locale: "he", replied_at: null });
    await audited("message.replied", () => repo.markMessageReplied(m.id));
    expect((await repo.listMessages()).find((x) => x.id === m.id)?.replied_at).toMatch(/Z$/);
  });

  it("listApplications filters by status newest first; getApplication reads one", async () => {
    asAdmin();
    const pending = await repo.listApplications("pending");
    expect(pending.length).toBeGreaterThanOrEqual(3);
    expect(pending.every((a) => a.status === "pending")).toBe(true);
    const all = await repo.listApplications();
    expect(all.map((a) => a.created_at)).toEqual([...all.map((a) => a.created_at)].sort().reverse());
    expect(await repo.getApplication(demoId("app4"))).toMatchObject({ referral_source: "event", locale: "he" });
    expect(await repo.getApplication("nope")).toBeNull();
    signIn(DEMO_MEMBER_ID);
    expect(await repo.listApplications()).toEqual([]);
  });

  it("approving activates a pending profile with that email and leaves a suspended one suspended (decision 15)", async () => {
    const pendingEmail = `pend-${randomUUID().slice(0, 8)}@mashbak.test`;
    const suspendedEmail = `susp-${randomUUID().slice(0, 8)}@mashbak.test`;
    const pendingId = await makeMember({ email: pendingEmail, status: "pending" });
    const suspendedId = await makeMember({ email: suspendedEmail, status: "suspended" });
    const ids: string[] = [];
    for (const email of [pendingEmail, suspendedEmail]) {
      ids.push((await service<{ id: string }>(
        "insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed) values ('X', $1, '+972500000000', 'H', 3, 'M', true) returning id",
        [email.toUpperCase()])).rows[0].id);
    }
    asAdmin();
    const detail = await audited("application.review", () => repo.reviewApplication(ids[0], "approved", "ok", "ignored"));
    expect(detail).toMatchObject({ id: ids[0], status: "approved" });
    await repo.reviewApplication(ids[1], "approved", null);
    const status = async (id: string) => (await service<{ status: string }>("select status from profiles where id = $1", [id])).rows[0].status;
    expect(await status(pendingId)).toBe("active");
    expect(await status(suspendedId)).toBe("suspended");
    const app = await repo.getApplication(ids[0]);
    expect(app).toMatchObject({ status: "approved", review_note: "ok", reject_reason: null });
    const rejected = await repo.reviewApplication(ids[1], "rejected", null, "Too early");
    expect(rejected).toMatchObject({ result: "ok", changed: true, app: { status: "rejected", reject_reason: "Too early" } });
    expect(await repo.reviewApplication(randomUUID(), "approved", null)).toEqual({ result: "not_found", app: null });
  });
});

describe("members (admin)", () => {
  it("listAllMembers returns every profile for admins only", async () => {
    asAdmin();
    const all = await repo.listAllMembers();
    expect(all.some((m) => m.id === DEMO_MEMBER_ID)).toBe(true);
    expect(all.every((m) => !("session_version" in m))).toBe(true);
    signIn(null);
    expect(await repo.listAllMembers()).toEqual([]);
  });

  it("adminUpdateMember changes role and status with an audit row; suspension bumps session_version; self is refused", async () => {
    const id = await makeMember();
    const sv = async () => (await service<{ v: number }>("select session_version as v from users where id = $1", [id])).rows[0].v;
    const before = await sv();
    asAdmin();
    expect(await audited("member.update", () => repo.adminUpdateMember(id, { status: "suspended" }))).toEqual({ id, status: "suspended" });
    expect(await sv()).toBe(before + 1);
    await audited("member.update", () => repo.adminUpdateMember(id, { role: "admin", status: "active" }));
    expect((await service("select role, status from profiles where id = $1", [id])).rows[0]).toEqual({ role: "admin", status: "active" });
    await expect(repo.adminUpdateMember(DEMO_ADMIN_ID, { role: "member" })).rejects.toThrow("self");
  });

  it("addNotifications writes one row per member in chunks", async () => {
    const a = await makeMember();
    const b = await makeMember();
    asAdmin();
    await repo.addNotifications([a, b], "system", L("Title"), L("Body"), "/app");
    const rows = await service<{ member_id: string; kind: string }>("select member_id, kind from notifications where member_id = any($1) order by member_id", [[a, b]]);
    expect(rows.rows).toHaveLength(2);
    expect(rows.rows.every((r) => r.kind === "system")).toBe(true);
  });

  it("seedDefaults inserts nothing on a seeded database, audits, and refuses members", async () => {
    asAdmin();
    let rows = -1;
    expect(await audited("content.seed", async () => (rows = await repo.seedDefaults()))).toEqual({ rows: 0 });
    expect(rows).toBe(0);
    signIn(DEMO_MEMBER_ID);
    await expect(repo.seedDefaults()).rejects.toThrow("forbidden");
  });
});

describe("events (decision 14)", () => {
  const webinar = demoId("ev-referrals-webinar");

  it("visitors see published members-only events without the online link", async () => {
    const list = await repo.listEvents({ when: "upcoming" });
    const e = list.find((x) => x.id === webinar)!;
    expect(e).toMatchObject({ members_only: true, online_url: null, my_registration: null });
    expect(e.registered_count).toBeGreaterThanOrEqual(1);
    expect(list.map((x) => x.starts_at)).toEqual([...list.map((x) => x.starts_at)].sort());
    expect((await repo.listEvents({ when: "upcoming", publicOnly: true })).some((x) => x.id === webinar)).toBe(false);
    expect((await repo.getEvent(webinar))?.online_url).toBeNull();
  });

  it("a registered member gets the online link and their registration; another member does not", async () => {
    signIn(DEMO_MEMBER_ID);
    const e = await repo.getEvent(webinar, DEMO_MEMBER_ID);
    expect(e?.online_url).toBe("https://zoom.us/");
    expect(e?.my_registration).toMatchObject({ member_id: DEMO_MEMBER_ID, status: "registered" });
    const other = await makeMember();
    signIn(other);
    expect(await repo.getEvent(webinar, other)).toMatchObject({ online_url: null, my_registration: null });
  });

  it("drafts are for admins only; admins see the online link; past and all order newest first", async () => {
    const draft = (await service<{ id: string }>(
      `insert into events (title, starts_at, ends_at, status, online_url) values ('{"en":"Draft"}', now() + interval '3 days', now() + interval '3 days 1 hour', 'draft', 'https://meet.example/x') returning id`,
    )).rows[0].id;
    expect(await repo.getEvent(draft)).toBeNull();
    expect((await repo.listEvents({ when: "all", includeDrafts: true })).some((x) => x.id === draft)).toBe(false);
    asAdmin();
    expect(await repo.getEvent(draft)).toMatchObject({ status: "draft", online_url: "https://meet.example/x" });
    expect((await repo.listEvents({ when: "upcoming" })).some((x) => x.id === draft)).toBe(false);
    expect((await repo.listEvents({ when: "upcoming", includeDrafts: true })).some((x) => x.id === draft)).toBe(true);
    const past = await repo.listEvents({ when: "past" });
    expect(past.length).toBeGreaterThan(0);
    expect(past.map((x) => x.starts_at)).toEqual([...past.map((x) => x.starts_at)].sort().reverse());
    expect(await repo.getEvent("not-a-uuid")).toBeNull();
    await service("delete from events where id = $1", [draft]);
  });
});

describe("audit, delivery log, templates, analytics", () => {
  it("audit writes as the admin; listAudit pages newest first with the actor's name and filters by action", async () => {
    asAdmin();
    await repo.audit("notify.test", { template: "application_approved" });
    const [first] = await repo.listAudit({ limit: 1 });
    expect(first).toMatchObject({ action: "notify.test", actor: DEMO_ADMIN_ID, actor_name: "نبيل حدّاد", detail: { template: "application_approved" } });
    expect(typeof first.id).toBe("number");
    const page = await repo.listAudit({ before: first.id, limit: 5 });
    expect(page.every((r) => r.id < first.id)).toBe(true);
    expect((await repo.listAudit({ action: "notify.test" })).every((r) => r.action === "notify.test")).toBe(true);
    signIn(DEMO_MEMBER_ID);
    expect(await repo.listAudit()).toEqual([]);
    await expect(repo.audit("notify.test")).rejects.toMatchObject({ code: "42501" });
  });

  it("listMessageLog filters and pages the seeded delivery log", async () => {
    asAdmin();
    const all = await repo.listMessageLog();
    expect(all.length).toBeGreaterThanOrEqual(6);
    expect([...new Set(all.map((r) => r.status))]).toEqual(expect.arrayContaining(["sent", "simulated", "failed"]));
    expect((await repo.listMessageLog({ status: "failed" })).every((r) => r.status === "failed")).toBe(true);
    expect((await repo.listMessageLog({ channel: "whatsapp" })).every((r) => r.channel === "whatsapp")).toBe(true);
    expect((await repo.listMessageLog({ template: "application_approved" })).every((r) => r.template === "application_approved")).toBe(true);
    const older = await repo.listMessageLog({ before: all[0].created_at, limit: 2 });
    expect(older.length).toBeLessThanOrEqual(2);
    expect(older.every((r) => r.created_at < all[0].created_at)).toBe(true);
    expect(all[0]).not.toHaveProperty("html");
    signIn(DEMO_MEMBER_ID);
    expect(await repo.listMessageLog()).toEqual([]);
  });

  it("template overrides save, list and reset with audit rows", async () => {
    asAdmin();
    const t = { key: "contact_reply", subject: { en: "Reply {name}" }, body: {}, whatsapp_template: { name: "x" }, email_enabled: false, whatsapp_enabled: false };
    await audited("template.save", () => repo.saveTemplateOverride(t));
    expect((await repo.listTemplateOverrides()).find((x) => x.key === "contact_reply")).toMatchObject({ ...t, updated_at: expect.stringMatching(/Z$/) });
    await audited("template.reset", () => repo.deleteTemplateOverride("contact_reply"));
    expect(await repo.listTemplateOverrides()).toEqual([]);
  });

  it("analyticsSummary counts views, paths, referrers, devices and the funnel for the last days", async () => {
    await service("delete from analytics_daily");
    const today = "(now() at time zone 'Asia/Jerusalem')::date";
    await service(
      `insert into analytics_daily (day, event, path, locale, referrer_host, device, views) values
         (${today}, 'page_view', '/', 'ar', '', 'mobile', 5),
         (${today}, 'page_view', '/about', 'en', 'google.com', 'desktop', 2),
         (${today} - 1, 'page_view', '/', 'he', 'google.com', 'desktop', 1),
         (${today} - 40, 'page_view', '/', 'ar', '', 'desktop', 100),
         (${today}, 'application_started', '/application', 'ar', '', 'mobile', 4),
         (${today}, 'application_step2', '/application', 'ar', '', 'mobile', 3),
         (${today}, 'application_step3', '/application', 'ar', '', 'mobile', 2),
         (${today}, 'application_submitted', '/application', 'ar', '', 'desktop', 1)`,
    );
    asAdmin();
    const s = await repo.analyticsSummary(30);
    expect(s.days).toBe(30);
    expect(s.views).toBe(8);
    expect(s.byDay).toHaveLength(30);
    expect(s.byDay.at(-1)?.views).toBe(7);
    expect(s.byDay.at(-2)?.views).toBe(1);
    expect(s.topPaths[0]).toEqual({ path: "/", views: 6 });
    expect(s.referrers).toEqual([{ host: "google.com", views: 3 }]);
    expect(s.devices).toEqual({ mobile: 5, desktop: 3 });
    expect(s.funnel).toEqual({ started: 4, step2: 3, step3: 2, submitted: 1 });
    signIn(DEMO_MEMBER_ID);
    expect((await repo.analyticsSummary(30)).views).toBe(0);
    await service("delete from analytics_daily");
  });
});
