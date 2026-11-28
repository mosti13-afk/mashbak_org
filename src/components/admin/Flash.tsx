import { Notice } from "@/components/ui";
import type { AdminDict } from "@/i18n/admin";

type Q = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The ?saved=1, ?deleted=1 and ?error=1 notices the admin actions redirect with. */
export function Flash({ q, A }: { q: Q; A: AdminDict }) {
  if (one(q.error)) return <Notice tone="red">{A.ui.error}</Notice>;
  if (one(q.deleted)) return <Notice>{A.ui.deleted}</Notice>;
  if (one(q.saved)) return <Notice>{A.ui.saved}</Notice>;
  return null;
}
