import { randomInt, randomUUID } from "node:crypto";
import { expect } from "vitest";
import { withService, withViewer, type Db } from "@/server/db";
import type { MemberStatus, UserRole } from "@/lib/types";

export interface MemberOptions {
  role?: UserRole;
  status?: MemberStatus;
  email?: string;
  name?: string;
  phone?: string | null;
}

/** Creates a users row (the on_user_created trigger adds the profile), then sets role, status and names. Returns the id. */
export async function makeMember(o: MemberOptions = {}): Promise<string> {
  const email = o.email ?? `t-${randomUUID()}@mashbak.test`;
  return withService(async (c) => {
    const id = (await c.query<{ id: string }>("insert into users (email) values ($1) returning id", [email])).rows[0].id;
    await c.query("update profiles set role = $2, status = $3, full_name_en = $4, full_name_ar = $4, phone = $5 where id = $1", [
      id,
      o.role ?? "member",
      o.status ?? "active",
      o.name ?? `Test ${email.slice(2, 8)}`,
      o.phone ?? null,
    ]);
    return id;
  });
}

/** A mobile number no other test uses (PLAN D129: one application per number). */
export const newPhone = () => `+97254${String(randomInt(1e7)).padStart(7, "0")}`;

/** Runs one query as this viewer (null = anonymous visitor) through the runtime pool, where RLS applies. */
export function as<T extends Record<string, unknown> = Record<string, unknown>>(viewer: string | null, sql: string, params: unknown[] = []) {
  return withViewer(viewer, async (c: Db) => c.query<T>(sql, params));
}

/** Runs one query as the owner (no RLS). */
export function service<T extends Record<string, unknown> = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return withService(async (c: Db) => c.query<T>(sql, params));
}

/** Expects Postgres to refuse: permission denied or a row-level security violation (SQLSTATE 42501). */
export async function expectDenied(p: Promise<unknown>, message?: RegExp): Promise<void> {
  const err = await p.then(
    () => null,
    (e: unknown) => e as { code?: string; message?: string },
  );
  expect(err, "expected the database to refuse").not.toBeNull();
  expect(err?.code).toBe("42501");
  if (message) expect(err?.message).toMatch(message);
}

/** The database clock, for cleanupSince. */
export async function dbNow(): Promise<Date> {
  return (await service<{ t: Date }>("select clock_timestamp() as t")).rows[0].t;
}

/** Removes the notifications, delivery log rows (and bulk rows by batch) a test file wrote since t, so later files see
 *  the seeded demo rows on their first pages (repo-content, repo-m2 and seeds count them). */
export async function cleanupSince(t: Date): Promise<void> {
  await service("delete from notifications where created_at >= $1", [t]);
  await service("delete from message_log where created_at >= $1 or batch like 'digest:%' or batch like 'broadcast:%'", [t]);
  await service("delete from notify_once where created_at >= $1", [t]);
}
