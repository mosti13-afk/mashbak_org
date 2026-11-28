import { describe, expect, it } from "vitest";
import { ADMIN_PAGE, pageSlice } from "@/lib/page";

// Admin lists are paged, 30 rows a page (site review, 13 Nov 2026).
describe("pageSlice", () => {
  const rows = Array.from({ length: 75 }, (_, i) => i + 1);

  it("gives the first page by default, with the positions of its first and last row", () => {
    expect(ADMIN_PAGE).toBe(30);
    expect(pageSlice(rows, undefined)).toMatchObject({ page: 1, pages: 3, total: 75, from: 1, to: 30 });
    expect(pageSlice(rows, undefined).rows).toEqual(rows.slice(0, 30));
  });

  it("gives the page asked for; the last page holds what is left", () => {
    expect(pageSlice(rows, "2")).toMatchObject({ page: 2, from: 31, to: 60 });
    const last = pageSlice(rows, "3");
    expect(last).toMatchObject({ page: 3, from: 61, to: 75 });
    expect(last.rows).toEqual(rows.slice(60));
  });

  it.each(["0", "-1", "abc", "1.5", "2 ", "", "9999999"])("treats %j as the first page", (raw) => {
    expect(pageSlice(rows, raw).page).toBe(1);
  });

  it("a page past the end is the last page", () => {
    expect(pageSlice(rows, "99")).toMatchObject({ page: 3, from: 61, to: 75 });
  });

  it("an empty list is one empty page", () => {
    expect(pageSlice([], "4")).toEqual({ page: 1, pages: 1, total: 0, from: 0, to: 0, rows: [] });
  });
});
