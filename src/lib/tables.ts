import { foldName } from "./fold";

// Table numbers at an event (PLAN D127, Mostafa 23 Dec 2026: "mix fields and companies, gender 50/50 as possible").
// Pure rules: how many tables, how many people at each, and who sits where. The database keeps the result (0058).

export const MAX_TABLES = 200;
export const MAX_SEATS = 100;

export interface TableSize { no: number; seats: number }
export interface Guest {
  id: string; gender?: string | null; company?: string | null;
  sector?: string | null; sector_2?: string | null; sector_3?: string | null;
  /** Has a table now: when places are short, these people keep a place before anyone new gets one */
  seated?: boolean;
}

/** Tables of the same size for this many people; `count` asks for more tables than needed. Tables in `kept` (number to
 *  people who stay there) keep their number and enough places; the other numbers are the lowest free ones. */
export function layout(people: number, seats: number, count?: number | null, kept: Map<number, number> = new Map()): TableSize[] {
  const tables = [...kept].map(([no, n]) => ({ no, seats: Math.max(seats, n) }));
  let places = tables.reduce((n, t) => n + t.seats, 0);
  for (let no = 1; places < people || tables.length < Math.max(1, count ?? 0); no++) {
    if (kept.has(no)) continue;
    tables.push({ no, seats });
    places += seats;
  }
  return tables.sort((a, b) => a.no - b.no);
}

/** How many sit at each table so that free places are shared evenly and no table is left nearly empty. `taken` is who
 *  already sits there and stays. People beyond the places are left out. */
export function spread(people: number, tables: TableSize[], taken: Map<number, number> = new Map()): Map<number, number> {
  const at = new Map(tables.map((t) => [t.no, taken.get(t.no) ?? 0]));
  for (let i = 0; i < people; i++) {
    let best: TableSize | null = null;
    let free = 0;
    for (const t of tables) {
      const f = t.seats - at.get(t.no)!;
      if (f > free) { best = t; free = f; }
    }
    if (!best) break;
    at.set(best.no, at.get(best.no)! + 1);
  }
  return at;
}

/** "14 tables of 9, 3 of 8": the sizes of a spread, the largest first. */
export function sizes(at: Map<number, number>): { people: number; tables: number }[] {
  const by = new Map<number, number>();
  for (const n of at.values()) by.set(n, (by.get(n) ?? 0) + 1);
  return [...by].map(([people, tables]) => ({ people, tables })).sort((a, b) => b.people - a.people);
}

// What a table costs. The gender gap is squared, so it is shared by all tables before one is left lopsided; two people
// from one company weigh more than two from one field, because a field such as high-tech repeats at every table anyway.
const GENDER = 3;
const COMPANY = 8;
const FIELD = 2;

interface Side { gap: number; company: Map<string, number>; field: Map<string, number> }
/** g: 1 for a woman, -1 for a man, 0 when not known */
interface P { id: string; g: number; c: string; f: string[]; seated: boolean }

const bump = (m: Map<string, number>, k: string, by: 1 | -1) => { if (k) m.set(k, (m.get(k) ?? 0) + by); };
function put(s: Side, p: P, by: 1 | -1) {
  s.gap += p.g * by;
  bump(s.company, p.c, by);
  for (const f of p.f) bump(s.field, f, by);
}
const pairs = (m: Map<string, number>) => { let n = 0; for (const x of m.values()) n += (x * (x - 1)) / 2; return n; };
const cost = (s: Side) => GENDER * s.gap ** 2 + COMPANY * pairs(s.company) + FIELD * pairs(s.field);
/** How the cost of a table changes when `out` leaves it and `into` takes the place. */
function change(s: Side, out: P, into: P): number {
  const gap = s.gap - out.g + into.g;
  let d = GENDER * (gap ** 2 - s.gap ** 2);
  if (out.c !== into.c) {
    if (into.c) d += COMPANY * (s.company.get(into.c) ?? 0);
    if (out.c) d -= COMPANY * (s.company.get(out.c)! - 1);
  }
  for (const f of into.f) if (!out.f.includes(f)) d += FIELD * (s.field.get(f) ?? 0);
  for (const f of out.f) if (!into.f.includes(f)) d -= FIELD * (s.field.get(f)! - 1);
  return d;
}

/** The longest a spread may work on the mix: the server answers nobody else meanwhile. */
const BUDGET_MS = 400;

/**
 * Who sits where: registration id to table number. People in `fixed` stay where they are; the rest are shuffled into the
 * places of `spread`, then pairs trade places while that improves the mix. The best of a few shuffles is kept. People
 * beyond the places are not in the answer; those without a table now are left out first.
 */
export function allocate(guests: Guest[], tables: TableSize[], fixed: Map<string, number> = new Map(), random: () => number = Math.random): Map<string, number> {
  const people = guests.map((g): P => ({
    id: g.id, g: g.gender === "female" ? 1 : g.gender === "male" ? -1 : 0, c: foldName(g.company),
    f: [...new Set([g.sector, g.sector_2, g.sector_3].map(foldName).filter(Boolean))], seated: !!g.seated,
  }));
  const stay = people.filter((p) => fixed.has(p.id));
  const move = people.filter((p) => !fixed.has(p.id));
  const taken = new Map<number, number>();
  for (const p of stay) taken.set(fixed.get(p.id)!, (taken.get(fixed.get(p.id)!) ?? 0) + 1);
  const target = spread(move.length, tables, taken);
  const places = tables.flatMap((t) => Array<number>(Math.max(0, target.get(t.no)! - (taken.get(t.no) ?? 0))).fill(t.no));

  const until = Date.now() + BUDGET_MS;
  let best: { at: number[]; who: P[]; total: number } | null = null;
  for (let round = 0; round < 4 && (!best || Date.now() < until); round++) {
    const who = shuffle(shuffle(move, random).sort((a, b) => Number(b.seated) - Number(a.seated)).slice(0, places.length), random);
    const at = [...places];
    const side = new Map<number, Side>(tables.map((t) => [t.no, { gap: 0, company: new Map(), field: new Map() }]));
    for (const p of stay) { const s = side.get(fixed.get(p.id)!); if (s) put(s, p, 1); }
    who.forEach((p, i) => put(side.get(at[i])!, p, 1));
    for (let better = true; better;) {
      better = false;
      for (let i = 0; i < who.length && Date.now() < until; i++) for (let j = i + 1; j < who.length; j++) {
        if (at[i] === at[j]) continue;
        const [a, b, x, y] = [side.get(at[i])!, side.get(at[j])!, who[i], who[j]];
        if (change(a, x, y) + change(b, y, x) >= 0) continue;
        put(a, x, -1); put(b, y, -1); put(a, y, 1); put(b, x, 1);
        [at[i], at[j]] = [at[j], at[i]];
        better = true;
      }
      if (Date.now() >= until) break;
    }
    const total = [...side.values()].reduce((n, s) => n + cost(s), 0);
    if (!best || total < best.total) best = { at, who, total };
  }
  const out = new Map(stay.map((p) => [p.id, fixed.get(p.id)!]));
  best!.who.forEach((p, i) => out.set(p.id, best!.at[i]));
  return out;
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
