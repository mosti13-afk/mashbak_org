import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { publicCancelledEvent } from "@/lib/data/pg/public-events";
import { closePools } from "@/server/db";
import { service } from "./helpers";

// Review 16 Nov 2026, SEO-12: a cancelled event keeps its public page; an event of a closed group stays hidden, a draft
// is never shown, and the online link never leaves the database.
const made: string[] = [];
async function event(status: string, programId: string | null = null): Promise<string> {
  const id = (await service<{ id: string }>(
    `insert into events (title, starts_at, ends_at, status, is_online, online_url, program_id)
     values ('{"ar":"لقاء","en":"Meetup","he":"מפגש"}', now() + interval '2 days', now() + interval '2 days 2 hours', $1, true, 'https://meet.example/secret', $2)
     returning id`,
    [status, programId],
  )).rows[0].id;
  made.push(id);
  return id;
}
afterAll(async () => {
  await service("delete from events where id = any($1)", [made]);
  await closePools();
});

describe("publicCancelledEvent (SEO-12)", () => {
  it("returns a cancelled public event without its online link or counts", async () => {
    const id = await event("cancelled");
    const e = await publicCancelledEvent(id);
    expect(e).toMatchObject({ id, status: "cancelled", online_url: null, registered_count: 0, my_registration: null });
    expect(typeof e?.starts_at).toBe("string");
  });

  it("returns nothing for a published event, a draft, an unknown or malformed id", async () => {
    expect(await publicCancelledEvent(await event("published"))).toBeNull();
    expect(await publicCancelledEvent(await event("draft"))).toBeNull();
    expect(await publicCancelledEvent(randomUUID())).toBeNull();
    expect(await publicCancelledEvent("not-a-uuid")).toBeNull();
  });

  it("keeps a closed group's cancelled event hidden", async () => {
    const slug = `pe-${randomUUID().slice(0, 8)}`;
    const program = (await service<{ id: string }>(
      `insert into programs (slug, title, summary, is_group, group_closed) values ($1, '{"en":"Closed"}', '{"en":"s"}', true, true) returning id`,
      [slug],
    )).rows[0].id;
    try {
      expect(await publicCancelledEvent(await event("cancelled", program))).toBeNull();
    } finally {
      await service("delete from events where program_id = $1", [program]);
      await service("delete from programs where id = $1", [program]);
    }
  });
});
