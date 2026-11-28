/** Milestone that ports a repo method (docs/specs/05-features.md; docs/plans/M1.md decision 6). */
export type Milestone = "M2" | "M3" | "M4";

/** Thrown by repo methods that M1 has not ported yet. */
export class NotPortedError extends Error {
  constructor(
    readonly method: string,
    readonly milestone: Milestone,
  ) {
    super(`repo.${method} is not ported yet (${milestone})`);
    this.name = "NotPortedError";
  }
}
