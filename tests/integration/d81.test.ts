import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { putObject } from "@/server/storage";
import { cvTextFor, extractCvText, saveCvText } from "@/server/storage/cv-text";
import { as, expectDenied, makeMember, service } from "./helpers";

// PLAN D81: the text of a member's CV, read once from the PDF and kept in profile_cv_text, which only the member
// (and admins) can read and only the server writes. Used for the member's own job matches and Mashbakni.
afterAll(closePools);
const pdf = readFileSync("tests/fixtures/uploads/cv-text.pdf");

describe("CV text", () => {
  it("is read from the PDF", async () => {
    const text = await extractCvText(pdf);
    expect(text).toContain("Marketing Manager at Example Ltd");
    expect(await extractCvText(Buffer.from("%PDF-1.4 not really"))).toBe("");
  });

  it("is read once for a CV uploaded before D81, again when the file changes, and removed with the CV", async () => {
    const id = await makeMember();
    const file = `cvs/${id}/${randomUUID()}.pdf`;
    await putObject(file, pdf, "application/pdf");
    await service("update profiles set cv_file = $2 where id = $1", [id, file]);
    expect(await cvTextFor(id)).toContain("marketing campaigns");
    const [row] = (await service<{ body: string; cv_file: string }>("select body, cv_file from profile_cv_text where member_id = $1", [id])).rows;
    expect(row.cv_file).toBe(file);
    // stored: a second read does not open the file again (the stored text is returned as it is)
    await service("update profile_cv_text set body = 'stored' where member_id = $1", [id]);
    expect(await cvTextFor(id)).toBe("stored");
    // a new file is read again
    const next = `cvs/${id}/${randomUUID()}.pdf`;
    await putObject(next, pdf, "application/pdf");
    await service("update profiles set cv_file = $2 where id = $1", [id, next]);
    expect(await cvTextFor(id)).toContain("Marketing Manager");
    await saveCvText(id, null, null);
    expect((await service("select 1 from profile_cv_text where member_id = $1", [id])).rowCount).toBe(0);
  });

  it("only the member reads their own row; nobody writes it through the app role", async () => {
    const [a, b] = [await makeMember(), await makeMember()];
    await saveCvText(a, `cvs/${a}/x.pdf`, "Private CV text");
    expect((await as(a, "select body from profile_cv_text where member_id = $1", [a])).rows).toEqual([{ body: "Private CV text" }]);
    expect((await as(b, "select body from profile_cv_text where member_id = $1", [a])).rowCount).toBe(0);
    await expectDenied(as(b, "insert into profile_cv_text (member_id, body) values ($1, 'x')", [b]));
    await expectDenied(as(a, "update profile_cv_text set body = 'x' where member_id = $1", [a]));
    // not in any view other members read
    const cols = (await service<{ column_name: string }>("select column_name from information_schema.columns where table_name in ('member_profiles', 'assistant_members')")).rows.map((r) => r.column_name);
    expect(cols).not.toContain("body");
  });
});
