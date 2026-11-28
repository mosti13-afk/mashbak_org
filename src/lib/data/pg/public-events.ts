import "server-only";
import type { EventWithStats } from "@/lib/types";
import { withService } from "@/server/db";
import { plain, UUID } from "./map";

// A cancelled event on the public site (review 16 Nov 2026, SEO-12): links already shared on Instagram or WhatsApp keep
// working and say the event was cancelled, instead of "page not found". Row-level security shows signed-out visitors
// published events only, so this one read runs as the service and applies the same rule the policy applies to a
// visitor: an event of a closed group stays hidden. No counts, no registration and never the online link.
export async function publicCancelledEvent(id: string): Promise<EventWithStats | null> {
  if (!UUID.test(id)) return null;
  const row = (
    await withService((c) =>
      c.query(
        `select e.* from events e
          where e.id = $1 and e.status = 'cancelled'
            and not exists (select 1 from programs p where p.id = e.program_id and p.is_group and p.group_closed)`,
        [id],
      ),
    )
  ).rows[0];
  if (!row) return null;
  return { ...plain<EventWithStats>(row), online_url: null, registered_count: 0, waitlist_count: 0, my_registration: null };
}
