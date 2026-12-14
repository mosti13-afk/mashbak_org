import companiesSeed from "@/server/seed/data/companies-seed.json";
import { afterAll, describe, expect, it } from "vitest";
import { DEFAULT_PREFS } from "@/lib/notify/prefs";
import { closePools } from "@/server/db";
import { DEMO_ADMIN_EMAIL, DEMO_MEMBER_EMAIL } from "@/server/seed/demo-accounts";
import { demoId, DEMO_ADMIN_ID, DEMO_MEMBER_ID } from "@/server/seed/demo";
import dropdowns from "@/server/seed/data/form-dropdown-options.json";
import prefs from "@/server/seed/data/notification-preferences.json";
import settings from "@/server/seed/data/site-settings-and-about-sections.json";
import templates from "@/server/notify/templates.json";
import { seed } from "../../scripts/db";
import { service } from "./helpers";

// Seeds (docs/plans/M1.md task B2.4; Q23 hero 500+, Q29 a three-step FAQ, Q29 b REFERRAL_SOURCE).
const count = async (table: string, where = "true") => (await service<{ n: number }>(`select count(*)::int as n from ${table} where ${where}`)).rows[0].n;

afterAll(closePools);

describe("content seed", () => {
  it("installs programs, FAQs, testimonials, companies, dropdown lists and every settings key", async () => {
    expect(await count("programs")).toBe(10);
    expect(await count("faqs")).toBe(13);
    expect(await count("member_reviews")).toBe(6);
    // counted by the seed's own slugs: other test files add companies of their own while this one runs
    expect((await service("select 1 from companies where slug = any($1)", [companiesSeed.defaultCompanies.map((c) => c.slug)])).rowCount).toBe(388); // 388 with Milotal (14 Dec 2026); 387 with 122 large employers (15 Nov 2026, D80); 265 after 127 unplaced companies left (15 Nov 2026, D73); 392 with Alpha Omega (15 Nov 2026, D67); 391 with the list of 14 Nov 2026 (D65: 310 more, 66 Co-Impact partners); 81 with the 46 companies outside high-tech (13 Nov 2026); 35 before; 36 until 12 Nov 2026: Elbit is not listed (lib/blocked-companies.ts)
    expect(await count("dropdown_options")).toBe(318);
    expect(dropdowns.length).toBe(318); // 318 from the handoff + 5 REFERRAL_SOURCE, less the test organisation zz_test_org (28 Nov 2026), less four Egyptian cities (D116)
    const keys = (await service<{ key: string }>("select key from site_settings order by key")).rows.map((r) => r.key);
    expect(keys).toEqual(Object.keys(settings).sort());
  });

  it("a second run inserts nothing", async () => {
    const counts = await seed("content");
    expect(Object.values(counts).every((n) => n === 0), JSON.stringify(counts)).toBe(true);
  });

  // The join form has two steps since 10 Nov 2026 (work and experience, then basic details); the FAQ went on saying
  // three (Q29 a) until the review of the live pages on 15 Nov (PLAN D72, row L1)
  it("the FAQ 'How do I apply?' describes the two steps of the join form in ar, en and he", async () => {
    const r = await service<{ answer: Record<string, string> }>("select answer from faqs where question->>'en' = 'How do I apply?'");
    expect(r.rows[0].answer.en).toMatch(/two steps/);
    expect(r.rows[0].answer.ar).toMatch(/من خطوتين/);
    expect(r.rows[0].answer.he).toMatch(/בשני שלבים/);
    expect(JSON.stringify(r.rows[0].answer)).not.toMatch(/three steps|ثلاث مراحل|שלושה שלבים/);
  });

  it("the hero says +500 members and About says more than 500 (Q23)", async () => {
    const hero = (await service<{ value: { statsNumber: Record<string, string> } }>("select value from site_settings where key = 'HERO_SECTION'")).rows[0].value;
    expect(hero.statsNumber).toEqual({ ar: "+500", en: "+500", he: "+500" });
    const all = (await service<{ v: string }>("select string_agg(value::text, ' ') as v from site_settings")).rows[0].v;
    expect(all).not.toMatch(/450/);
    expect(all).toMatch(/more than 500 Arab professionals/);
  });

  it("adds the admin-editable HERO_FACTS key: 500+ members, 300+ companies, since 2017 (decision 13, Q23)", async () => {
    expect(Object.keys(settings)).toHaveLength(30); // 28 from M1 plus HERO_FACTS and COMING_EVENT (D101)
    const facts = (await service<{ value: { members: Record<string, string>; companies: Record<string, string>; since: string } }>(
      "select value from site_settings where key = 'HERO_FACTS'",
    )).rows[0].value;
    expect(facts.members.ar).toBe("+500");
    expect(facts.companies.ar).toBe("+300");
    expect(facts).toEqual({ members: { ar: "+500", en: "+500", he: "+500" }, companies: { ar: "+300", en: "+300", he: "+300" }, since: "2017" });
  });

  it("adds the REFERRAL_SOURCE list with labels in three languages (Q29 b)", async () => {
    const r = await service<{ key: string; label: Record<string, string>; is_active: boolean }>(
      "select key, label, is_active from dropdown_options where type = 'REFERRAL_SOURCE' order by sort_order",
    );
    expect(r.rows.map((x) => x.key)).toEqual(["member", "social", "event", "co_impact", "other"]);
    for (const row of r.rows) {
      expect(row.is_active).toBe(true);
      expect(Object.keys(row.label).sort()).toEqual(["ar", "en", "he"]);
    }
  });

  it("serves handoff media from /media", async () => {
    const programs = await service<{ icon_url: string; image_url: string }>("select icon_url, image_url from programs");
    for (const p of programs.rows) {
      expect(p.icon_url).toMatch(/^\/media\/programs\/[a-z-]+-icon\.png$/);
      expect(p.image_url).toMatch(/^\/media\/programs\/[a-z-]+-image\.png$/);
    }
    const photos = await service<{ photo_url: string }>("select photo_url from member_reviews");
    for (const r of photos.rows) expect(r.photo_url).toMatch(/^\/media\/testimonials\/[a-z-]+\.jpg$/);
    const all = (await service<{ v: string }>("select string_agg(value::text, ' ') as v from site_settings")).rows[0].v;
    expect(all).not.toMatch(/04-media/);
  });

  it("notification-preferences.json matches the defaults in code", () => {
    expect(prefs.defaults).toEqual(DEFAULT_PREFS);
  });
});

