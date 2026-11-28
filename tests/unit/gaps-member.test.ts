import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { companyPeople, rotateInsiders } from "@/lib/insiders";
import { LIST_STEP, listWindow, orderBlocks } from "@/lib/page";
import type { Insider } from "@/lib/types";

// Design and docs gaps, member area. M3 (spec 7.4, CL-8): on a company page the members who turned "open to referrals"
// off are not part of the rotation: they come after every open member and carry no signal. M9: the window arithmetic of
// "Show more" on the jobs list and the directory.

const ins = (id: string, o: Partial<Insider> = {}): Insider => ({
  id, full_name_ar: id, full_name_en: id, avatar_url: null, headline: null, company: null,
  pending: 0, accepted: 0, answered: 0, total: 0, last_asked: null, ...o,
});
/** Stable uuid-shaped id (real viewers and companies are uuids). */
const uid = (s: string) => {
  const h = createHash("sha1").update(s).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const NOW = Date.parse("2026-11-11T10:00:00Z");

describe("companyPeople (M3, spec 7.4)", () => {
  // The load rows of company_insiders: only members open to referrals have one.
  const open = [
    ins(uid("new0")), ins(uid("new1")), ins(uid("new2")),
    ins(uid("responsive"), { total: 4, answered: 4, accepted: 3 }),
    ins(uid("busy"), { total: 5, pending: 3, answered: 1 }),
    ins(uid("steady"), { total: 4, answered: 1 }),
  ];
  const closed = ["closed0", "closed1", "closed2"].map((s) => ({ id: uid(s), name: s }));
  // The company's members as the directory returns them: open and closed mixed.
  const members = [closed[0], { id: open[0].id, name: "o0" }, { id: open[1].id, name: "o1" }, closed[1],
    ...open.slice(2).map((i, n) => ({ id: i.id, name: `o${n + 2}` })), closed[2]];

  it("closed-to-referrals members come after every open member, in the order given, and carry no signal", () => {
    for (let s = 0; s < 40; s++) {
      const out = companyPeople(members, open, { viewerId: uid(`viewer${s}`), context: uid(`company${s}`), day: "2026-11-11", now: NOW });
      expect(out).toHaveLength(members.length);
      const head = out.slice(0, open.length);
      const tail = out.slice(open.length);
      expect(head.every((p) => p.signal !== null)).toBe(true);
      expect(tail.map((p) => p.member.id)).toEqual(closed.map((c) => c.id));
      expect(tail.every((p) => p.signal === null)).toBe(true);
    }
  });

  it("the open members keep the rotateInsiders order for the same viewer, context and day", () => {
    let moved = 0;
    for (let s = 0; s < 40; s++) {
      const opts = { viewerId: uid(`viewer${s}`), context: uid(`company${s}`), day: "2026-11-11", now: NOW };
      const got = companyPeople(members, open, opts).filter((p) => p.signal !== null).map((p) => p.member.id);
      expect(got).toEqual(rotateInsiders(open, opts).map((i) => i.id));
      expect(companyPeople([...members].reverse(), [...open].reverse(), opts).filter((p) => p.signal !== null).map((p) => p.member.id)).toEqual(got);
      if (got.join() !== open.map((i) => i.id).join()) moved++;
    }
    expect(moved).toBeGreaterThanOrEqual(35); // a real shuffle, not the input order
  });

  it("returns the member rows with the signal of their load, and leaves the viewer out", () => {
    const viewer = { id: uid("viewer"), name: "me" };
    const out = companyPeople([viewer, ...members], [ins(viewer.id), ...open], { viewerId: viewer.id, context: uid("company"), day: "2026-11-11", now: NOW });
    expect(out.some((p) => p.member.id === viewer.id)).toBe(false);
    expect(out).toHaveLength(members.length);
    const signal = (key: string) => out.find((p) => p.member.id === uid(key))?.signal;
    expect([signal("new0"), signal("responsive"), signal("busy"), signal("steady"), signal("closed1")]).toEqual(["new", "responsive", "busy", "steady", null]);
    expect(out.find((p) => p.member.id === uid("new1"))?.member).toBe(members[2]); // the member row itself, not the load row
  });

  it("a load row for someone who is not in the member list is ignored", () => {
    const out = companyPeople(members, [...open, ins(uid("stranger"))], { viewerId: uid("viewer"), context: uid("company"), day: "2026-11-11", now: NOW });
    expect(out.map((p) => p.member.id)).not.toContain(uid("stranger"));
    expect(out).toHaveLength(members.length);
  });
});

describe("listWindow and orderBlocks (M9, Show more)", () => {
  it("shows 300 rows per step and asks for one row more", () => {
    expect(LIST_STEP).toBe(300);
    expect(listWindow(undefined)).toMatchObject({ more: 0, size: 300, fetch: 301 });
    expect(listWindow("0")).toMatchObject({ more: 0, size: 300, fetch: 301 });
    expect(listWindow("1")).toMatchObject({ more: 1, size: 600, fetch: 601 });
    expect(listWindow("4")).toMatchObject({ more: 4, size: 1500, fetch: 1501 });
  });

  it("clamps bad values: above 4 is 4, anything that is not a whole number from 0 up is 0", () => {
    for (const big of ["5", "99", "400"]) expect(listWindow(big)).toMatchObject({ more: 4, size: 1500, fetch: 1501 });
    for (const bad of ["-1", "1.5", "abc", "", " ", "2x", "0x2", "1e1", "99999999999999999999"]) {
      expect(listWindow(bad), JSON.stringify(bad)).toMatchObject({ more: 0, size: 300, fetch: 301 });
    }
  });

  it("has more only when the extra row came back, and never past the last step", () => {
    expect(listWindow(undefined).hasMore(301)).toBe(true);
    expect(listWindow(undefined).hasMore(300)).toBe(false);
    expect(listWindow(undefined).hasMore(0)).toBe(false);
    expect(listWindow("1").hasMore(601)).toBe(true);
    expect(listWindow("1").hasMore(600)).toBe(false);
    expect(listWindow("4").hasMore(1501)).toBe(false); // more stops at 4: a link there would lead to the same page
  });

  it("orders each block on its own, so rows already shown keep their place when more rows are added", () => {
    const reverse = (b: number[]) => [...b].reverse();
    expect(orderBlocks([0, 1, 2, 3, 4, 5, 6], reverse, 3)).toEqual([2, 1, 0, 5, 4, 3, 6]);
    expect(orderBlocks([], reverse, 3)).toEqual([]);
    const rows = Array.from({ length: 700 }, (_, n) => n);
    const first = orderBlocks(rows.slice(0, 300), reverse);
    const all = orderBlocks(rows, reverse);
    expect(all).toHaveLength(700);
    expect(all.slice(0, 300)).toEqual(first);
    expect([...all.slice(300, 600)].sort((a, z) => a - z)).toEqual(rows.slice(300, 600));
  });
});
