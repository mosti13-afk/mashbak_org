import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Graph is mocked: emailMode decides simulated or real, graphSend stands in for Microsoft Graph (never real mail, D17).
vi.mock("@/server/notify/email", async (orig) => {
  const real = await orig<typeof import("@/server/notify/email")>();
  return { ...real, emailMode: vi.fn(() => "simulated"), graphSend: vi.fn() };
});

import { requestLoginCode } from "@/server/auth/codes";
import { closePools } from "@/server/db";
import { emailMode, graphSend } from "@/server/notify/email";
import { clearTemplateCache, notify, notifyAdmins, notifyMember, retryDue, type TemplateKey } from "@/server/notify";
import { onApplicationSubmitted, onContact, sendContactReply } from "@/server/notify/hooks";
import { makeMember, service } from "./helpers";

// Email notifications (docs/plans/M2.md decision 11, task B6; CL-12 email part, CL-15): outbox rows, inline flush,
// retries with backoff, Retry-After, channel rules, admin toggles, in-app rows, never throwing, no stored login codes.
const mode = vi.mocked(emailMode);
const send = vi.mocked(graphSend);

interface LogRow {
  id: string; channel: string; provider: string | null; template: string; recipient: string; status: string; attempts: number;
  subject: string | null; body: string | null; html: string | null; locale: string | null; reply_to: string | null; error: string | null;
  next_attempt_at: Date | null; sent_at: Date | null; member_id: string | null;
}
const rowsFor = async (recipient: string) =>
  (await service<LogRow & Record<string, unknown>>("select * from message_log where lower(recipient) = lower($1) order by created_at, channel", [recipient])).rows;
const fresh = () => `n-${randomUUID().slice(0, 8)}@mashbak.test`;
const secondsUntil = (d: Date | null) => (d ? (d.getTime() - Date.now()) / 1000 : NaN);

beforeEach(async () => {
  mode.mockReset();
  mode.mockReturnValue("simulated");
  send.mockReset();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  await service("update message_log set status = 'skipped' where status = 'pending'"); // retryDue sees only this test's rows
  await service("delete from notification_templates");
  clearTemplateCache();
});
afterAll(closePools);

