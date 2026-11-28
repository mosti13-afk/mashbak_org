import { describe, expect, it } from "vitest";
import { AskReplySchema, AskSchema, AskStatusSchema } from "@/lib/schemas/asks";

// M6, CL-10 (asks part): asks and offers validation (docs/plans/M4.md decision 1, task A1.5).

const ID = "6f1c2d3e-4a5b-4c6d-8e7f-001122334455";
const ask = (o: Record<string, string> = {}) => AskSchema.safeParse({ kind: "ask", title: "Looking for a product mentor", ...o });

describe("AskSchema", () => {
  it("accepts an ask and an offer, trims the title, defaults the body", () => {
    const r = ask({ title: "   Looking for a product mentor  " });
    expect(r.success && r.data).toEqual({ kind: "ask", title: "Looking for a product mentor", body: "", tags: [] });
    expect(ask({ kind: "offer" }).success).toBe(true);
    expect(ask({ kind: "job" }).success).toBe(false);
  });

  it("title is 5 to 140 characters after trimming", () => {
    expect(ask({ title: "abcd" }).success).toBe(false);
    expect(ask({ title: "  abcd  " }).success).toBe(false);
    expect(ask({ title: "abcde" }).success).toBe(true);
    expect(ask({ title: "x".repeat(140) }).success).toBe(true);
    expect(ask({ title: "x".repeat(141) }).success).toBe(false);
  });

  it("body is at most 3000 characters", () => {
    expect(ask({ body: "x".repeat(3000) }).success).toBe(true);
    expect(ask({ body: "x".repeat(3001) }).success).toBe(false);
  });

  it("tags split on commas, the Arabic comma and new lines; trimmed, empties dropped, de-duplicated", () => {
    const r = ask({ tags: " Product, Finance ،CV\nProduct,, " });
    expect(r.success && r.data.tags).toEqual(["Product", "Finance", "CV"]);
  });

  // Review A4: tags are normalised (first 6 kept, each cut to 40) instead of refusing the whole post.
  it("keeps the first 6 tags and cuts each to 40 characters", () => {
    const six = ask({ tags: "a,b,c,d,e,f,g,h" });
    expect(six.success && six.data.tags).toEqual(["a", "b", "c", "d", "e", "f"]);
    const long = ask({ tags: `${"x".repeat(41)}, ${"y".repeat(40)}` });
    expect(long.success && long.data.tags).toEqual(["x".repeat(40), "y".repeat(40)]);
    const dup = ask({ tags: `${"z".repeat(45)},${"z".repeat(40)}` });
    expect(dup.success && dup.data.tags).toEqual(["z".repeat(40)]);
  });

  // Review A5: the browser's maxLength counts a line break as one character, the form posts it as CRLF.
  it("counts a CRLF line break in the body as one character", () => {
    const body = `${"x".repeat(1500)}\r\n${"y".repeat(1499)}`;
    const r = ask({ body });
    expect(r.success && r.data.body).toBe(`${"x".repeat(1500)}\n${"y".repeat(1499)}`);
    expect(ask({ body: `${"x".repeat(1500)}\r\n${"y".repeat(1500)}` }).success).toBe(false);
  });
});

describe("AskReplySchema", () => {
  it("message is 2 to 1500 characters after trimming", () => {
    expect(AskReplySchema.safeParse({ ask_id: ID, message: " a " }).success).toBe(false);
    expect(AskReplySchema.safeParse({ ask_id: ID, message: "ok" }).success).toBe(true);
    expect(AskReplySchema.safeParse({ ask_id: ID, message: "x".repeat(1500) }).success).toBe(true);
    expect(AskReplySchema.safeParse({ ask_id: ID, message: "x".repeat(1501) }).success).toBe(false);
  });

  it("counts a CRLF line break in the message as one character (review A5)", () => {
    const r = AskReplySchema.safeParse({ ask_id: ID, message: `${"x".repeat(749)}\r\n${"y".repeat(750)}` });
    expect(r.success && r.data.message).toBe(`${"x".repeat(749)}\n${"y".repeat(750)}`);
  });

  it("needs a uuid post id", () => {
    expect(AskReplySchema.safeParse({ ask_id: "1", message: "Happy to help" }).success).toBe(false);
  });
});

describe("AskStatusSchema", () => {
  it("open or closed only", () => {
    expect(AskStatusSchema.safeParse({ id: ID, status: "closed" }).success).toBe(true);
    expect(AskStatusSchema.safeParse({ id: ID, status: "open" }).success).toBe(true);
    expect(AskStatusSchema.safeParse({ id: ID, status: "deleted" }).success).toBe(false);
  });
});
