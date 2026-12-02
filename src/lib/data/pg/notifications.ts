import "server-only";
import type { Repo } from "../repo";
import { asViewer } from "./db";
import { mapNotification } from "./map";

// RLS shows members their own notifications only, whatever viewerId a caller passes; members may update read_at only.
export const notificationsRepo: Pick<Repo, "listNotifications" | "unreadCount" | "latestUnread" | "markAllRead" | "markRead"> = {
  async listNotifications(viewerId) {
    return asViewer(async (c) =>
      (await c.query("select * from notifications where member_id = $1 order by created_at desc, id limit 50", [viewerId])).rows.map(mapNotification),
    );
  },

  async unreadCount(viewerId) {
    return asViewer(async (c) =>
      (await c.query<{ n: number }>("select count(*)::int as n from notifications where member_id = $1 and read_at is null", [viewerId])).rows[0].n,
    );
  },

  async latestUnread(viewerId) {
    return asViewer(async (c) => {
      const row = (await c.query("select * from notifications where member_id = $1 and read_at is null order by created_at desc, id limit 1", [viewerId])).rows[0];
      return row ? mapNotification(row) : null;
    });
  },

  async markRead(id) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return asViewer(async (c) =>
      (await c.query<{ link: string | null }>(
        "update notifications set read_at = coalesce(read_at, now()) where id = $1 and member_id = auth.uid() returning link", [id])).rows[0]?.link ?? null,
    );
  },

  async markAllRead() {
    await asViewer((c) => c.query("update notifications set read_at = now() where member_id = auth.uid() and read_at is null"));
  },
};
