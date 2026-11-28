import pg from "pg";
import { E2E_ENV } from "../../playwright.config";

/**
 * Clears the sign-in rate limits in mashbak_e2e. Every project signs the same demo member in with a code, more often
 * than the 3 codes per 15 minutes a real member gets (the limits themselves are covered by tests/integration/auth-codes).
 */
export async function clearRateLimits(): Promise<void> {
  const c = new pg.Client({ connectionString: E2E_ENV.DATABASE_URL_SERVICE });
  await c.connect();
  try {
    await c.query("delete from rate_limits");
  } finally {
    await c.end();
  }
}

/** Runs one query on mashbak_e2e as the owner (bypasses RLS), for assertions on message_log, applications, contact_messages, analytics_daily. */
export async function sql<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]> {
  const c = new pg.Client({ connectionString: E2E_ENV.DATABASE_URL_SERVICE });
  await c.connect();
  try {
    return (await c.query(text, params)).rows as T[];
  } finally {
    await c.end();
  }
}
