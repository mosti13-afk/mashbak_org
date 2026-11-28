import { describe, expect, it, vi } from "vitest";
import { CAMPAIGN_MAX_ROWS, campaignBatch, isCampaignBatch, isCampaignImageUrl, parseRecipients } from "@/server/notify/campaign-rules";
import { components, metaDriver } from "@/server/notify/providers/meta";
import { contentTypeOf, isObjectName } from "@/server/storage/names";

// PLAN D79: phone-list WhatsApp campaigns. The list parser (shared by the form and the server action), the header
// image URL rule, the campaign batch tag, the image header in the Meta request and the campaigns/ object names.
const ID = "3f2b1c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d";

describe("parseRecipients", () => {
  it("reads phone and first name per line, any Israeli format, header row skipped", () => {
    const r = parseRecipients("phone,first_name\n972548319221,حنين\n054-6949791;شذى\n+972 52 818 8029\tبهاء\n");
    expect(r.rows).toEqual([
      { phone: "+972548319221", name: "حنين" },
      { phone: "+972546949791", name: "شذى" },
      { phone: "+972528188029", name: "بهاء" },
    ]);
    expect(r.invalid).toEqual([]);
    expect(r.duplicates).toBe(0);
  });

  it("counts repeated numbers once, reports lines without a valid phone or a name, keeps the first spelling", () => {
    const r = parseRecipients("972529570361,مي\n052-9570361,May\nnot a phone,X\n972500000001,\n\n972500000002, \"علاء الدين\" ");
    expect(r.rows).toEqual([{ phone: "+972529570361", name: "مي" }, { phone: "+972500000002", name: "علاء الدين" }]);
    expect(r.duplicates).toBe(1);
    expect(r.invalid).toEqual([3, 4]);
  });

  it("drops a BOM, collapses spaces in names and stops at the row cap", () => {
    expect(parseRecipients("﻿972500000003,  سارة   خطيب ").rows).toEqual([{ phone: "+972500000003", name: "سارة خطيب" }]);
    const many = Array.from({ length: CAMPAIGN_MAX_ROWS + 5 }, (_, i) => `97250${String(i).padStart(7, "0")},A`).join("\n");
    const r = parseRecipients(many);
    expect(r.rows).toHaveLength(CAMPAIGN_MAX_ROWS);
    expect(r.truncated).toBe(true);
  });
});

describe("campaign rules", () => {
  it("accepts only Mashbak's own campaign image URLs", () => {
    expect(isCampaignImageUrl(`https://mashbak.org/api/media/campaign/${ID}.jpg`)).toBe(true);
    expect(isCampaignImageUrl(`http://localhost:3000/api/media/campaign/${ID}.jpg`)).toBe(true);
    expect(isCampaignImageUrl(`http://mashbak.org/api/media/campaign/${ID}.jpg`)).toBe(false);
    expect(isCampaignImageUrl(`https://mashbak.org/api/media/campaign/${ID}.jpg?x=1`)).toBe(false);
    expect(isCampaignImageUrl(`https://mashbak.org/api/media/event/${ID}/${ID}.webp`)).toBe(false);
    expect(isCampaignImageUrl("https://evil.example/x.jpg")).toBe(false);
    expect(isCampaignImageUrl(42)).toBe(false);
  });

  it("tags batches campaign:<uuid>", () => {
    expect(isCampaignBatch(campaignBatch(ID))).toBe(true);
    expect(isCampaignBatch(`broadcast:${ID}`)).toBe(false);
    expect(isCampaignBatch("campaign:x")).toBe(false);
    expect(isCampaignBatch(null)).toBe(false);
  });

  it("stores header images as campaigns/<uuid>.jpg (JPEG), nothing else", () => {
    expect(isObjectName(`campaigns/${ID}.jpg`)).toBe(true);
    expect(isObjectName(`campaigns/${ID}.webp`)).toBe(false);
    expect(isObjectName(`campaigns/../${ID}.jpg`)).toBe(false);
    expect(contentTypeOf(`campaigns/${ID}.jpg`)).toBe("image/jpeg");
  });
});

describe("Meta request with an image header", () => {
  it("puts the image header before the body parameters", async () => {
    expect(components({ params: ["سارة"], image: "https://mashbak.org/a.jpg" })).toEqual([
      { type: "header", parameters: [{ type: "image", image: { link: "https://mashbak.org/a.jpg" } }] },
      { type: "body", parameters: [{ type: "text", text: "سارة" }] },
    ]);
    expect(components({ params: [] })).toEqual([]);
    const fetchImpl = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ messages: [{ id: "wamid.X" }] }), { status: 200 }));
    await metaDriver({ token: "t", phoneNumberId: "1", version: "v27.0", fetchImpl })
      .send({ to: "+972500000001", name: "boost_up_registration", lang: "ar", params: ["سارة"], image: "https://mashbak.org/a.jpg", timeoutMs: 5000 });
    const body = JSON.parse((fetchImpl.mock.calls[0][1] as RequestInit).body as string);
    expect(body.template.components[0].type).toBe("header");
    expect(body.template.name).toBe("boost_up_registration");
  });
});
