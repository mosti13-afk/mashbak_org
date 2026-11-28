import { describe, expect, it } from "vitest";
import { fit, rankJobs, wantsManagement } from "@/lib/match";

// Spec 7.10: transparent fit scoring (docs/plans/M3.md decision 10, task A1.1).

const job = (o: Partial<Parameters<typeof fit>[0]> & { id?: string } = {}) => ({
  id: "j", company_id: null as string | null, is_managerial: false, title: "Engineer", description: "Build things", insiders_count: 0, ...o,
});
const viewer = (o: Partial<Parameters<typeof fit>[1]> = {}) => ({ career_goals: [] as string[], headline: null as string | null, years_experience: null as number | null, sector: null as string | null, ...o });

describe("fit (7.10)", () => {
  it("followed company +3", () => {
    expect(fit(job({ company_id: "c1" }), viewer(), ["c1"])).toEqual({ score: 3, reasons: ["follow"] });
    expect(fit(job({ company_id: "c2" }), viewer(), ["c1"])).toEqual({ score: 0, reasons: [] });
  });

  it("management +2 only when the member wants management", () => {
    const m = job({ is_managerial: true });
    expect(fit(m, viewer({ career_goals: ["Move into management"] }), [])).toEqual({ score: 2, reasons: ["mgmt"] });
    expect(fit(m, viewer({ career_goals: ["دور إداري"] }), []).reasons).toEqual(["mgmt"]);
    // Only what the member chose (UX review 13 Nov 2026): years without a manager title are not a management goal
    expect(fit(m, viewer({ years_experience: 6, headline: "Senior engineer" }), []).reasons).toEqual([]);
    expect(fit(m, viewer({ years_experience: 22, headline: "VP R&D", career_goals: ["Helping other members"] }), []).score).toBe(0);
    expect(wantsManagement({ ...viewer(), current_interests: ["أول دور إداري"] })).toBe(true);
    expect(fit(m, viewer({ years_experience: 8, headline: "Engineering manager" }), []).score).toBe(0);
    expect(fit(m, viewer({ years_experience: 5 }), []).score).toBe(0);
    expect(fit(job(), viewer({ career_goals: ["management"] }), []).score).toBe(0);
    expect(wantsManagement(viewer({ career_goals: ["ניהול צוות"] }))).toBe(true);
  });

  it("sector in title or description +1", () => {
    expect(fit(job({ title: "Fintech analyst" }), viewer({ sector: "FinTech" }), [])).toEqual({ score: 1, reasons: ["sector"] });
    expect(fit(job({ description: "A role in fintech" }), viewer({ sector: "fintech" }), []).score).toBe(1);
    expect(fit(job(), viewer({ sector: "Health" }), []).score).toBe(0);
  });

  it("+1 per insider up to 3", () => {
    expect(fit(job({ insiders_count: 1 }), viewer(), [])).toEqual({ score: 1, reasons: ["insiders"] });
    expect(fit(job({ insiders_count: 7 }), viewer(), []).score).toBe(3);
  });

  it("at most two reasons, in rule order", () => {
    const all = fit(job({ company_id: "c", is_managerial: true, title: "Fintech lead", insiders_count: 2 }), viewer({ career_goals: ["lead a team"], sector: "fintech" }), ["c"]);
    expect(all.reasons).toEqual(["follow", "mgmt"]);
    expect(all.score).toBe(3 + 2 + 1 + 2);
    expect(fit(job({ company_id: "c", insiders_count: 2 }), viewer(), ["c"]).reasons).toEqual(["follow", "insiders"]);
  });

  it("ranks a fixed list", () => {
    const v = viewer({ sector: "data", career_goals: ["management"] });
    const list = [
      job({ id: "plain" }),
      job({ id: "insiders", insiders_count: 2 }),
      job({ id: "followed", company_id: "c" }),
      job({ id: "mgmt-data", is_managerial: true, title: "Data team lead" }),
      job({ id: "sector", title: "Data analyst" }),
    ];
    expect(rankJobs(list, v, ["c"]).map((r) => r.j.id)).toEqual(["followed", "mgmt-data", "insiders", "sector", "plain"]);
  });
});
