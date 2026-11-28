import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// EMAIL_LIST_UNSUBSCRIBE_HEADER=1 (docs/plans/M4.md decision 13, risk R2): bulk rows of a member go out as MIME with
// List-Unsubscribe and List-Unsubscribe-Post; transactional rows keep the JSON send. Graph is mocked.
vi.mock("@/lib/env", async (orig) => ({ ...(await orig<typeof import("@/lib/env")>()), EMAIL_LIST_UNSUBSCRIBE_HEADER: true }));
vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "real"), graphSend: vi.fn(async () => ({ status: "sent" })), graphSendMime: vi.fn(async () => ({ status: "sent" })) };
});

import { closePools } from "@/server/db";
import { notify } from "@/server/notify";
import { sendBulk } from "@/server/notify/bulk";
import { graphSend, graphSendMime } from "@/server/notify/email";
import { readUnsubscribeToken } from "@/server/notify/unsubscribe";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

const send = vi.mocked(graphSend);
const mime = vi.mocked(graphSendMime);

beforeEach(async () => {
  send.mockClear();
  mime.mockClear();
  vi.spyOn(console, "log").mockImplementation(() => {});
  await service("update message_log set status = 'skipped' where status = 'pending'");
  await service("update message_log set sent_at = now() - interval '5 minutes' where provider = 'graph' and sent_at > now() - interval '60 seconds'");
  await service("delete from cron_leases where name = 'outbox-bulk'");
});
let started: Date;
beforeAll(async () => {
  started = await dbNow();
});
afterAll(async () => {
  await cleanupSince(started);
  await closePools();
});

describe("List-Unsubscribe through MIME (decision 13)", () => {
  it("bulk rows send MIME with one-click headers pointing at /api/unsubscribe; transactional rows stay JSON", async () => {
    const id = await makeMember();
    const email = (await service<{ email: string }>("select email from profiles where id = $1", [id])).rows[0].email;
    await notify("weekly_digest", { memberId: id, email, locale: "ar", name: "T" }, { digest: "D" }, { batch: "digest:mime-test" });
    expect(await sendBulk({ perMinute: 25 })).toMatchObject({ sent: 1 });
    expect(mime).toHaveBeenCalledTimes(1);
    const raw = mime.mock.calls[0][0];
    const unsub = raw.match(/^List-Unsubscribe: <(http:\/\/localhost:3000\/api\/unsubscribe\?t=([^>]+))>\r$/m);
    expect(unsub).not.toBeNull();
    expect(readUnsubscribeToken(unsub![2])).toEqual({ memberId: id, category: "digest" });
    expect(raw).toMatch(/^List-Unsubscribe-Post: List-Unsubscribe=One-Click\r$/m);
    expect(raw).toMatch(/^Subject: =\?UTF-8\?B\?/m);
    expect(send).not.toHaveBeenCalled();

    await notify("connection_accepted", { memberId: id, email, locale: "ar", name: "T" }, { from: "X", fromId: id });
    expect(send).toHaveBeenCalledTimes(1);
    expect(mime).toHaveBeenCalledTimes(1);
  });
});
