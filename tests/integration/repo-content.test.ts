import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { DEMO_ADMIN_ID, DEMO_MEMBER_ID } from "@/server/seed/demo";
import dropdownsJson from "@/server/seed/data/form-dropdown-options.json";
import settingsJson from "@/server/seed/data/site-settings-and-about-sections.json";
import { makeMember, service } from "./helpers";

// The M1 repo slice against the seed (docs/plans/M1.md task B2.7): same filters, ordering and shapes as the
// reference lib/data/supabase.ts. getViewer is mocked; RLS still decides what each viewer gets.
const viewer = vi.mocked(getViewer);
const signIn = (id: string | null) => viewer.mockResolvedValue(id ? ({ id } as Profile) : null);
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

beforeEach(() => {
  viewer.mockReset();
  signIn(null);
});
afterAll(closePools);

describe("content (anonymous, no cookies)", () => {
  it("getSettings returns every settings key with the seeded values and reads no session", async () => {
    const s = await repo.getSettings();
    expect(Object.keys(s).sort()).toEqual(Object.keys(settingsJson).sort());
    expect(s.HERO_SECTION.statsNumber.en).toBe("+500");
    expect(s.HERO_SECTION.statsAvatars.slice(0, 2)).toEqual(["/media/members/mohammad-sleiman.jpg", "/media/testimonials/rula-abu-zalam.jpg"]);
    expect(s.CONTACT_REQUEST_COOLDOWN_DAYS).toBe(7);
    expect(viewer).not.toHaveBeenCalled();
  });

  it("getSettings prefers the database value over the built-in default", async () => {
    await service("update site_settings set value = '9' where key = 'CONTACT_REQUEST_COOLDOWN_DAYS'");
    try {
      expect((await repo.getSettings()).CONTACT_REQUEST_COOLDOWN_DAYS).toBe(9);
    } finally {
      await service("update site_settings set value = '7' where key = 'CONTACT_REQUEST_COOLDOWN_DAYS'");
    }
  });

  it("listPrograms gives the 10 active programs by sort order, in the reference shape", async () => {
    const programs = await repo.listPrograms();
    expect(programs.map((p) => p.sort_order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(programs[0]).toMatchObject({ slug: "career-boost", sessions_count: 6, color: "#0b486d", icon: "network", is_active: true, icon_url: "/media/programs/career-boost-icon.png" });
    expect(programs[0].title.ar).toBeTruthy();
    expect(programs[0].target_audience).toHaveLength(2);
    expect(viewer).not.toHaveBeenCalled();
  });

  it("listPrograms({ all }) uses the viewer: admins also get inactive programs", async () => {
    const id = (await service<{ id: string }>("insert into programs (slug, title, is_active, sort_order) values ('repo-test-inactive', '{\"en\":\"Hidden\"}', false, 99) returning id")).rows[0].id;
    try {
      signIn(DEMO_ADMIN_ID);
      expect((await repo.listPrograms({ all: true })).map((p) => p.slug)).toContain("repo-test-inactive");
      signIn(DEMO_MEMBER_ID);
      expect((await repo.listPrograms({ all: true })).map((p) => p.slug)).not.toContain("repo-test-inactive");
      expect(await repo.getProgram("repo-test-inactive")).toBeNull();
    } finally {
      await service("delete from programs where id = $1", [id]);
    }
  });

  it("getProgram finds an active program by slug", async () => {
    expect((await repo.getProgram("ceo-session"))?.slug).toBe("ceo-session");
    expect(await repo.getProgram("no-such-program")).toBeNull();
  });

  it("shows the built-in programs while no program is visible (reference fallback)", async () => {
    await service("update programs set is_active = false");
    try {
      const programs = await repo.listPrograms();
      expect(programs).toHaveLength(10);
      expect(programs[0].icon_url).toBe("/media/programs/career-boost-icon.png");
      expect((await repo.getProgram("workshop"))?.slug).toBe("workshop");
    } finally {
      await service("update programs set is_active = true");
    }
  });

  it("listFaqs and listReviews follow sort order", async () => {
    const faqs = await repo.listFaqs();
    expect(faqs.map((f) => f.sort_order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(faqs[2].answer.en).toMatch(/two steps/);
    const reviews = await repo.listReviews();
    expect(reviews).toHaveLength(6);
    expect(reviews[0]).toMatchObject({ organization: "Altshuler Shaham", photo_url: "/media/testimonials/rula-abu-zalam.jpg" });
    expect(reviews[0].created_at).toMatch(ISO);
  });

  it("listDropdowns gives active approved options to visitors, ordered by list then sort order", async () => {
    const options = await repo.listDropdowns();
    expect(options).toHaveLength(dropdownsJson.filter((d) => d.is_active).length);
    expect(options.every((o) => typeof o.id === "number" && o.id > 0 && o.is_active && o.status === "approved")).toBe(true);
    // each list is contiguous and in sort order (the order of the lists themselves follows the database collation)
    const changes = options.filter((o, i) => i > 0 && o.type !== options[i - 1].type).length;
    expect(changes).toBe(new Set(options.map((o) => o.type)).size - 1);
    expect(options.every((o, i) => i === 0 || o.type !== options[i - 1].type || o.sort_order >= options[i - 1].sort_order)).toBe(true);
    expect(options.filter((o) => o.type === "REFERRAL_SOURCE").map((o) => o.label.en)).toEqual(["A Mashbak member", "Social media", "An event", "Co-Impact", "Other"]);
  });

  it("platformStats counts like the database", async () => {
    const stats = await repo.platformStats();
    const members = (await service<{ n: number }>("select count(*)::int as n from profiles where status = 'active'")).rows[0].n;
    const jobsOpen = (await service<{ n: number }>("select count(*)::int as n from jobs where is_open and not archived and expires_at > now()")).rows[0].n;
    expect(jobsOpen).toBeGreaterThanOrEqual(11); // the demo seed's open jobs, plus any an earlier test file left
    expect(stats).toMatchObject({ members, programs: 10, connections: expect.any(Number), jobs_open: jobsOpen, companies: expect.any(Number) });
  });
});

describe("member reads (the viewer, RLS)", () => {
  // M3 decision 1: the full profile row is visible only to its owner and admins (other members read member_profiles).
  it("getProfile: own profile, admins see others, members and visitors see no one else", async () => {
    signIn(DEMO_MEMBER_ID);
    const me = await repo.getProfile(DEMO_MEMBER_ID);
    expect(me).toMatchObject({ id: DEMO_MEMBER_ID, full_name_en: "Yousef Nassar", status: "active", avatar_url: "/media/members/m5.jpg", career_goals: ["دور إداري", "Data Platform"] });
    expect(me?.created_at).toMatch(ISO);
    expect(me).not.toHaveProperty("session_version");
    expect(await repo.getProfile(DEMO_ADMIN_ID)).toBeNull();
    signIn(DEMO_ADMIN_ID);
    expect((await repo.getProfile(DEMO_MEMBER_ID))?.full_name_en).toBe("Yousef Nassar");
    signIn(null);
    expect(await repo.getProfile(DEMO_MEMBER_ID)).toBeNull();
  });

  it("getProfile returns date columns as YYYY-MM-DD, like the reference", async () => {
    const id = await makeMember();
    await service("update profiles set date_of_birth = '1990-01-01' where id = $1", [id]);
    signIn(id);
    expect((await repo.getProfile(id))?.date_of_birth).toBe("1990-01-01");
  });

  it("listNotifications and unreadCount: newest first, own only", async () => {
    signIn(DEMO_MEMBER_ID);
    const list = await repo.listNotifications(DEMO_MEMBER_ID);
    // M3 decision 8: the demo notifications use the template keys as kind, as the hooks write them.
    expect(list).toHaveLength(6);
    expect(list.map((n) => n.kind).sort()).toEqual([
      "connection_accepted", "connection_request", "event_registered", "event_reminder", "job_application", "job_application_update",
    ]);
    expect(list.map((n) => n.created_at)).toEqual([...list.map((n) => n.created_at)].sort().reverse());
    expect(list[5]).toMatchObject({ kind: "connection_accepted", title: { en: "Lina Mansour accepted your chat request" } });
    expect(await repo.unreadCount(DEMO_MEMBER_ID)).toBe(4);
    const other = await makeMember();
    signIn(other);
    expect(await repo.listNotifications(DEMO_MEMBER_ID)).toEqual([]);
    expect(await repo.unreadCount(DEMO_MEMBER_ID)).toBe(0);
  });
});

describe("admin reads (the viewer, RLS)", () => {
  it("adminStats counts everything for an admin, and only what RLS shows to a member", async () => {
    signIn(DEMO_ADMIN_ID);
    const stats = await repo.adminStats();
    const expected = (
      await service(
        `select (select count(*) from profiles where status = 'active')::int as members,
                (select count(*) from applications where status = 'pending')::int as pending,
                (select count(*) from events where status = 'published' and starts_at > now())::int as events,
                (select count(*) from jobs where is_open)::int as jobs,
                (select count(*) from connections where status = 'accepted')::int as connections,
                (select count(*) from referral_requests)::int as referrals`,
      )
    ).rows[0];
    expect(stats).toEqual(expected);
    expect(stats.pending).toBeGreaterThanOrEqual(2);
    signIn(DEMO_MEMBER_ID);
    expect((await repo.adminStats()).pending).toBe(0);
  });

  it("listMessages: admins read contact messages, newest first; members get none", async () => {
    signIn(DEMO_ADMIN_ID);
    const messages = await repo.listMessages();
    expect(messages.find((m) => m.name === "Dana Levi")).toMatchObject({ email: "dana.levi@mashbak.test", subject: "Partnership", replied_at: null });
    expect(messages[0].created_at).toMatch(ISO);
    signIn(DEMO_MEMBER_ID);
    expect(await repo.listMessages()).toEqual([]);
  });
});

describe("every method is ported (M4)", () => {
  it("the asks methods that rejected with NotPortedError until M4 now answer", async () => {
    signIn(DEMO_MEMBER_ID);
    expect(Array.isArray(await repo.listAsks({ viewerId: DEMO_MEMBER_ID }))).toBe(true);
    expect(await repo.getAsk("x", DEMO_MEMBER_ID)).toBeNull();
    expect(Object.values(repo).every((m) => typeof m === "function")).toBe(true);
  });
});
