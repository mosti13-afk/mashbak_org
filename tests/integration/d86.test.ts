import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { closePools } from "@/server/db";
import { enqueueCampaign, listCampaigns } from "@/server/notify/campaign";
import { audienceOptions, resolveAudience } from "@/server/notify/campaign-audience";
import { resetTemplateCache, templateCatalog } from "@/server/notify/meta-templates";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

// PLAN D86: the WhatsApp send page. Member audiences reach active members with a phone and WhatsApp on (the others
// are counted as skipped), event subsets follow the registration and the RSVP, the template list is read from the
// Graph API (fake fetch) with a fallback, and the history counts who wrote back.
const H = 3_600_000;
let started: Date;
let n = 0;
const phone = () => `+97253${String(Date.now()).slice(-5)}${String(++n).padStart(2, "0")}`;

beforeAll(async () => {
  started = await dbNow();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetTemplateCache();
});
afterAll(async () => {
  await service("delete from message_log where template = 'wa_campaign' and created_at >= $1", [started]);
  await cleanupSince(started);
  await closePools();
});

async function member(name: string, opts: { phone?: string | null; wa?: boolean } = {}) {
  const id = await makeMember({ name, phone: opts.phone === undefined ? phone() : opts.phone });
  if (opts.wa === false) await service("update profiles set notify_whatsapp = false where id = $1", [id]);
  return id;
}

describe("member audiences", () => {
  it("reaches an event's people by subset and counts those without a phone or WhatsApp as skipped", async () => {
    const ev = (await service<{ id: string }>(
      `insert into events (title, starts_at, ends_at, status) values ('{"ar":"لقاء"}', $1, $2, 'published') returning id`,
      [new Date(Date.now() - 5 * H), new Date(Date.now() - 3 * H)],
    )).rows[0].id;
    const came = await member("رنا حداد");
    const confirmedNoShow = await member("عمر خوري");
    const off = await member("سلمى", { wa: false });
    const noPhone = await member("هادي", { phone: null });
    const reg = (m: string, status: string, rsvp: string | null = null) =>
      service("insert into registrations (event_id, member_id, status, rsvp) values ($1, $2, $3, $4)", [ev, m, status, rsvp]);
    await reg(came, "attended");
    await reg(confirmedNoShow, "registered", "confirmed");
    await reg(off, "registered");
    await reg(noPhone, "registered");

    const seats = await resolveAudience({ kind: "event", id: ev, subset: "seats" }, "ar");
    expect(seats.rows.map((r) => r.name).sort()).toEqual(["رنا", "عمر"]);
    expect(seats.skipped).toBe(2);
    expect(seats.rows[0].memberId).toBeTruthy();
    expect((await resolveAudience({ kind: "event", id: ev, subset: "attended" }, "ar")).rows.map((r) => r.memberId)).toEqual([came]);
    expect((await resolveAudience({ kind: "event", id: ev, subset: "noshow" }, "ar")).rows.map((r) => r.memberId)).toEqual([confirmedNoShow]);
    expect((await resolveAudience({ kind: "event", id: ev, subset: "confirmed" }, "ar")).rows.map((r) => r.memberId)).toEqual([confirmedNoShow]);
    expect((await resolveAudience({ kind: "event", id: ev, subset: "unanswered" }, "ar")).skipped).toBe(2);

    const opts = await audienceOptions("ar");
    // The list holds the 40 latest published events; a full test database can push this one out
    const listed = opts.events.find((e) => e.id === ev);
    if (listed) expect(listed).toMatchObject({ title: "لقاء", ended: true, seats: 4 });
    else expect(opts.events).toHaveLength(40);
    expect(opts.members.some((m) => m.id === came)).toBe(true);
    expect(opts.members.some((m) => m.id === off || m.id === noPhone)).toBe(false);
  });

  it("reaches picked members and a group's members who chose community news on WhatsApp", async () => {
    const a = await member("Lina Saleh");
    await service(`update profiles set notify_prefs = jsonb_build_object('news', jsonb_build_object('email', true, 'whatsapp', true, 'sms', false)) where id = $1`, [a]);
    const quiet = await member("Nour"); // news on WhatsApp is off by default
    expect((await resolveAudience({ kind: "pick", ids: [quiet] }, "ar")).skipped).toBe(1);
    const b = await member("Sami", { wa: false });
    const picked = await resolveAudience({ kind: "pick", ids: [a, b] }, "en");
    expect(picked).toMatchObject({ rows: [{ name: "Lina", memberId: a }], skipped: 1 });
    const g = (await service<{ id: string }>(
      `insert into programs (slug, title, is_group) values ($1, '{"ar":"نادي"}', true) returning id`, [`g-${randomUUID()}`],
    )).rows[0].id;
    await service("insert into group_members (program_id, member_id) values ($1, $2), ($1, $3)", [g, a, b]);
    expect(await resolveAudience({ kind: "group", id: g }, "ar")).toMatchObject({ rows: [{ memberId: a }], skipped: 1 });
    await service("delete from programs where id = $1", [g]);
  });
});

