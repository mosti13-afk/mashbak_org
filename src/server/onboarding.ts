import "server-only";
import { withService } from "@/server/db";

// Onboarding answers (product decision 11 Nov 2026). onboarded_at is a protected profile column (docs/plans/M3.md,
// protect_profile_columns) and current_interests is not in the member's own patch, so both are written through the
// service pool after the action's session check, like the profile file columns (decision 9).

/** The app tour was finished or skipped (PLAN D91): it no longer opens by itself. */
export async function completeTour(memberId: string): Promise<void> {
  await withService((c) => c.query("update profiles set tour_done_at = coalesce(tour_done_at, now()) where id = $1", [memberId]));
}

/** Marks the member as onboarded; `challenges` (when given) replaces profiles.current_interests, which Mashbakni reads. */
export async function completeOnboarding(memberId: string, challenges?: string[]): Promise<void> {
  await withService(async (c) => {
    if (challenges) await c.query("update profiles set current_interests = $2, onboarded_at = coalesce(onboarded_at, now()) where id = $1", [memberId, challenges]);
    else await c.query("update profiles set onboarded_at = coalesce(onboarded_at, now()) where id = $1", [memberId]);
  });
}
