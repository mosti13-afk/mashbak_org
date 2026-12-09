import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// PLAN D120: an optional message switched on later in the app is a new consent, kept with its time. Real session path
// (readSessionClaims mocked), as in prefs-offered.test.ts; WhatsApp is offered here.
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
  channelOffered: vi.fn(() => true),
}));

import { readSessionClaims } from "@/server/auth/session";
import { answerNewsWhatsApp, saveNotificationPrefs } from "@/server/actions/account";
import { OPTIONAL_OFF } from "@/lib/notify/prefs";
import { closePools } from "@/server/db";
import { cleanupSince, dbNow, makeMember, service } from "./helpers";

let t0: Date;
beforeAll(async () => { t0 = await dbNow(); });
afterAll(async () => { await cleanupSince(t0); await closePools(); });

const as = (m: string) => vi.mocked(readSessionClaims).mockResolvedValue({ sub: m, sv: 1 } as Awaited<ReturnType<typeof readSessionClaims>>);
const consentAt = async (m: string) => (await service<{ t: Date | null }>("select news_consent_at as t from profiles where id = $1", [m])).rows[0].t;
const post = (action: (f: FormData) => Promise<void>, fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ locale: "en", ...fields })) f.set(k, v);
  return action(f).then(() => null, (x: { url?: string }) => x?.url);
};
async function nonConsenting() {
  const m = await makeMember({ phone: "+972500001201" });
  await service("update profiles set notify_prefs = $2::jsonb, news_consent_at = null, notify_whatsapp = true where id = $1", [m, JSON.stringify(OPTIONAL_OFF)]);
  as(m);
  return m;
}

describe("a later opt-in records news_consent_at", () => {
  it("settings: turning the summary on by email stamps it; saving without an optional channel does not", async () => {
    const m = await nonConsenting();
    expect(await post(saveNotificationPrefs, { notify_email: "on", "events.email": "on" })).toBe("/en/app/account/notifications?saved=1");
    expect(await consentAt(m)).toBeNull();
    await post(saveNotificationPrefs, { notify_email: "on", "events.email": "on", "digest.email": "on" });
    expect(await consentAt(m)).not.toBeNull();
  });

  it("Home's news question: yes stamps it, no does not", async () => {
    const yes = await nonConsenting();
    await post(answerNewsWhatsApp, { answer: "yes" });
    expect(await consentAt(yes)).not.toBeNull();
    const no = await nonConsenting();
    await post(answerNewsWhatsApp, { answer: "no" });
    expect(await consentAt(no)).toBeNull();
  });
});
