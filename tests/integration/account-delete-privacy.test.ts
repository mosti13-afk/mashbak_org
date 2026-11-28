import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("@/lib/session", () => ({ getViewer: vi.fn() }));

import { repo } from "@/lib/data";
import { getViewer } from "@/lib/session";
import { closePools } from "@/server/db";
import { DEMO_ADMIN_ID } from "@/server/seed/demo";
import { makeMember, service } from "./helpers";

// Review 16 Nov 2026, SEC-03: deleting a member account also deletes their WhatsApp conversation, every application
// and contact message sent with their email, and the address and text of the messages sent to them.
afterAll(async () => { await closePools(); });

describe("deleteMemberAccount (SEC-03)", () => {
  it("leaves no WhatsApp message, application, contact message or message text of the member", async () => {
    const email = `del-${randomUUID().slice(0, 8)}@mashbak.test`;
    const phone = `+97250${Math.floor(1_000_000 + Math.random() * 8_999_999)}`;
    const m = await makeMember({ email, phone, name: "Leaving Member" });
    await service("update profiles set phone_verified_at = now() where id = $1", [m]); // a verified number of their own
    const other = await makeMember();
    await service("insert into wa_messages (phone, direction, body, member_id) values ($1, 'in', 'hello', $2), ($1, 'in', 'before the link', null)", [phone, m]);
    await service("insert into wa_messages (phone, direction, body, member_id) values ('+972509999999', 'in', 'someone else', $1)", [other]);
    for (const status of ["pending", "rejected", "approved"]) {
      await service(
        `insert into applications (full_name, email, phone, headline, years_experience, motivation, age_confirmed, status)
         values ('Leaving Member', $1, $2, 'Engineer', 5, 'Join', true, $3::application_status)`,
        [status === "pending" ? email.toUpperCase() : email, phone, status],
      );
    }
    await service("insert into contact_messages (name, email, message) values ('Leaving Member', $1, 'A question')", [email]);
    const log = (await service<{ id: string }>(
      "insert into message_log (channel, recipient, member_id, status, subject, body, html) values ('email', $1, $2, 'sent', 'Subject', 'Body', '<p>Body</p>') returning id",
      [email, m],
    )).rows[0].id;

    vi.mocked(getViewer).mockResolvedValue({ id: DEMO_ADMIN_ID } as Profile);
    await repo.deleteMemberAccount(m);

    expect((await service("select 1 from wa_messages where member_id = $1 or phone = $2", [m, phone])).rowCount).toBe(0);
    expect((await service("select 1 from wa_messages where member_id = $1", [other])).rowCount).toBe(1);
    expect((await service("select 1 from applications where lower(email) = lower($1)", [email])).rowCount).toBe(0);
    expect((await service("select 1 from contact_messages where lower(email) = lower($1)", [email])).rowCount).toBe(0);
    expect((await service("select recipient, subject, body, html, member_id from message_log where id = $1", [log])).rows[0]).toEqual({
      recipient: "deleted", subject: null, body: null, html: null, member_id: null,
    });
  });

  it("keeps a conversation of a number the member only typed, or shares with another member (code review of PR #40)", async () => {
    const shared = `+97252${Math.floor(1_000_000 + Math.random() * 8_999_999)}`;
    const typed = `+97253${Math.floor(1_000_000 + Math.random() * 8_999_999)}`;
    const a = await makeMember({ email: `del-a-${randomUUID().slice(0, 8)}@mashbak.test`, phone: shared });
    await service("update profiles set phone_verified_at = now() where id = $1", [a]);
    await makeMember({ phone: shared }); // a family member with the same number
    const b = await makeMember({ email: `del-b-${randomUUID().slice(0, 8)}@mashbak.test`, phone: typed }); // not verified
    await service("insert into wa_messages (phone, direction, body) values ($1, 'in', 'family thread'), ($2, 'in', 'stranger thread')", [shared, typed]);
    vi.mocked(getViewer).mockResolvedValue({ id: DEMO_ADMIN_ID } as Profile);
    await repo.deleteMemberAccount(a);
    await repo.deleteMemberAccount(b);
    expect((await service("select body from wa_messages where phone = any($1) order by body", [[shared, typed]])).rows.map((r) => r.body))
      .toEqual(["family thread", "stranger thread"]);
    await service("delete from wa_messages where phone = any($1)", [[shared, typed]]);
  });
});
