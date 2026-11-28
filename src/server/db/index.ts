import "server-only";
import pg from "pg";
import { dbConfig, type DbRole } from "./config";

export type Db = pg.PoolClient;

const g = globalThis as unknown as { __mashbakPools?: Partial<Record<DbRole, pg.Pool>> };
const pools = (g.__mashbakPools ??= {});

function pool(role: DbRole): pg.Pool {
  return (pools[role] ??= new pg.Pool({ ...dbConfig(role), idleTimeoutMillis: 30_000 }));
}

async function inTransaction<T>(p: pg.Pool, setup: ((c: Db) => Promise<unknown>) | null, fn: (c: Db) => Promise<T>): Promise<T> {
  const c = await p.connect();
  try {
    await c.query("begin");
    if (setup) await setup(c);
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

/** Runs fn as this user (null = anonymous visitor). RLS applies through auth.uid(). */
export function withViewer<T>(userId: string | null, fn: (c: Db) => Promise<T>): Promise<T> {
  return inTransaction(pool("app"), (c) => c.query("select set_config('app.user_id', $1, true)", [userId ?? ""]), fn);
}

/** Runs fn as the owner (bypasses RLS). Only for auth internals, notifications, cron, seeds. */
export function withService<T>(fn: (c: Db) => Promise<T>): Promise<T> {
  return inTransaction(pool("service"), null, fn);
}

export async function closePools(): Promise<void> {
  await Promise.all(Object.values(pools).map((p) => p?.end()));
  for (const k of Object.keys(pools) as DbRole[]) delete pools[k];
}
