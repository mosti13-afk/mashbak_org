import type { Connection, EventItem, MiniProfile, Profile, Registration } from "./types";

/** Public fields only, plus whether the peer accepts networking requests (as on the member page). */
export type MetPeerPublic = MiniProfile & { open_to_chats: boolean };

/* «تعرّفت عليهم؟»: who checked in to the same event. The same rules live in SQL
   (supabase/migrations/0007_met_at_event.sql, event_checked_in_peers); keep both in step. */

export const MET_WINDOW_DAYS = 14;

/** The list is open from the viewer's check-in until 14 days after the event ends (or starts, without an end). */
export function metWindowOpen(event: Pick<EventItem, "starts_at" | "ends_at">, checkedInAt: string | null | undefined, now = Date.now()) {
  if (!checkedInAt || Date.parse(checkedInAt) > now) return false;
  const end = Date.parse(event.ends_at || event.starts_at);
  return now <= end + MET_WINDOW_DAYS * 86_400_000;
}

const checkedIn = (r: Registration) => !!r.checked_in_at && r.status !== "cancelled";

/** Members who checked in to `eventId` and opted in, as seen by `viewerId`. Only public fields. */
export function checkedInPeers(
  input: { eventId: string; viewerId: string; event: Pick<EventItem, "id" | "starts_at" | "ends_at" | "status"> | null | undefined; registrations: Registration[]; profiles: Profile[] },
  now = Date.now(),
): MetPeerPublic[] {
  const { eventId, viewerId, event, registrations, profiles } = input;
  if (!event || event.id !== eventId || event.status !== "published") return [];
  const viewer = profiles.find((p) => p.id === viewerId);
  if (!viewer || !(viewer.status === "active" || viewer.role === "admin") || !viewer.show_at_events) return [];
  const mine = registrations.find((r) => r.event_id === eventId && r.member_id === viewerId && checkedIn(r));
  if (!mine || !metWindowOpen(event, mine.checked_in_at, now)) return [];
  const ids = new Set(registrations.filter((r) => r.event_id === eventId && r.member_id !== viewerId && checkedIn(r)).map((r) => r.member_id));
  return profiles
    .filter((p) => ids.has(p.id) && p.status === "active" && p.show_at_events === true)
    .sort((a, b) => a.full_name_ar.localeCompare(b.full_name_ar, "ar") || a.full_name_en.localeCompare(b.full_name_en))
    .map((p) => ({ id: p.id, full_name_ar: p.full_name_ar, full_name_en: p.full_name_en, avatar_url: p.avatar_url, headline: p.headline, company: p.company, open_to_chats: p.open_to_chats !== false }));
}

/** What a peer's row offers the viewer. A declined request shows nothing (never "sent"), and no button
    for a peer who is not open to networking requests, same as the member page. */
export function metPeerAction(peer: { open_to_chats: boolean; connection: Pick<Connection, "status" | "requester_id" | "recipient_id"> | null }, viewerId: string) {
  const c = peer.connection;
  if (!c) return peer.open_to_chats ? "request" : null;
  if (c.status === "accepted") return "connected";
  if (c.status === "pending") return c.recipient_id === viewerId ? "incoming" : c.requester_id === viewerId ? "sent" : null;
  return null;
}
