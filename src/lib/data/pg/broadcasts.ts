import "server-only";
import type { BroadcastRow, DigestRun } from "@/lib/types";
import type { Repo } from "../repo";
import { audit } from "./audit";
import { asViewer } from "./db";
import { audienceFilter, plain, UUID } from "./map";

// Broadcasts and the digest run log for admins (docs/plans/M4.md decisions 10 and 11). createBroadcast runs as the
// admin viewer ("broadcasts admin" policy; the audit insert refuses anyone else). Delivery (enqueueBroadcast,
// src/server/notify/bulk.ts) and status changes go through the service pool: broadcasts are append-only for the app
// role (0004). A nonce per admin form mount (0004_m4_fixes, review D7) makes a double submit return the first broadcast
// (duplicate: true) instead of sending twice.

export const broadcastsRepo: Pick<Repo, "createBroadcast" | "listBroadcasts" | "lastDigest"> = {
  async createBroadcast(b, viewerId) {
    if (!UUID.test(b.nonce ?? "")) throw new Error("invalid broadcast nonce");
    const f = audienceFilter(b.audience, 1);
    const channels = ["inapp", ...(b.email ? ["email"] : []), ...(b.whatsapp ? ["whatsapp"] : [])];
    const text = (s: string) => JSON.stringify({ ar: s, en: s, he: s }); // one text for every language (risk M-c)
    const nonce = b.nonce.toLowerCase();
    const first = async () =>
      asViewer(async (c) => {
        const row = (await c.query<{ id: string; recipients: number }>("select id, recipients from broadcasts where nonce = $1", [nonce])).rows[0];
        if (!row) throw new Error("broadcast nonce conflict without a row");
        return { id: row.id, recipients: row.recipients, duplicate: true };
      });
    return asViewer(async (c) => {
      const recipients = (
        await c.query<{ n: number }>(`select count(*)::int as n from profiles p where p.status = 'active' and ${f.sql}`, f.val === null ? [] : [f.val])
      ).rows[0].n;
      // A concurrent insert with the same nonce waits for the first transaction, then inserts nothing.
      const id = (
        await c.query<{ id: string }>(
          `insert into broadcasts (title, body, channels, audience, recipients, link, created_by, status, nonce)
           values ($1::jsonb, $2::jsonb, $3, $4, $5, $6, $7, 'queued', $8) on conflict (nonce) do nothing returning id`,
          [text(b.title), text(b.message), channels, b.audience, recipients, b.link || null, viewerId, nonce],
        )
      ).rows[0]?.id;
      if (!id) return null;
      await audit(c, "broadcast.send", { id, audience: b.audience, recipients, channels });
      return { id, recipients, duplicate: false };
    }).then((r) => r ?? first());
  },

  async listBroadcasts(limit = 20) {
    return asViewer(async (c) =>
      (
        await c.query(
          `select b.id, coalesce(b.title->>'en', b.title->>'ar', '') as title, coalesce(b.body->>'en', b.body->>'ar', '') as body,
                  b.audience, b.channels, b.link, b.recipients, b.status, b.created_at,
                  nullif(coalesce(nullif(p.full_name_ar, ''), p.full_name_en), '') as created_by_name,
                  jsonb_build_object('pending', coalesce(m.pending, 0), 'sent', coalesce(m.sent, 0),
                                     'simulated', coalesce(m.simulated, 0), 'failed', coalesce(m.failed, 0)) as email
             from broadcasts b
             left join profiles p on p.id = b.created_by
             left join lateral (
               select count(*) filter (where l.status = 'pending')::int as pending, count(*) filter (where l.status = 'sent')::int as sent,
                      count(*) filter (where l.status = 'simulated')::int as simulated, count(*) filter (where l.status = 'failed')::int as failed
                 from message_log l where l.batch = 'broadcast:' || b.id and l.channel = 'email') m on true
            where public.is_admin()
            order by b.created_at desc, b.id
            limit $1`,
          [Math.min(Math.max(limit, 1), 200)],
        )
      ).rows.map((r) => plain<BroadcastRow>(r)),
    );
  },

  async lastDigest() {
    return asViewer(async (c) => {
      const row = (await c.query("select week, started_at, finished_at, members, queued from digest_runs order by week desc limit 1")).rows[0];
      return row ? plain<DigestRun>(row) : null;
    });
  },
};
