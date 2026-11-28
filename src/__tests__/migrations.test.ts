import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("migration 0006", () => {
  it("hides the zz_test_org organisation without deleting it", () => {
    const sql = readFileSync("supabase/migrations/0006_hide_test_dropdown.sql", "utf8");
    expect(sql).toMatch(/update public\.dropdown_options\s+set is_active = false\s+where type = 'ORGANIZATION' and key = 'zz_test_org'/);
    expect(sql).not.toMatch(/\bdelete\b/i);
  });
});

describe("migration 0007 («تعرّفت عليهم؟»)", () => {
  const sql = readFileSync("supabase/migrations/0007_met_at_event.sql", "utf8");
  const fnStart = sql.indexOf("create or replace function public.event_checked_in_peers");
  const fn = sql.slice(fnStart, sql.indexOf("$$;", fnStart) + 3);
  const guard = sql.slice(sql.indexOf("create or replace function public.protect_checkin"), fnStart);
  const returns = fn.slice(fn.indexOf("returns table"), fn.indexOf("language"));

  it("adds the opt-in setting, off by default", () => {
    expect(sql).toMatch(/alter table public\.profiles add column if not exists show_at_events boolean not null default false;/);
  });

  it("is a security definer function with a fixed search_path", () => {
    expect(fn).toMatch(/security definer/);
    expect(fn).toMatch(/set search_path = public/);
  });

  it("checks the caller's identity, check-in and opt-in, and the peers' check-in and opt-in", () => {
    expect(fn).toMatch(/auth\.uid\(\) is not null/);
    expect(fn).toMatch(/public\.is_active_member\(\)/);
    expect(fn).toMatch(/me\.member_id = auth\.uid\(\)/);
    expect(fn).toMatch(/me\.checked_in_at is not null/);
    expect(fn).toMatch(/mp\.show_at_events/);
    expect(fn).toMatch(/r\.checked_in_at is not null/);
    expect(fn).toMatch(/p\.show_at_events/);
    expect(fn).toMatch(/r\.member_id <> auth\.uid\(\)/);
    expect(fn).toMatch(/r\.event_id = p_event/);
    expect(fn).toMatch(/coalesce\(e\.ends_at, e\.starts_at\) \+ interval '14 days'/);
    expect(fn).toMatch(/e\.status = 'published'/);
  });

  it("stops members forging a check-in on their own registration (insert and update)", () => {
    expect(sql).toMatch(/create trigger registrations_protect_checkin before insert or update on public\.registrations\s+for each row execute function public\.protect_checkin\(\);/);
    expect(guard).toMatch(/security definer/);
    expect(guard).toMatch(/set search_path = public/);
    expect(guard).toMatch(/auth\.uid\(\) is null or public\.is_admin\(\)/);
    expect(guard).toMatch(/tg_op = 'INSERT'[\s\S]*new\.checked_in_at is not null or new\.status = 'attended'[\s\S]*raise exception/);
    expect(guard).toMatch(/tg_op = 'UPDATE'[\s\S]*new\.checked_in_at is distinct from old\.checked_in_at/);
    expect(guard).toMatch(/new\.status = 'attended' and old\.status is distinct from 'attended'/);
    expect(guard).toMatch(/new\.event_id is distinct from old\.event_id/);
    expect(guard).toMatch(/new\.member_id is distinct from old\.member_id/);
  });

  it("returns only public fields", () => {
    expect(returns).toMatch(/id uuid, full_name_ar text, full_name_en text, avatar_url text, headline text, company text, open_to_chats boolean\)/);
    expect(returns).not.toMatch(/phone|email|checkin_code|checked_in_at/);
    expect(fn.slice(fn.indexOf("select"), fn.indexOf("from"))).not.toMatch(/phone|email|checkin/);
  });

  it("is executable by signed-in users only and loosens no policy", () => {
    expect(sql).toMatch(/revoke all on function public\.event_checked_in_peers\(uuid\) from public;/);
    expect(sql).toMatch(/revoke all on function public\.event_checked_in_peers\(uuid\) from anon;/);
    expect(sql).toMatch(/grant execute on function public\.event_checked_in_peers\(uuid\) to authenticated;/);
    expect(sql.match(/grant execute/g)).toHaveLength(1);
    expect(sql).not.toMatch(/create policy|drop policy|alter policy|disable row level security/i);
  });
});
