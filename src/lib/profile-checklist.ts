import type { Profile } from "./types";

/** The three things a member should fill in before their first networking request. */
export type ChecklistStepKey = "photo" | "role" | "help";

/** Where each step lives in the profile editor (ids on the inputs in app/profile/page.tsx). */
export const CHECKLIST_ANCHORS: Record<ChecklistStepKey, string> = {
  photo: "f-avatar",
  role: "f-headline",
  help: "f-help",
};

export interface ChecklistStep {
  key: ChecklistStepKey;
  done: boolean;
  anchor: string;
}

export interface ProfileChecklist {
  steps: ChecklistStep[];
  doneCount: number;
  total: number;
  complete: boolean;
}

type ChecklistInput = Pick<Profile, "avatar_url" | "headline" | "company" | "company_id" | "help_offers">;

const filled = (s: string | null | undefined) => typeof s === "string" && s.trim().length > 0;

export function profileChecklist(p: ChecklistInput): ProfileChecklist {
  const done: Record<ChecklistStepKey, boolean> = {
    photo: filled(p.avatar_url),
    role: filled(p.headline) && (filled(p.company) || filled(p.company_id)),
    help: (p.help_offers ?? []).some(filled),
  };
  const steps = (Object.keys(CHECKLIST_ANCHORS) as ChecklistStepKey[]).map((key) => ({ key, done: done[key], anchor: CHECKLIST_ANCHORS[key] }));
  const doneCount = steps.filter((s) => s.done).length;
  return { steps, doneCount, total: steps.length, complete: doneCount === steps.length };
}

// ---------- "later" dismissal (httpOnly cookie holding the time the card may come back) ----------
export const CHECKLIST_COOKIE = "mb_checklist_later";
export const CHECKLIST_SNOOZE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Cookie value to store when the member taps «لاحقًا»: "<member id>:<epoch ms when the card shows again>". */
export function checklistHiddenUntil(memberId: string, now: number = Date.now()): string {
  return `${memberId}:${now + CHECKLIST_SNOOZE_DAYS * DAY_MS}`;
}

/**
 * True while the cookie says the card is snoozed for this member. A cookie left by another member
 * on the same browser, or a bad or tampered value, never hides it (nor for longer than the snooze window).
 */
export function isChecklistSnoozed(value: string | null | undefined, memberId: string, now: number = Date.now()): boolean {
  if (!value || !memberId) return false;
  const i = value.lastIndexOf(":");
  if (i <= 0 || value.slice(0, i) !== memberId) return false;
  const ms = value.slice(i + 1);
  if (!/^\d{1,16}$/.test(ms)) return false;
  const until = Number(ms);
  return until > now && until - now <= CHECKLIST_SNOOZE_DAYS * DAY_MS;
}

/** Which hint to show near the send button: photo and role together get the combined line. */
export type RequestHintKey = ChecklistStepKey | "photoRole";

export interface RequestHint {
  key: RequestHintKey;
  anchor: string;
}

/**
 * The hint near the send button: only before the first networking request, and only while the profile is
 * incomplete. Text and link follow the first missing step, so it never asks for something already filled in.
 */
export function requestHint(p: ChecklistInput, hasSentBefore: boolean): RequestHint | null {
  if (hasSentBefore) return null;
  const missing = profileChecklist(p).steps.filter((s) => !s.done);
  if (!missing.length) return null;
  const photoAndRole = missing.some((s) => s.key === "photo") && missing.some((s) => s.key === "role");
  return { key: photoAndRole ? "photoRole" : missing[0].key, anchor: missing[0].anchor };
}
