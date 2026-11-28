import { expect, test } from "@playwright/test";
import templates from "../../src/server/notify/templates.json";
import { callCron } from "./cron";
import { sql } from "./db";
import { createMember, e2eEmail, signInAs } from "./members";

// Weekly digest end to end (Q33, spec 7.12; docs/plans/M4.md decision 10, task B5): a member following a fresh
// company with a new job gets the digest from the cron route (bulk lane email row plus the in-app row in Activity
// Updates), and a second run queues nothing for them.
async function digestMember(flow: string, info: Parameters<typeof e2eEmail>[1]) {
  const email = e2eEmail(flow, info, "m");
  const id = await createMember(email, { locale: "en", notify_prefs: {}, notify_email: true });
  const slug = `e2e-${flow}-${info.project.name}`.toLowerCase();
  // A rerun on the same day starts clean for this member.
  await sql("delete from notify_once where key like $1", [`digest:%:${id}`]);
  await sql("delete from message_log where member_id = $1", [id]);
  await sql("delete from notifications where member_id = $1", [id]);
  await sql("delete from companies where slug = $1", [slug]);
  const [{ id: companyId }] = await sql<{ id: string }>("insert into companies (slug, name) values ($1, $2) returning id", [slug, `E2E Digest ${info.project.name}`]);
  await sql("insert into company_follows (member_id, company_id) values ($1, $2)", [id, companyId]);
  await sql("insert into jobs (title, company, company_id, source) values ($1, $2, $3, 'member')", [`E2E Digest Role ${info.project.name}`, `E2E Digest ${info.project.name}`, companyId]);
  return { id, email };
}

test("the digest cron queues this week's digest for a follower, shows it in Activity, and a rerun queues nothing for them (Q33)", async ({ browser }, info) => {
  const { id, email } = await digestMember("digest", info);

  const first = await callCron("/api/cron/digest", { force: "1" });
  expect(first.status).toBe(200);
  expect(first.body.queued).toBeGreaterThanOrEqual(1);
  const rows = await sql<{ channel: string; batch: string; body: string }>("select channel, batch, body from message_log where member_id = $1 and template = 'weekly_digest'", [id]);
  expect(rows).toHaveLength(1);
  expect(rows[0].batch).toMatch(/^digest:\d{4}-\d{2}-\d{2}$/);
  expect(rows[0].body).toContain(`• E2E Digest Role ${info.project.name} · E2E Digest ${info.project.name}`);

  const page = await signInAs(browser, email, "en");
  await page.goto("/en/app/activity?tab=updates");
  // the subject carries the member's name since 13 Nov 2026 ("{name}, this week for you on Mashbak")
  await expect(page.getByText(templates.weekly_digest.subject.en.replace("{name}", "").trim().replace(/^,\s*/, "")).first()).toBeVisible();

  const second = await callCron("/api/cron/digest", { force: "1" });
  expect(second.status).toBe(200);
  expect(await sql("select 1 from message_log where member_id = $1 and template = 'weekly_digest'", [id])).toHaveLength(1);
  await page.context().close();
});
