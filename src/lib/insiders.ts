import { jerusalemToday } from "@/lib/schemas/application";
import type { Insider } from "./types";

/*
 * Fair rotation of insiders (spec 7.4), ported from H/06-source-code/src/lib/insiders.ts (docs/plans/M3.md decision 10).
 * The order is a weighted shuffle seeded by viewer + context + day: it is stable while you look at a page today, different
 * for each member and each job, and it changes tomorrow. Weights favour people who are not already busy (few pending
 * requests), who answer requests, and who were not asked recently, so nobody gets flooded and new members get a turn.
 * Change from the reference: the default day is today in Asia/Jerusalem, so the order changes at Israeli midnight.
 */

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

/** Seeded value in [0, 1) for a string (FNV-1a); also used for the daily "people worth meeting" order. */
export const dayHash = hash;

export function insiderWeight(i: Insider, now = Date.now()) {
  const busy = 1 / Math.pow(1 + i.pending, 1.6);
  const answerRate = (i.answered + 1) / (i.total - i.pending + 2); // smoothed: new people start at 0.5
  const responsive = 0.45 + 0.55 * Math.min(1, answerRate);
  const days = i.last_asked ? (now - Date.parse(i.last_asked)) / 864e5 : 30;
  const rested = 0.6 + 0.4 * Math.min(1, days / 14);
  return busy * responsive * rested;
}

export function rotateInsiders<T extends Insider>(list: T[], opts: { viewerId: string; context: string; day?: string; exclude?: string[]; now?: number }): T[] {
  const day = opts.day ?? jerusalemToday();
  const skip = new Set([opts.viewerId, ...(opts.exclude ?? [])]);
  return list
    .filter((i) => !skip.has(i.id))
    .map((i) => {
      // Efraimidis-Spirakis weighted sampling: key = u^(1/w), highest first
      const u = Math.max(1e-9, hash(`${opts.viewerId}|${opts.context}|${day}|${i.id}`));
      return { i, k: Math.pow(u, 1 / Math.max(0.01, insiderWeight(i, opts.now))) };
    })
    .sort((a, b) => b.k - a.k)
    .map((x) => x.i);
}

export type InsiderSignal = "new" | "responsive" | "busy" | "steady";

/** A short, honest line about how this insider usually responds. */
export function insiderSignal(i: Insider): InsiderSignal {
  if (i.total === 0) return "new";
  if (i.pending >= 3) return "busy";
  const decided = i.total - i.pending;
  return decided > 0 && i.answered / decided >= 0.7 ? "responsive" : "steady";
}

/**
 * The people on a company page (spec 7.4). Members open to referrals come first, in the fair daily rotation, each with
 * a signal; members who turned referrals off are not rotated: they follow in the order given, with no signal (as the
 * reference page lists them). `insiders` are the load rows of repo.companyInsiders, which returns only members open to
 * referrals, so a member without a load row is not open. The viewer is left out.
 */
export function companyPeople<M extends { id: string }>(
  members: M[],
  insiders: Insider[],
  opts: { viewerId: string; context: string; day?: string; now?: number },
): { member: M; signal: InsiderSignal | null }[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const open = rotateInsiders(insiders.filter((i) => byId.has(i.id)), opts);
  const rotated = new Set(open.map((i) => i.id));
  return [
    ...open.map((i) => ({ member: byId.get(i.id)!, signal: insiderSignal(i) })),
    ...members.filter((m) => m.id !== opts.viewerId && !rotated.has(m.id)).map((m) => ({ member: m, signal: null })),
  ];
}
