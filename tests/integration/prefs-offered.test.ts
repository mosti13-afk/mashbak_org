import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Launch (11 Nov 2026): in production WhatsApp and SMS are left off the notification settings until they really send
// (channelOffered). The page then posts no WhatsApp or SMS fields, and saving must keep the member's stored choices
// instead of reading the missing fields as "off". channelOffered is mocked to production without credentials.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()), cookies: vi.fn(async () => ({ get: () => undefined })) }));
vi.mock("@/server/auth/session", () => ({ readSessionClaims: vi.fn(async () => null) }));
vi.mock("@/server/notify/providers/select", async (orig) => ({
  ...(await orig<typeof import("@/server/notify/providers/select")>()),
  channelOffered: vi.fn(() => false),
}));

import { readSessionClaims } from "@/server/auth/session";
import { saveNotificationPrefs } from "@/server/actions/account";
import { closePools } from "@/server/db";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

let t0: Date;
beforeAll(async () => { t0 = await dbNow(); });
afterAll(async () => { await cleanupSince(t0); await closePools(); });

describe("saveNotificationPrefs when WhatsApp and SMS are not offered (production before launch of the channels)", () => {
  it("keeps the stored WhatsApp and SMS choices and saves email", async () => {
    const m = await makeMember();
    vi.mocked(readSessionClaims).mockResolvedValue({ sub: m, sv: 1 } as Awaited<ReturnType<typeof readSessionClaims>>);
    await service(
      `update profiles set phone = '+972500009876', phone_verified_at = now(), phone_verified_via = 'simulated',
              notify_whatsapp = true, notify_sms = true,
              notify_prefs = '{"events": {"email": true, "whatsapp": true, "sms": true}}'::jsonb where id = $1`, [m]);

    // what the page posts without the WhatsApp and SMS rows: email switch and email chips only
    const f = new FormData();
    for (const [k, v] of Object.entries({ locale: "ar", "events.email": "on" })) f.set(k, v);
    const e = await saveNotificationPrefs(f).then(() => null, (x: { url?: string }) => x);
    expect(e?.url).toBe("/ar/app/account/notifications?saved=1");

    const p = (await service<{ notify_email: boolean; notify_whatsapp: boolean; notify_sms: boolean; notify_prefs: { events: Record<string, boolean> } }>(
      "select notify_email, notify_whatsapp, notify_sms, notify_prefs from profiles where id = $1", [m])).rows[0];
    expect(p.notify_email).toBe(false); // the email switch was posted off: that choice is the member's own
    expect(p.notify_whatsapp).toBe(true);
    expect(p.notify_sms).toBe(true);
    expect(p.notify_prefs.events).toMatchObject({ email: true, whatsapp: true, sms: true });
  });
});
