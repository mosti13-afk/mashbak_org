import "server-only";
import type { TemplateOverride } from "@/lib/types";
import { withService } from "@/server/db";

// Admin overrides of the built-in templates (notification_templates), cached for 60 s. Read through the owner pool
// because notifications go out in flows of any viewer; the repo clears the cache after an admin save or reset.

let cache: { at: number; rows: Map<string, TemplateOverride> } | null = null;

export async function templateOverrides(): Promise<Map<string, TemplateOverride>> {
  if (cache && Date.now() - cache.at < 60_000) return cache.rows;
  const rows = new Map<string, TemplateOverride>();
  const res = await withService((c) =>
    c.query<TemplateOverride>("select key, subject, body, whatsapp_template, email_enabled, whatsapp_enabled from notification_templates"),
  );
  for (const r of res.rows) rows.set(r.key, r);
  cache = { at: Date.now(), rows };
  return rows;
}

export function clearTemplateCache(): void {
  cache = null;
}
