import type { Profile } from "./types";

// PLAN D118 (Mostafa, 7 Dec 2026: "we can ask them once about it ... We don't have to ask them every time"). The CV may
// be passed to a partner company or an employer, for a specific job, only with the member's consent; the member gives
// it once and can change it at any time on the profile's private CV part. Pure.

type V = Pick<Profile, "cv_share" | "cv_file" | "cv_url">;

/** Home asks once: a member with a CV who has not answered yet. */
export const askCvShare = (v: V): boolean => v.cv_share == null && !!(v.cv_file || v.cv_url);

/**
 * The switch on the CV part, saved: the answer to record, or null when nothing changes. A member who never answered
 * and leaves it off stays "not answered", so saving a new phone number is not taken as a no.
 */
export function cvShareChange(current: boolean | null | undefined, ticked: boolean): boolean | null {
  return ticked === (current === true) ? null : ticked;
}

/** The answer from Home's card: "yes" or "no", anything else is not an answer. */
export const cvShareAnswer = (raw: unknown): boolean | null => (raw === "yes" ? true : raw === "no" ? false : null);

/** The state the profile form showed, sent back in a hidden field: "1" yes, "0" no, "" not answered. */
export const cvShareShown = (v: boolean | null | undefined): string => (v === true ? "1" : v === false ? "0" : "");
export const cvShareFromShown = (raw: unknown): boolean | null => (raw === "1" ? true : raw === "0" ? false : null);
