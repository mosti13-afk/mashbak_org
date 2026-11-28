import "server-only";
import { withService } from "@/server/db";
import { mediaUrl, objectFromMediaUrl } from "./names";

// Profile file columns written through the service pool after a session check (docs/plans/M3.md decisions 1 and 9):
// members cannot write avatar_url or cv_file themselves, so nobody can point a profile at another member's file.

/** Sets profiles.avatar_url for the stored object, or clears it (null); returns the previous object name (to delete). */
export async function setAvatar(memberId: string, object: string | null): Promise<string | null> {
  return withService(async (c) => {
    const prev = (await c.query<{ avatar_url: string | null }>("select avatar_url from profiles where id = $1 for update", [memberId])).rows[0];
    if (!prev) throw new Error("setAvatar: unknown member");
    await c.query("update profiles set avatar_url = $2 where id = $1", [memberId, object ? mediaUrl(object) : null]);
    const old = objectFromMediaUrl(prev.avatar_url);
    return old && old !== object && old.startsWith(`avatars/${memberId}/`) ? old : null;
  });
}

/**
 * Sets or clears profiles.cv_file. Returns the previous object name only when it may be deleted: replaced and no
 * referral request points at it. The reference check runs under the profile row lock (FOR UPDATE), and
 * request_referral reads cv_file FOR SHARE, so a request that copied the old object has committed before the check
 * and one that has not yet read it will see the new object (review R5).
 */
export async function setCvFile(memberId: string, object: string | null): Promise<string | null> {
  return withService(async (c) => {
    const prev = (await c.query<{ cv_file: string | null }>("select cv_file from profiles where id = $1 for update", [memberId])).rows[0];
    if (!prev) throw new Error("setCvFile: unknown member");
    await c.query("update profiles set cv_file = $2 where id = $1", [memberId, object]);
    if (!prev.cv_file || prev.cv_file === object) return null;
    const used = (await c.query<{ x: boolean }>("select exists (select 1 from referral_requests where cv_file = $1) as x", [prev.cv_file])).rows[0].x;
    return used ? null : prev.cv_file;
  });
}

/** Sets events.cover_url to the stored object and writes the admin's audit row (event.save with cover: true; security
 *  review 11 Nov); returns the previous cover object (null when external or none), undefined for an unknown event. */
export async function setEventCover(eventId: string, object: string, actorId: string): Promise<string | null | undefined> {
  return withService(async (c) => {
    const prev = (await c.query<{ cover_url: string | null }>("select cover_url from events where id = $1 for update", [eventId])).rows[0];
    if (!prev) return undefined;
    await c.query("update events set cover_url = $2 where id = $1", [eventId, mediaUrl(object)]);
    await c.query("insert into audit_log (actor, action, detail) values ($1, 'event.save', $2::jsonb)", [actorId, JSON.stringify({ id: eventId, cover: true })]);
    const old = objectFromMediaUrl(prev.cover_url);
    return old && old !== object ? old : null;
  });
}

/** Event status for the cover route: published covers are public, others admin-only. */
/** An event's status, and whether it belongs to a closed group (its cover is then for signed-in members only). */
export async function eventStatus(eventId: string): Promise<{ status: string; closed: boolean } | null> {
  return withService(async (c) => (await c.query<{ status: string; closed: boolean }>(
    `select e.status::text as status, exists (select 1 from programs p where p.id = e.program_id and p.is_group and p.group_closed) as closed
       from events e where e.id = $1`, [eventId])).rows[0] ?? null);
}

/** The member's own CV for /api/cv/me and the admin CV route. */
export async function profileCv(memberId: string): Promise<{ cv_file: string | null; cv_url: string | null } | null> {
  return withService(async (c) =>
    (await c.query<{ cv_file: string | null; cv_url: string | null }>("select cv_file, cv_url from profiles where id = $1", [memberId])).rows[0] ?? null,
  );
}
