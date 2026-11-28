import "server-only";
import type { AuditAction, AuditEntry } from "@/lib/types";
import type { Db } from "@/server/db";
import type { Repo } from "../repo";
import { asViewer } from "./db";
import { plain, type Row } from "./map";

// Append-only admin audit log (docs/plans/M2.md decision 10). Admin writes call audit(c, ...) inside their own viewer
// transaction, so the change and its audit row commit together; RLS accepts only actor = auth.uid() from admins.
// detail holds ids, keys and changed field names, never message bodies or personal data beyond a target's id and email.

export async function audit(c: Db, action: AuditAction, detail: Record<string, unknown> = {}): Promise<void> {
  await c.query("insert into audit_log (actor, action, detail) values (auth.uid(), $1, $2::jsonb)", [action, JSON.stringify(detail)]);
}

const mapAudit = (r: Row): AuditEntry => plain<AuditEntry>({ ...r, id: Number(r.id) });

export const auditRepo: Pick<Repo, "audit" | "listAudit"> = {
  async audit(action, detail) {
    await asViewer((c) => audit(c, action, detail));
  },

  async listAudit(opts) {
    const limit = Math.min(Math.max(opts?.limit ?? 50, 1), 500);
    return asViewer(async (c) =>
      (
        await c.query(
          `select a.id, a.actor, nullif(coalesce(nullif(p.full_name_ar, ''), p.full_name_en), '') as actor_name,
                  a.action, a.detail, a.created_at
             from audit_log a left join profiles p on p.id = a.actor
            where ($1::bigint is null or a.id < $1) and ($2::text is null or a.action = $2)
            order by a.id desc
            limit $3`,
          [opts?.before ?? null, opts?.action ?? null, limit],
        )
      ).rows.map(mapAudit),
    );
  },
};
