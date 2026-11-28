import "server-only";
import type { MessageLogRow, TemplateOverride } from "@/lib/types";
import { clearTemplateCache } from "@/server/notify/overrides";
import type { Repo } from "../repo";
import { audit } from "./audit";
import { asViewer } from "./db";
import { plain } from "./map";

// Delivery log and template overrides for the admin notifications page (RLS: admins only).

export const notifyStoreRepo: Pick<Repo, "listMessageLog" | "listTemplateOverrides" | "saveTemplateOverride" | "deleteTemplateOverride"> = {
  async listMessageLog(o) {
    const limit = Math.min(Math.max(o?.limit ?? 100, 1), 500);
    return asViewer(async (c) =>
      (
        await c.query(
          `select id, channel, provider, template, recipient, member_id, status, attempts, error, subject, body, created_at, sent_at,
                  payload, provider_message_id, delivery_status, delivery_at, delivery_error
             from message_log
            where ($1::timestamptz is null or created_at < $1) and ($2::text is null or channel = $2)
              and ($3::text is null or status = $3) and ($4::text is null or template = $4)
            order by created_at desc, id
            limit $5`,
          [o?.before ?? null, o?.channel ?? null, o?.status ?? null, o?.template ?? null, limit],
        )
      ).rows.map((r) => plain<MessageLogRow>(r)),
    );
  },

  async listTemplateOverrides() {
    return asViewer(async (c) =>
      (
        await c.query("select key, subject, body, whatsapp_template, email_enabled, whatsapp_enabled, updated_at from notification_templates order by key")
      ).rows.map((r) => plain<TemplateOverride>(r)),
    );
  },

  async saveTemplateOverride(t) {
    await asViewer(async (c) => {
      await c.query(
        `insert into notification_templates (key, subject, body, whatsapp_template, email_enabled, whatsapp_enabled, updated_at)
         values ($1, $2::jsonb, $3::jsonb, $4::jsonb, $5, $6, now())
         on conflict (key) do update set subject = excluded.subject, body = excluded.body, whatsapp_template = excluded.whatsapp_template,
           email_enabled = excluded.email_enabled, whatsapp_enabled = excluded.whatsapp_enabled, updated_at = now()`,
        [t.key, JSON.stringify(t.subject ?? {}), JSON.stringify(t.body ?? {}), JSON.stringify(t.whatsapp_template ?? {}), t.email_enabled, t.whatsapp_enabled],
      );
      await audit(c, "template.save", { key: t.key });
    });
    clearTemplateCache();
  },

  async deleteTemplateOverride(key) {
    await asViewer(async (c) => {
      if ((await c.query("delete from notification_templates where key = $1", [key])).rowCount) await audit(c, "template.reset", { key });
    });
    clearTemplateCache();
  },
};
