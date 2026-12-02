/** Comma-separated ids of the first-visit hints a member closed, kept for a year (review 16 Nov 2026, PERF-11). Here, not
 *  in the client component, so the server reads the real name (a constant imported from a "use client" file is a
 *  client reference on the server). */
export const HINTS_COOKIE = "mbk_hints";

/** Home's profile bar put away for two weeks on this device (PLAN D111) */
export const PROFILE_BAR_COOKIE = "mbk_pbar";