describe("template list", () => {
  it("reads every page from the Graph API with the token, and falls back to typing when Meta fails", async () => {
    vi.stubEnv("WHATSAPP_TOKEN", "fake-token");
    vi.stubEnv("WHATSAPP_WABA_ID", "2115618739265289");
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      urls.push(url);
      expect((init.headers as Record<string, string>).authorization).toBe("Bearer fake-token");
      return url.includes("after=")
        ? Response.json({ data: [{ name: "b_two", language: "en", status: "APPROVED", components: [{ type: "BODY", text: "Hi {{1}}" }] }] })
        : Response.json({
          data: [{ name: "a_one", language: "ar", status: "APPROVED", components: [{ type: "HEADER", format: "IMAGE" }, { type: "BODY", text: "مرحبًا" }] }],
          paging: { next: "https://graph.facebook.com/v27.0/2115618739265289/message_templates?after=x" },
        });
    }));
    const c = await templateCatalog();
    expect(c.source).toBe("meta");
    expect(c.templates.map((t) => t.name)).toEqual(["a_one", "b_two"]);
    expect(urls[0]).toContain("/2115618739265289/message_templates?");
    expect(urls).toHaveLength(2);

    resetTemplateCache();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { message: "no" } }, { status: 403 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await templateCatalog()).toMatchObject({ source: "none", error: true });
  });

  it("Refresh replaces the whole list, and a failed refresh keeps the old list but says so (25 Nov 2026)", async () => {
    vi.stubEnv("WHATSAPP_TOKEN", "fake-token");
    vi.stubEnv("WHATSAPP_WABA_ID", "1128909846160343");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const tpl = (name: string) => ({ name, language: "ar", status: "APPROVED", category: "MARKETING", components: [{ type: "BODY", text: "مرحبًا {{1}}" }] });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: [tpl("old_one")] })));
    const first = await templateCatalog();
    expect(first).toMatchObject({ source: "meta", waba: "1128909846160343", error: false });
    expect(first.stale).toBeUndefined();
    expect(first.readAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // A template approved since: the cached list stays for five minutes, Refresh (fresh) reads Meta again
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: [tpl("mashbak_member_welcome"), tpl("old_one")] })));
    expect((await templateCatalog()).templates.map((t) => t.name)).toEqual(["old_one"]);
    expect((await templateCatalog({ fresh: true })).templates.map((t) => t.name)).toEqual(["mashbak_member_welcome", "old_one"]);

    // Meta fails on Refresh: the last list comes back, marked stale with an error, never silently
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: { message: "no" } }, { status: 500 })));
    const failed = await templateCatalog({ fresh: true });
    expect(failed).toMatchObject({ source: "meta", error: true, stale: true });
    expect(failed.templates.map((t) => t.name)).toEqual(["mashbak_member_welcome", "old_one"]);
  });

  it("uses sample templates outside production without a WhatsApp account id", async () => {
    vi.stubEnv("WHATSAPP_WABA_ID", "");
    expect((await templateCatalog()).source).toBe("demo");
  });
});

describe("history", () => {
  it("counts the recipients who wrote back after their message", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const [p1, p2] = [phone(), phone()];
    const input = { template: "mashbak_hello", lang: "ar", image: null, params: [{ kind: "name" as const }] };
    const id = randomUUID();
    await enqueueCampaign(id, input, [{ phone: p1, name: "أ" }, { phone: p2, name: "ب" }], await member("Admin"), "members");
    await service("insert into wa_messages (phone, direction, kind, body, created_at) values ($1, 'in', 'text', 'شكرًا', now() + interval '1 minute'), ($1, 'in', 'text', 'مرة ثانية', now() + interval '2 minutes')", [p1]);
    const row = (await listCampaigns(5)).find((r) => r.batch === `campaign:${id}`);
    expect(row).toMatchObject({ total: 2, replies: 1, template: "mashbak_hello" });
    await service("delete from wa_messages where phone = $1", [p1]);
  });
});
