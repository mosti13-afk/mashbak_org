import { afterAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { cleanupM5 } from "@/server/notify/bulk";
import { service } from "./helpers";

// Review 16 Nov 2026, SEC-05: what one member wrote to another leaves the send log 7 days after the send; other
// messages and pending rows keep their text.
afterAll(closePools);

describe("private text in the send log", () => {
  it("is cleared after 7 days for private templates only, never while pending", async () => {
    const ins = async (template: string, status: string, days: number) => (await service<{ id: string }>(
      `insert into message_log (channel, recipient, status, template, subject, body, created_at)
       values ('email', 'sec05@mashbak.test', $2, $1, 's', 'private words', now() - make_interval(days => $3)) returning id`,
      [template, status, days],
    )).rows[0].id;
    const oldPrivate = await ins("connection_request", "sent", 8);
    const newPrivate = await ins("ask_reply", "sent", 2);
    const oldPending = await ins("job_application", "pending", 8);
    const oldPublic = await ins("broadcast", "sent", 8);
    expect((await cleanupM5()).privateText).toBeGreaterThanOrEqual(1);
    const body = async (id: string) => (await service<{ body: string | null }>("select body from message_log where id = $1", [id])).rows[0].body;
    expect(await body(oldPrivate)).toBeNull();
    expect(await body(newPrivate)).toBe("private words");
    expect(await body(oldPending)).toBe("private words");
    expect(await body(oldPublic)).toBe("private words");
    await service("delete from message_log where recipient = 'sec05@mashbak.test'");
  });
});
