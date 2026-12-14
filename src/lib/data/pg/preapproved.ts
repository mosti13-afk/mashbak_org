import "server-only";
import type { Application } from "@/lib/types";
import type { PreapprovedRow, Repo } from "../repo";
import { audit } from "./audit";
import { asAnon, asViewer } from "./db";
import { plain, type Row } from "./map";

// Auto-accept list (PLAN D123, migration 0054). The table is for admins only (RLS): reads and writes run as the viewer,
// so for anyone else the list comes back empty and a write fails at the audit insert. The join form's call runs as a
// visitor through auto_approve_listed(), which never shows the list, only accepts the caller's own application.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const preapprovedRepo: Pick<Repo, "listPreapproved" | "addPreapproved" | "removePreapproved" | "autoApproveListed" | "approveListedPending"> = {
  async listPreapproved() {
    return asViewer(async (c) =>
      (await c.query("select id, kind, value, note, created_at, used_at, expires_at from preapproved_contacts where expires_at > now() order by created_at desc, value"))
        .rows.map((r: Row) => plain<PreapprovedRow>(r)));
  },

  async addPreapproved(entries, note) {
    if (!entries.length) return 0;
    return asViewer(async (c) => {
      const kinds = entries.map((e) => e.kind);
      const values = entries.map((e) => e.value);
      // A second paste of the same contact makes it usable again for a fresh 30 days (and takes the new note when one is given)
      const r = await c.query<{ fresh: boolean }>(
        `insert into preapproved_contacts (kind, value, note, added_by)
         select k, v, $3, auth.uid() from unnest($1::text[], $2::text[]) as t(k, v)
         on conflict (kind, value) do update set expires_at = now() + interval '30 days', used_at = null,
                                                 note = coalesce(excluded.note, preapproved_contacts.note)
         returning (xmax = 0) as fresh`,
        [kinds, values, note],
      );
      const added = r.rows.filter((x) => x.fresh).length;
      await audit(c, "preapproved.add", { added, total: entries.length });
      return added;
    });
  },

  async removePreapproved(id) {
    if (!UUID.test(id)) return;
    await asViewer(async (c) => {
      const r = await c.query("delete from preapproved_contacts where id = $1", [id]);
      if (r.rowCount) await audit(c, "preapproved.remove", { id });
    });
  },

  async autoApproveListed(email) {
    const r = (await asAnon(async (c) => (await c.query<{ r: { app: Row; by_email: boolean } | null }>("select auto_approve_listed($1) as r", [email])).rows[0]))?.r;
    return r ? { app: plain<Application>(r.app), byEmail: r.by_email } : null;
  },

  async approveListedPending() {
    return asViewer(async (c) =>
      (await c.query<{ r: { app: Row } }>("select approve_listed_pending() as r")).rows.map((x) => plain<Application>(x.r.app)));
  },
};
