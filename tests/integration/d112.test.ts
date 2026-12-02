import { afterAll, describe, expect, it, vi } from "vitest";

// PLAN D112 (live notifications): /api/live answers the signed-in member with the number for the bell (unread
// notifications plus requests waiting for an answer) and the newest unread notification in the asked language; nobody
// else gets an answer, and one member never sees another's.
const h = vi.hoisted(() => ({ viewer: null as null | { id: string; role: string; status: string; locale: string } }));
vi.mock("@/lib/session", () => ({
  getViewer: vi.fn(async () => h.viewer),
  requireMember: vi.fn(async () => h.viewer),
  requireAdmin: vi.fn(async () => h.viewer),
}));

import { GET } from "@/app/api/live/route";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

const ask = (l = "ar") => GET(new Request(`http://localhost/api/live?l=${l}`));
const notice = (member: string, ar: string, en: string, at: string) =>
  service("insert into notifications (member_id, kind, title, body, link, created_at) values ($1, 'test', $2::jsonb, '{}'::jsonb, null, $3)", [member, JSON.stringify({ ar, en }), at]);

afterAll(async () => {
  await closePools();
});

describe("/api/live (D112)", () => {
  it("refuses a signed-out caller, a suspended member and one whose application is still pending, and is never cached", async () => {
    h.viewer = null;
    const out = await ask();
    expect(out.status).toBe(401);
    expect(out.headers.get("cache-control")).toBe("no-store");
    for (const status of ["suspended", "pending"] as const) {
      const id = await makeMember({ status });
      h.viewer = { id, role: "member", status, locale: "ar" };
      expect((await ask()).status, status).toBe(401);
    }
  });

  it("answers the member with their own count and newest unread notification, in the asked language", async () => {
    const me = await makeMember();
    const other = await makeMember();
    h.viewer = { id: me, role: "member", status: "active", locale: "ar" };
    expect(await (await ask()).json()).toEqual({ badge: 0, latest: null });

    await notice(me, "قديم", "Old", "2026-12-01T08:00:00Z");
    await notice(me, "طلب تشبيك جديد", "New chat request", "2026-12-02T08:00:00Z");
    await notice(other, "لغيري", "Someone else's", "2026-12-02T09:00:00Z");
    // A request waiting for the member's answer counts on the bell too
    await service("insert into connections (requester_id, recipient_id, status, message) values ($1, $2, 'pending', 'hello')", [other, me]);

    const ar = await (await ask("ar")).json();
    expect(ar.badge).toBe(3);
    expect(ar.latest.title).toBe("طلب تشبيك جديد");
    expect((await (await ask("en")).json()).latest.title).toBe("New chat request");
    // A language the notification was not written in falls back; an unknown one reads as the member's own
    expect((await (await ask("xx")).json()).latest.title).toBe("طلب تشبيك جديد");

    expect(ar.latest.at).toBe("2026-12-02T08:00:00.000Z"); // the page compares times to tell new from old

    await service("update notifications set read_at = now() where member_id = $1", [me]);
    expect(await (await ask()).json()).toEqual({ badge: 1, latest: null });
  });
});
