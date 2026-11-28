import { describe, expect, it } from "vitest";
import { waLink } from "@/lib/format";
import { waOpening } from "@/lib/wa-opening";

// The first WhatsApp message after a chat request is accepted (PLAN D76): who is writing, where they work, and a
// next step; one wording for the member who asked, another for the member who accepted.
const rana = { full_name_ar: "رنا أبو أحمد", full_name_en: "Rana Abu Ahmad", headline: "QA Group Lead", company: "Intel" };
const majd = { full_name_ar: "مجد خوري", full_name_en: "Majd Khoury", headline: "Software Engineer", company: "Wix" };

describe("waOpening", () => {
  it("the member who asked greets by first name, says who they are and thanks for the acceptance", () => {
    expect(waOpening("ar", rana, majd, true)).toBe("مرحبًا مجد، معك رنا أبو أحمد، QA Group Lead في Intel. تواصلنا عبر مشبك، وشكرًا على قبول طلب التشبيك. متى يناسبك أن نتحدث؟");
    expect(waOpening("en", rana, majd, true)).toBe("Hi Majd, this is Rana Abu Ahmad, QA Group Lead at Intel. We connected on Mashbak, and thank you for accepting my chat request. When would be a good time to talk?");
    expect(waOpening("he", rana, majd, true)).toContain("תודה על אישור בקשת השיחה");
  });

  it("the member who accepted says so instead of thanking", () => {
    const text = waOpening("ar", majd, rana, false);
    expect(text).toBe("مرحبًا رنا، معك مجد خوري، Software Engineer في Wix. تواصلنا عبر مشبك، وقبلت طلب التشبيك. متى يناسبك أن نتحدث؟");
    expect(text).not.toContain("شكرًا");
  });

  it("leaves out the work that the profile does not have, and never leaves a placeholder", () => {
    expect(waOpening("ar", { ...rana, company: null }, majd, true)).toContain("معك رنا أبو أحمد، QA Group Lead. ");
    expect(waOpening("ar", { ...rana, headline: " ", company: "Intel" }, majd, true)).toContain("معك رنا أبو أحمد. ");
    for (const l of ["ar", "en", "he"] as const) for (const asked of [true, false]) expect(waOpening(l, rana, majd, asked)).not.toMatch(/[{}]/);
    // no name on one side: the short sentence
    expect(waOpening("ar", { full_name_ar: null, full_name_en: null }, majd, true)).toBe("مرحبًا، تواصلنا عبر مشبك");
  });

  it("travels whole inside the WhatsApp link", () => {
    const link = waLink("+972 50-441-1004", waOpening("ar", rana, majd, true));
    expect(link.startsWith("https://wa.me/972504411004?text=")).toBe(true);
    expect(decodeURIComponent(link.split("?text=")[1])).toBe(waOpening("ar", rana, majd, true));
  });
});