describe("outbox", () => {
  it("writes a pending email row with subject, text, HTML and locale, then the flush marks it simulated (CL-15)", async () => {
    const to = fresh();
    await notify("application_received", { email: to, name: "Lina", locale: "en" });
    const [r] = await rowsFor(to);
    expect(r).toMatchObject({ channel: "email", template: "application_received", status: "simulated", provider: "simulated", locale: "en", attempts: 0 });
    expect(r.subject).toBe("We received your application to Mashbak");
    expect(r.body).toContain("Hi Lina,");
    expect(r.body).toContain("http://localhost:3000/en/our_programs");
    expect(r.html).toContain('dir="ltr"');
    expect(send).not.toHaveBeenCalled();
  });

  it("sends through Graph when real: sent with sent_at and the reply-to kept", async () => {
    mode.mockReturnValue("real");
    send.mockResolvedValue({ status: "sent" });
    const to = fresh();
    await notify("contact_received", { email: to, name: "V", locale: "ar" }, {}, { replyTo: "sender@mashbak.test" });
    const [r] = await rowsFor(to);
    expect(r).toMatchObject({ status: "sent", provider: "graph", attempts: 1, reply_to: "sender@mashbak.test" });
    expect(r.sent_at).toBeInstanceOf(Date);
    expect(send.mock.calls[0][0]).toMatchObject({ to, replyTo: "sender@mashbak.test", subject: r.subject });
  });

  it("a failing send stays pending with backoff; retryDue retries; the third failure leaves failed", async () => {
    mode.mockReturnValue("real");
    send.mockResolvedValue({ status: "failed", error: "graph sendMail 503: down" });
    const to = fresh();
    await notify("application_approved", { email: to, name: "Majd", locale: "en" });
    let [r] = await rowsFor(to);
    expect(r).toMatchObject({ status: "pending", attempts: 1, error: "graph sendMail 503: down" });
    expect(secondsUntil(r.next_attempt_at)).toBeGreaterThan(4 * 60);
    expect(secondsUntil(r.next_attempt_at)).toBeLessThan(6 * 60);

    expect(await retryDue()).toEqual({ processed: 0, sent: 0, failed: 0 }); // not due yet
    await service("update message_log set next_attempt_at = now() - interval '1 second' where id = $1", [r.id]);
    expect(await retryDue()).toEqual({ processed: 1, sent: 0, failed: 1 });
    [r] = await rowsFor(to);
    expect(r).toMatchObject({ status: "pending", attempts: 2 });
    expect(secondsUntil(r.next_attempt_at)).toBeGreaterThan(14 * 60);

    await service("update message_log set next_attempt_at = now() - interval '1 second' where id = $1", [r.id]);
    await retryDue();
    [r] = await rowsFor(to);
    expect(r).toMatchObject({ status: "failed", attempts: 3, next_attempt_at: null });
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("a retry that succeeds marks the row sent", async () => {
    mode.mockReturnValue("real");
    send.mockResolvedValueOnce({ status: "failed", error: "x" }).mockResolvedValueOnce({ status: "sent" });
    const to = fresh();
    await notify("application_approved", { email: to, locale: "ar" });
    await service("update message_log set next_attempt_at = now() where lower(recipient) = $1", [to]);
    expect(await retryDue()).toEqual({ processed: 1, sent: 1, failed: 0 });
    expect((await rowsFor(to))[0]).toMatchObject({ status: "sent", attempts: 2, error: null });
  });

  it("HTTP 429 honours Retry-After", async () => {
    mode.mockReturnValue("real");
    send.mockResolvedValue({ status: "failed", error: "graph sendMail 429: throttled", retryAfterSec: 120 });
    const to = fresh();
    await notify("contact_received", { email: to, locale: "he" });
    const [r] = await rowsFor(to);
    expect(r.status).toBe("pending");
    expect(secondsUntil(r.next_attempt_at)).toBeGreaterThan(100);
    expect(secondsUntil(r.next_attempt_at)).toBeLessThan(140);
  });
});

describe("channel rules", () => {
  const allOff = { requests: { email: false, whatsapp: false, sms: false }, updates: { email: false, whatsapp: false, sms: false } };

  it("account templates ignore category preferences; category templates follow them", async () => {
    const to = fresh();
    await notify("application_approved", { email: to, locale: "ar", prefs: allOff });
    await notify("connection_request", { email: to, locale: "ar", prefs: allOff }, { from: "X", message: "Y" });
    expect((await rowsFor(to)).map((r) => r.template)).toEqual(["application_approved"]);
  });

  it("the master email switch (emailOk false) writes no email row", async () => {
    const to = fresh();
    await notify("application_received", { email: to, locale: "ar", emailOk: false });
    expect(await rowsFor(to)).toEqual([]);
  });

  it("an admin override with email_enabled = false writes no email row; subject overrides apply", async () => {
    await service(`insert into notification_templates (key, subject, email_enabled) values ('contact_received', '{"en":"Custom {name}"}', false),
                   ('application_received', '{"en":"Custom {name}"}', true)`);
    clearTemplateCache();
    const to = fresh();
    await notify("contact_received", { email: to, name: "V", locale: "en" });
    await notify("application_received", { email: to, name: "V", locale: "en" });
    const rows = await rowsFor(to);
    expect(rows.map((r) => r.template)).toEqual(["application_received"]);
    expect(rows[0].subject).toBe("Custom V");
  });

  it("an opted-in phone gets a simulated WhatsApp row with the short text; an opt-out gets none; no SMS without a verified phone", async () => {
    const a = fresh();
    const b = fresh();
    // Admin alerts are hourly (28 Nov 2026): start this hour clean so the first application below is the one alerted
    await service("delete from rate_limits where key = 'admin:new-application'");
    await onApplicationSubmitted({ full_name: "سامي", email: a, phone: "+972500000201", headline: "H", years_experience: 3, motivation: "M", age_confirmed: true, locale: "ar", whatsapp_opt_in: true });
    await onApplicationSubmitted({ full_name: "Reem", email: b, phone: "+972500000202", headline: "H", years_experience: 3, motivation: "M", age_confirmed: true, locale: "en", whatsapp_opt_in: false });
    const wa = (await service<LogRow & Record<string, unknown>>("select * from message_log where recipient in ('+972500000201', '+972500000202')")).rows;
    expect(wa).toHaveLength(1);
    expect(wa[0]).toMatchObject({ channel: "whatsapp", status: "simulated", provider: "simulated", recipient: "+972500000201", template: "application_received" });
    expect(wa[0].body).toMatch(/^مشبك: .+ http:\/\/localhost:3000\/ar\/our_programs$/);
    expect((await service("select 1 from message_log where channel = 'sms' and recipient like '+97250000020%'")).rowCount).toBe(0);
    // admins get admin_new_application (ADMIN_EMAILS defaults to info@mashbak.org in tests, simulated)
    const admin = (await service<{ body: string }>("select body from message_log where template = 'admin_new_application' and body like $1", [`%${a}%`])).rows;
    expect(admin).toHaveLength(1);
    // the second application in the same hour is in the Admin list, not in a second email
    expect((await service("select 1 from message_log where template = 'admin_new_application' and body like $1", [`%${b}%`])).rowCount).toBe(0);
  });

  it("SMS needs smsOk (a verified phone) and an SMS-enabled category", async () => {
    const to = fresh();
    const phone = `+97250${Math.floor(Math.random() * 1e7).toString().padStart(7, "0")}`;
    await notify("event_reminder", { email: to, phone, locale: "en", smsOk: true, whatsappOk: false, prefs: { events: { sms: true } } }, { event: "E", when: "W", where: "X", soon: "S", eventId: "e" });
    const sms = (await service<LogRow & Record<string, unknown>>("select * from message_log where recipient = $1", [phone])).rows;
    expect(sms.map((r) => [r.channel, r.status])).toEqual([["sms", "simulated"]]);
  });
});

describe("members, hooks and failures", () => {
  it("notifyMember writes an in-app row in three languages plus the email row", async () => {
    const id = await makeMember({ name: "Member Name" });
    const email = (await service<{ email: string }>("select email from profiles where id = $1", [id])).rows[0].email;
    await notifyMember("connection_request", id, { from: "Omar", message: "Hello" });
    const n = (await service<{ kind: string; title: Record<string, string>; body: Record<string, string>; link: string }>(
      "select kind, title, body, link from notifications where member_id = $1", [id])).rows;
    expect(n).toHaveLength(1);
    expect(n[0].kind).toBe("connection_request");
    expect(Object.keys(n[0].title).sort()).toEqual(["ar", "en", "he"]);
    expect(n[0].body.en).toContain("Omar");
    expect(n[0].link).toBe("/app/activity"); // requests are answered in Activity (review 16 Nov 2026, CON-02)
    expect(n[0].body.en).not.toMatch(/^Hi /); // the in-app item has no greeting (MSG-06)
    expect((await rowsFor(email)).map((r) => [r.channel, r.member_id])).toEqual([["email", id]]);
  });

  it("onContact acknowledges the sender and alerts admins with reply-to; sendContactReply carries the message", async () => {
    const to = fresh();
    await onContact({ name: "Visitor", email: to, phone: null, subject: null, message: "A question", locale: "he" });
    expect((await rowsFor(to)).map((r) => [r.template, r.locale])).toEqual([["contact_received", "he"]]);
    const alert = (await service<{ reply_to: string; locale: string }>("select reply_to, locale from message_log where template = 'admin_new_contact' and reply_to = $1", [to])).rows;
    expect(alert).toEqual([{ reply_to: to, locale: "ar" }]);
    await sendContactReply({ id: randomUUID(), name: "Visitor", email: to, phone: null, subject: null, message: "Q", locale: "he", replied_at: null, spam_at: null, spam_auto: false, created_at: "" }, "Our answer", "en");
    const reply = (await rowsFor(to)).find((r) => r.template === "contact_reply")!;
    expect(reply).toMatchObject({ locale: "en" });
    expect(reply.body).toContain("Our answer");
  });

  it("notifyAdmins goes to ADMIN_EMAILS in ADMIN_LOCALE", async () => {
    const before = (await service<{ n: number }>("select count(*)::int as n from message_log where recipient = 'info@mashbak.org'")).rows[0].n;
    await notifyAdmins("admin_new_contact", { from: "X", email: "x@mashbak.test", phone: "-", subject: "-", message: "M" });
    expect((await service<{ n: number }>("select count(*)::int as n from message_log where recipient = 'info@mashbak.org'")).rows[0].n).toBe(before + 1);
  });

  it("a broken template key or a database error resolves without throwing and writes nothing", async () => {
    const to = fresh();
    await expect(notify("not_a_template" as TemplateKey, { email: to, locale: "ar" })).resolves.toBe("error"); // M4: notify returns its outcome; review D1: a failure is "error", not "skipped"
    // memberId that does not exist: the notifications insert fails (foreign key) and the transaction rolls back
    await expect(notify("connection_request", { email: to, memberId: randomUUID(), locale: "ar" }, { from: "X" })).resolves.toBe("error");
    expect(await rowsFor(to)).toEqual([]);
    await expect(notifyMember("connection_request", randomUUID())).resolves.toBeUndefined();
  });

  it("the login-code path stores no code digits (subject, body and HTML)", async () => {
    const id = await makeMember();
    const email = (await service<{ email: string }>("select email from profiles where id = $1", [id])).rows[0].email;
    await requestLoginCode(email, `ip-${randomUUID()}`, "ar");
    const [r] = await rowsFor(email);
    expect(r).toMatchObject({ template: "login_code", status: "simulated", body: null, html: null, subject: null });
    expect(JSON.stringify(r)).not.toMatch(/\b\d{6}\b/);
  });
});
