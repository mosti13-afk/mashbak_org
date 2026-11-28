/* What waits on the Admin team (review 16 Nov 2026, ADM-01 to ADM-04): pure rules, so the layout badges and the
   overview's "Needs you" row read the same numbers the same way. The query lives in `lib/data/pg/admin-attention.ts`. */

export interface AdminAttention {
  /** Applications waiting for a decision. */
  pending: number;
  /** Unread incoming WhatsApp messages (all conversations). */
  unreadWa: number;
  /** Sends that failed in the last 7 days. */
  failed7d: number;
  /** Open account deletion requests (Q31: done within 30 days). */
  deletion: number;
  /** Open deletion requests 21 days old or more: the badge turns red. */
  deletionLate: number;
  /** Mentor requests waiting for an admin. */
  mentors: number;
  /** Contact form messages with no answer (spam left out). */
  contact: number;
}

export const NO_ATTENTION: AdminAttention = { pending: 0, unreadWa: 0, failed7d: 0, deletion: 0, deletionLate: 0, mentors: 0, contact: 0 };

/** Days after which an open deletion request turns the members badge red (9 days left of the 30). */
export const DELETION_LATE_DAYS = 21;

export type AttentionKey = "pending" | "unreadWa" | "deletion" | "mentors" | "contact";

/** The overview's "Needs you" row, in this order, each hidden at zero (ADM-04). Failed sends have their own line above it (ADM-03). */
export function needsYou(a: AdminAttention): { key: AttentionKey; n: number; urgent: boolean }[] {
  const rows: { key: AttentionKey; n: number; urgent: boolean }[] = [
    { key: "pending", n: a.pending, urgent: false },
    { key: "unreadWa", n: a.unreadWa, urgent: false },
    { key: "deletion", n: a.deletion, urgent: a.deletionLate > 0 },
    { key: "mentors", n: a.mentors, urgent: false },
    { key: "contact", n: a.contact, urgent: false },
  ];
  return rows.filter((r) => r.n > 0);
}

/** Nav badges: the notifications item counts unread WhatsApp plus failed sends of 7 days (ADM-01); members counts open
 *  deletion requests, red when one is late (ADM-02). */
export function navBadges(a: AdminAttention) {
  return {
    notifications: a.unreadWa + a.failed7d,
    members: a.deletion,
    membersTone: a.deletionLate > 0 ? ("red" as const) : ("navy" as const),
  };
}
