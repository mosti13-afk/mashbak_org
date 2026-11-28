import "server-only";
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { withService } from "@/server/db";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Cloud Scheduler bearer check for /api/cron/*. Without a configured secret every call is refused. */
export function cronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET ?? "";
  if (!secret) return false;
  return timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}

const logLeaseError = (message: string, name: string, e: unknown) =>
  console.error(JSON.stringify({ severity: "ERROR", message, lease: name, error: e instanceof Error ? e.message : String(e) }));

/**
 * Cross-instance lease for cron work (cron_leases, 0004; holder 0004_m4_fixes, review D5). Returns this claim's holder
 * token when the caller now holds the lease until now() + seconds, else null (held by someone else, or a database
 * error). Pass the token to releaseLease.
 */
export async function claimLease(name: string, seconds: number): Promise<string | null> {
  try {
    const { rows } = await withService((c) =>
      c.query<{ holder: string }>(
        `insert into cron_leases (name, until, holder) values ($1, now() + make_interval(secs => $2), $3)
           on conflict (name) do update set until = excluded.until, holder = excluded.holder
           where cron_leases.until < now() returning holder`,
        [name, seconds, randomUUID()],
      ),
    );
    return rows[0]?.holder ?? null;
  } catch (e) {
    logLeaseError("claimLease failed", name, e);
    return null;
  }
}

/**
 * Ends the lease now so the next run can take it, only when `holder` still holds it: a slow run whose lease expired
 * and was taken by another run releases nothing (review D5). Without a holder (legacy callers) the lease is ended
 * unconditionally. Never throws.
 */
export async function releaseLease(name: string, holder?: string | null): Promise<void> {
  try {
    await withService((c) =>
      holder
        ? c.query("update cron_leases set until = now() where name = $1 and holder = $2 and until > now()", [name, holder])
        : c.query("update cron_leases set until = now() where name = $1", [name]),
    );
  } catch (e) {
    logLeaseError("releaseLease failed", name, e);
  }
}
