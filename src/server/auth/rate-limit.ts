import "server-only";
import { withService } from "@/server/db";

/**
 * Fixed-window counter in Postgres (table rate_limits). Counts this hit and returns true while the
 * caller is still within `limit` hits per `windowSec`. Keys look like "code:email:<email>".
 */
export async function hit(key: string, limit: number, windowSec: number, now = Date.now()): Promise<boolean> {
  const windowStart = new Date(Math.floor(now / (windowSec * 1000)) * windowSec * 1000);
  const count = await withService(async (c) => {
    const r = await c.query<{ count: number }>(
      `insert into rate_limits (key, window_start, count) values ($1, $2, 1)
       on conflict (key, window_start) do update set count = rate_limits.count + 1
       returning count`,
      [key, windowStart],
    );
    return r.rows[0]?.count ?? Number.POSITIVE_INFINITY;
  });
  return count <= limit;
}
