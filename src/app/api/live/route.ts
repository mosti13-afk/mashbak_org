import { isLocale, tr } from "@/i18n/config";
import { repo } from "@/lib/data";
import type { LivePayload } from "@/lib/live";
import { getViewer } from "@/lib/session";

// Live notifications (PLAN D112): the number on the bell and the newest unread notification of the signed-in member,
// asked once a minute by the open member area (components/shell/Live.tsx). Members only, their own rows only (row
// level security), never cached.
export const dynamic = "force-dynamic";

const noStore = { "cache-control": "no-store" };

export async function GET(req: Request): Promise<Response> {
  const v = await getViewer();
  if (!v || v.status !== "active") return Response.json({ error: "unauthorized" }, { status: 401, headers: noStore });
  const l = new URL(req.url).searchParams.get("l") ?? "";
  const locale = isLocale(l) ? l : v.locale ?? "ar";
  try {
    const [unread, pending, latest] = await Promise.all([repo.unreadCount(v.id), repo.pendingCounts(v.id), repo.latestUnread(v.id)]);
    const body: LivePayload = {
      badge: unread + pending.referrals + pending.connections,
      latest: latest ? { id: latest.id, title: tr(latest.title, locale).slice(0, 200), at: new Date(latest.created_at).toISOString() } : null,
    };
    return Response.json(body, { headers: noStore });
  } catch (e) {
    console.error(JSON.stringify({ severity: "ERROR", message: "live notifications failed", error: e instanceof Error ? e.message : String(e) }));
    return Response.json({ error: "failed" }, { status: 500, headers: noStore });
  }
}
