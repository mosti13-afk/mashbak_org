import { describe, expect, it } from "vitest";
import { DRAFT_MAX, findDrafts } from "@/lib/drafts";

const A = "6b4bbd78-b6fa-5c82-8901-5e82707f55e2";
const B = "33b72117-6fc3-5e4d-be1a-ffba05666e24";

describe("findDrafts", () => {
  it("finds a draft and the member it greets, among several suggested members", () => {
    const text = `أنسب الأسماء:\n\n- [مجد عودة](/ar/app/members/${A}): مدير هندسة.\n- [عمر خطيب](/ar/app/members/${B}): Engineering Manager.\n\nهذه رسالة تواصل مقترحة لمجد:\n\n«مرحباً مجد، أنا يوسف، Senior Data Engineer في Check Point من حيفا. سأكون ممتناً لو أتيحت لي 20 دقيقة.»`;
    const d = findDrafts(text);
    expect(d).toHaveLength(1);
    expect(d[0].to).toEqual({ id: A, name: "مجد عودة" });
    expect(d[0].text.startsWith("مرحباً مجد")).toBe(true);
  });

  it("uses the only member mentioned when the draft names nobody", () => {
    const d = findDrafts(`- [Suggested member](/en/app/members/${A})\n\n«Hello, I would like to hear about your career path and your advice.»`);
    expect(d[0].to?.id).toBe(A);
  });

  it("does not offer a member who is only linked after the draft", () => {
    const d = findDrafts(`سناء مهندسة في NVIDIA. هذه مسودة قصيرة:\n\n«مرحبا سناء، أنا يوسف نصّار، مهندس بيانات أول في Check Point من حيفا، وعضو في مشبك.»\n\nنصيحة: [مجد عودة](/ar/app/members/${A}) خيار مفيد أيضًا.`);
    expect(d).toHaveLength(1);
    expect(d[0].to).toBeUndefined();
  });

  it("matches a first name only as a whole word, never inside another word", () => {
    // review 11 Nov 2026: "عليك" (you) contains "علي", and a draft greeting سناء (not linked) was offered to علي
    const d = findDrafts(`سناء مهندسة في NVIDIA، و[علي حسن](/ar/app/members/${A}) مدير منتجات.\n\nمسودة لسناء:\n\n«مرحبا سناء، أتمنى ألا أثقل عليك، أنا مهندس بيانات وأودّ سماع نصيحتك حول الانتقال إلى إدارة المنتجات.»`);
    expect(d).toHaveLength(1);
    expect(d[0].to).toBeUndefined();
    expect(findDrafts(`- [Ali Hasan](/en/app/members/${A})\n- [Omar Khatib](/en/app/members/${B})\n\nA message you could send:\n\n«Hi Alice, I would love to hear how you moved into product management.»`)[0].to).toBeUndefined();
  });

  it("gives the only linked member a draft that greets nobody by name, in every language and spelling", () => {
    for (const greet of ["مرحباً،", "أهلًا،", "Good morning,", "שלום רב,"]) {
      expect(findDrafts(`- [مجد عودة](/ar/app/members/${A})\n\n«${greet} أودّ التعرّف على مسارك المهني وسماع نصيحتك في الانتقال إلى الإدارة.»`)[0].to?.id).toBe(A);
    }
  });

  it("still finds the recipient with an Arabic prefix in the line that introduces the draft", () => {
    const d = findDrafts(`- [مجد عودة](/ar/app/members/${A})\n- [عمر خطيب](/ar/app/members/${B})\n\nهذه رسالة مقترحة لعمر:\n\n«مرحبًا، أودّ التعرّف على مسارك المهني وسماع نصيحتك في الانتقال إلى الإدارة.»`);
    expect(d[0].to?.id).toBe(B);
  });

  it("offers no recipient when it is ambiguous", () => {
    const d = findDrafts(`[مجد عودة](/ar/app/members/${A}) و[عمر خطيب](/ar/app/members/${B})\n\n«مرحبًا، أودّ التعرّف على مسارك المهني وسماع نصيحتك في الانتقال إلى الإدارة.»`);
    expect(d).toHaveLength(1);
    expect(d[0].to).toBeUndefined();
  });

  it("ignores short quotes, strips markdown and cuts at the field limit", () => {
    expect(findDrafts("قال «شكرًا» ثم مضى")).toHaveLength(0);
    const long = `«مرحبًا [مجد عودة](/ar/app/members/${A})، **أهلًا** ${"كلمة ".repeat(150)}»`;
    const d = findDrafts(long);
    expect(d[0].text).not.toContain("](");
    expect(d[0].text).not.toContain("**");
    expect(d[0].text.length).toBeLessThanOrEqual(DRAFT_MAX);
  });

  it("returns nothing for an answer without a draft or with an unclosed mark", () => {
    expect(findDrafts("لا توجد رسالة هنا")).toEqual([]);
    expect(findDrafts("«رسالة لم تُغلق أبدًا وطولها أكثر من أربعين حرفًا بالتأكيد")).toEqual([]);
  });
});
