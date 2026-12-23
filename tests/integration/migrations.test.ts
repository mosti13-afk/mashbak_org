import { readdirSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { migrate, reset, seed } from "../../scripts/db";
import { service } from "./helpers";

// Migrations (docs/specs/09-testing-qa.md "Migrations apply from empty"; docs/plans/M1.md tasks B2.1, B2.2).
const files = readdirSync("db/migrations").filter((f) => f.endsWith(".sql")).sort();

describe("migrations", () => {
  afterAll(async () => {
    // Back to the global-setup state (schema plus both seeds) for the files that run after this one.
    await seed("content");
    await seed("demo");
    await closePools();
  });

  it("apply every file to an empty database, then a rerun applies nothing", async () => {
    await closePools();
    await reset();
    expect((await service("select count(*)::int as n from pg_tables where schemaname = 'public'")).rows[0].n).toBe(0);
    expect((await migrate()).applied).toEqual(files);
    expect((await migrate()).applied).toEqual([]);
    const ledger = await service<{ version: string }>("select version from schema_migrations order by version");
    expect(ledger.rows.map((r) => `${r.version}.sql`)).toEqual(files);
  });

  it("every public table has row level security", async () => {
    const r = await service<{ relname: string }>(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity and c.relname <> 'schema_migrations'`,
    );
    expect(r.rows.map((x) => x.relname)).toEqual([]);
    expect((await service("select count(*)::int as n from pg_tables where schemaname = 'public'")).rows[0].n).toBe(50); // 50 with event_tables and event_seats (0058, PLAN D127); 48 with snake_runs (0057, members' Snake scoreboard); 47 with preapproved_contacts (0054, PLAN D123); 46 with connection_talked (0052, PLAN D121); 45 with ai_topics_weekly (0046, PLAN D113); 44 with wa_optouts (0031, PLAN D87); 43 with calendar_auth and calendar_deletions (0030, PLAN D85); 41 with wa_messages (0028, PLAN D83); 40 with profile_cv_text (0027, PLAN D81); 39 with event_helpers (0012); 38 before: 37 (0004 adds notify_once, cron_leases, digest_runs; 0005 drops ai_usage, adds phone_verifications, webhook_events, ai_calls; 0011 adds event_topic_votes, group_members) + schema_migrations
  });

  it("security definer functions pin search_path to public", async () => {
    const r = await service<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.prosecdef and not coalesce(p.proconfig @> array['search_path=public'], false)`,
    );
    expect(r.rows).toEqual([]);
  });

  it("grants go to the group role mashbak_app only; auth tables are service-only", async () => {
    const direct = await service(
      "select table_name from information_schema.role_table_grants where grantee in ('mashbak_web', 'public') and table_schema = 'public'",
    );
    expect(direct.rows).toEqual([]);
    for (const table of ["users", "user_identities", "login_codes", "rate_limits", "phone_verifications", "webhook_events", "schema_migrations"]) {
      const r = await service<{ ok: boolean }>("select has_table_privilege('mashbak_app', $1, 'select, insert, update, delete') as ok", [`public.${table}`]);
      expect(r.rows[0].ok, table).toBe(false);
    }
    // M5 (docs/plans/M5.md section 2): ai_calls is read-only for the app role (admins read it through RLS).
    const aiCalls = await service<{ sel: boolean; dml: boolean }>(
      "select has_table_privilege('mashbak_app', 'public.ai_calls', 'select') as sel, has_table_privilege('mashbak_app', 'public.ai_calls', 'insert, update, delete') as dml",
    );
    expect(aiCalls.rows[0]).toEqual({ sel: true, dml: false });
    const app = await service<{ ok: boolean }>("select has_table_privilege('mashbak_web', 'public.profiles', 'select') as ok");
    expect(app.rows[0].ok).toBe(true); // through membership in mashbak_app
  });
});
