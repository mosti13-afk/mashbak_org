import { withViewer } from "@/server/db";

// Liveness plus a database ping (docs/plans/M1.md task B2.3); used by deploy smoke tests and uptime checks.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await withViewer(null, (c) => c.query("select 1"));
    return Response.json({ ok: true, db: true });
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "health: database ping failed", error: e instanceof Error ? e.message : String(e) }));
    return Response.json({ ok: false, db: false }, { status: 503 });
  }
}