describe("demo seed", () => {
  it("creates the demo accounts with users rows and @mashbak.test emails", async () => {
    const r = await service<{ id: string; email: string; role: string; status: string }>(
      "select u.id, u.email::text as email, p.role, p.status from users u join profiles p on p.id = u.id where u.email in ($1, $2) order by u.email",
      [DEMO_ADMIN_EMAIL, DEMO_MEMBER_EMAIL],
    );
    expect(r.rows).toEqual([
      { id: DEMO_ADMIN_ID, email: DEMO_ADMIN_EMAIL, role: "admin", status: "active" },
      { id: DEMO_MEMBER_ID, email: DEMO_MEMBER_EMAIL, role: "member", status: "active" },
    ]);
    const demoPeople = await service<{ email: string }>("select email from profiles where id in (select id from users where email like '%@mashbak.test')");
    expect(demoPeople.rows.length).toBeGreaterThanOrEqual(15);
    expect(await count("applications", "lower(email) not like '%@mashbak.test'")).toBe(0);
    expect(await count("contact_messages", "lower(email) not like '%@mashbak.test'")).toBe(0);
  });

  it("links members and jobs to companies, and keeps the demo notifications only", async () => {
    expect(await count("profiles p join companies c on c.id = p.company_id", `p.id = '${DEMO_MEMBER_ID}' and c.slug = 'check-point'`)).toBe(1);
    expect(await count("jobs", "source = 'careers' and company_id is null")).toBe(0);
    expect(await count("company_follows", `member_id = '${DEMO_MEMBER_ID}'`)).toBe(2);
    expect(await count("notifications", `member_id = '${DEMO_MEMBER_ID}'`)).toBe(6);
    // demo people only (test members from helpers.makeMember have t-...@mashbak.test emails)
    expect(await count("notifications", `member_id <> '${DEMO_MEMBER_ID}' and member_id in (select id from profiles where email like '%@mashbak.test' and email not like 't-%')`)).toBe(0);
    // M3 decision 8: no SQL notification triggers (the seed no longer toggles them).
    expect(await count("pg_trigger", "tgname in ('connections_notify', 'referrals_notify', 'ask_reply_notify')")).toBe(0);
  });

  // docs/plans/M3.md task B3 and decision 8.
  it("no notification has a kind outside the template keys, and demo notifications link to existing routes", async () => {
    // the seeded rows (admin broadcasts from other test files use kind "system", M2 addNotifications)
    const seeded = ["n1", "n2", "n3", "n4", "n5", "n6"].map(demoId);
    const kinds = (await service<{ kind: string }>("select distinct kind from notifications where id = any($1)", [seeded])).rows.map((r) => r.kind);
    expect(kinds).toHaveLength(6);
    for (const k of kinds) expect(Object.keys(templates), k).toContain(k);
    const links = (await service<{ link: string }>("select link from notifications where id = any($1)", [seeded])).rows.map((r) => r.link);
    for (const l of links) expect(l).toMatch(/^\/app\/(activity|connections|requests|members\/[0-9a-f-]{36}|jobs\/[0-9a-f-]{36}|events\/[0-9a-f-]{36})$/);
  });

  it("has M3 review data: one free seat, an online event, an attended past event, every insider signal, Needs you items", async () => {
    const small = (await service<{ capacity: number; n: number }>(
      "select e.capacity, (select count(*)::int from registrations r where r.event_id = e.id and r.status = 'registered') as n from events e where e.id = $1",
      [demoId("ev-demo-small-session")],
    )).rows[0];
    expect(small.capacity - small.n).toBe(1);
    expect((await service("select online_url from events where id = $1", [demoId("ev-demo-webinar")])).rows[0].online_url).toBe("https://example.com/mashbak-demo-webinar");
    expect(await count("registrations r join events e on e.id = r.event_id", `r.member_id = '${DEMO_MEMBER_ID}' and r.status = 'attended' and e.ends_at < now()`)).toBe(1);
    expect(await count("registrations", "checkin_code !~ '^[0-9a-f]{16}$'")).toBe(0);
    // insiderSignal (reference lib/insiders.ts): new without requests, busy with 3 or more pending, responsive at 70 %
    // or more of decided requests answered, steady otherwise.
    const signals = new Set<string>();
    for (const slug of ["amdocs", "nvidia"]) {
      const rows = (await service<{ pending: number; answered: number; total: number }>(
        `select count(*) filter (where r.status = 'pending')::int as pending,
                count(*) filter (where r.status in ('accepted', 'declined'))::int as answered, count(r.id)::int as total
           from profiles p join companies c on c.id = p.company_id left join referral_requests r on r.insider_id = p.id
          where c.slug = $1 and p.status = 'active' and p.open_to_referrals group by p.id`,
        [slug],
      )).rows;
      for (const i of rows) {
        const decided = i.total - i.pending;
        signals.add(i.total === 0 ? "new" : i.pending >= 3 ? "busy" : decided > 0 && i.answered / decided >= 0.7 ? "responsive" : "steady");
      }
    }
    expect([...signals].sort()).toEqual(["busy", "new", "responsive", "steady"]);
    expect(await count("referral_requests", `insider_id = '${DEMO_MEMBER_ID}' and status = 'pending'`)).toBe(1);
    expect(await count("connections", `recipient_id = '${DEMO_MEMBER_ID}' and status = 'pending'`)).toBe(1);
  });

  it("has M2 admin content: applications in every state, contact messages and a delivery log (task B3)", async () => {
    const apps = (await service<{ status: string; n: number }>(
      "select status, count(*)::int as n from applications where id = any($1) group by status order by status::text",
      [["app1", "app2", "app3", "app4", "app5"].map(demoId)],
    )).rows;
    expect(apps).toEqual([{ status: "approved", n: 1 }, { status: "pending", n: 3 }, { status: "rejected", n: 1 }]);
    expect(await count("applications", `id = '${demoId("app4")}' and referral_source = 'event' and status = 'pending'`)).toBe(1);
    expect(await count("applications", `id = '${demoId("app2")}' and not whatsapp_opt_in and status = 'pending'`)).toBe(1);
    const msgs = (await service<{ replied: boolean; locale: string }>("select replied_at is not null as replied, locale from contact_messages where id = any($1) order by locale",
      [["msg1", "msg2"].map(demoId)])).rows;
    expect(msgs).toEqual([{ replied: true, locale: "ar" }, { replied: false, locale: "en" }]);
    const log = (await service<{ status: string }>("select status from message_log where id = any($1)", [[1, 2, 3, 4, 5, 6].map((n) => demoId(`log${n}`))])).rows;
    expect(log).toHaveLength(6);
    expect(new Set(log.map((r) => r.status))).toEqual(new Set(["sent", "simulated", "failed"]));
  });

  it("a second run inserts nothing", async () => {
    const counts = await seed("demo");
    expect(Object.values(counts).every((n) => n === 0), JSON.stringify(counts)).toBe(true);
  });

  it("refuses to run in production", async () => {
    const saved = process.env.APP_ENV;
    process.env.APP_ENV = "production";
    try {
      await expect(seed("demo")).rejects.toThrow(/production/);
    } finally {
      process.env.APP_ENV = saved;
    }
  });
});
