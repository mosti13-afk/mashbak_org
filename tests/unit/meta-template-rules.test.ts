import { describe, expect, it } from "vitest";
import { checkCampaign, paramsFor } from "@/server/notify/campaign";
import { audienceKey, firstName, parseAudience, parseRecipients } from "@/server/notify/campaign-rules";
import { DEMO_TEMPLATES, fillBody, findTemplate, positionalCount, readCatalog, readTemplate } from "@/server/notify/meta-template-rules";

// PLAN D86: the WhatsApp send page reads the approved templates from WhatsApp Manager (dropdown, variables, header image,
// preview) and sends to a phone list or to members (all, an event's people, a group, picked by name).
const ID = "3f2b1c4d-5e6f-4a1b-8c9d-0e1f2a3b4c5d";

describe("Meta templates", () => {
  it("counts positional variables and refuses named ones or gaps", () => {
    expect(positionalCount("Hi {{1}}, see you at {{2}}. {{1}}!")).toBe(2);
    expect(positionalCount("No variables")).toBe(0);
    expect(positionalCount("Hi {{first_name}}")).toBeNull();
    expect(positionalCount("Hi {{1}} and {{3}}")).toBeNull();
  });

  it("reads an image template with quick replies, and marks the ones it cannot send", () => {
    const t = readTemplate(DEMO_TEMPLATES[0]);
    expect(t).toMatchObject({ name: "mashbak_event_invite", lang: "ar", header: "image", params: 2, footer: "مشبك", category: "marketing" });
    expect(t && typeof t === "object" && t.buttons.map((b) => b.type)).toEqual(["quick_reply", "quick_reply"]);
    const base = { name: "x", language: "ar", status: "APPROVED", components: [{ type: "BODY", text: "Hi" }] };
    expect(readTemplate({ ...base, status: "PENDING" })).toBe("pending");
    expect(readTemplate({ ...base, components: [{ type: "HEADER", format: "VIDEO" }, { type: "BODY", text: "Hi" }] })).toBe("unsupported");
    expect(readTemplate({ ...base, components: [{ type: "BODY", text: "Hi" }, { type: "BUTTONS", buttons: [{ type: "URL", text: "Go", url: "https://x.org/{{1}}" }] }] })).toBe("unsupported");
    expect(readTemplate({ ...base, components: [{ type: "BODY", text: "Hi" }, { type: "BUTTONS", buttons: [{ type: "URL", text: "Go", url: "https://mashbak.org" }] }] })).toMatchObject({ buttons: [{ type: "url" }] });
    expect(readTemplate({ ...base, parameter_format: "NAMED" })).toBe("unsupported");
    expect(readTemplate({ ...base, name: "Bad Name" })).toBeNull();
  });

  it("builds a sorted catalog, keeps a name approved in one language out of the waiting list, and finds a template", () => {
    const c = readCatalog([...DEMO_TEMPLATES, { name: "mashbak_hello", language: "he", status: "PENDING", components: [] }], "demo");
    expect(c.templates.map((t) => `${t.name}|${t.lang}`)).toEqual(["mashbak_event_invite|ar", "mashbak_hello|ar", "mashbak_hello|en"]);
    expect(c.pending).toEqual(["mashbak_waiting"]);
    expect(findTemplate(c, "mashbak_hello", "en")?.body).toContain("Hi {{1}}");
    expect(findTemplate(c, "mashbak_hello", "he")).toBeNull();
  });

  it("fills the preview, leaving an empty variable visible", () => {
    expect(fillBody("مرحبًا {{1}}، ندعوك إلى {{2}}.", ["سارة", ""])).toBe("مرحبًا سارة، ندعوك إلى {{2}}.");
  });
});

describe("variables and audiences", () => {
  it("fills each variable with the first name or the fixed text, cleaned for Meta", () => {
    expect(paramsFor({ params: [{ kind: "name" }, { kind: "text", value: "  عشاء\nالقادة " }] }, "سارة")).toEqual(["سارة", "عشاء القادة"]);
    const ok = { template: "t", lang: "ar", image: null, params: [{ kind: "name" as const }] };
    expect(checkCampaign(ok)).toBe("ok");
    expect(checkCampaign({ ...ok, params: [{ kind: "text", value: " " }] })).toBe("params");
  });

  it("reads the audience value", () => {
    expect(parseAudience("members")).toEqual({ kind: "members" });
    expect(parseAudience(`event:${ID}:noshow`)).toEqual({ kind: "event", id: ID, subset: "noshow" });
    expect(parseAudience(`event:${ID}:everyone`)).toBeNull();
    expect(parseAudience(`group:${ID}`)).toEqual({ kind: "group", id: ID });
    expect(parseAudience("pick", [ID, ID.toUpperCase(), "nope"])).toEqual({ kind: "pick", ids: [ID] });
    expect(parseAudience("pick", [])).toBeNull();
    expect(parseAudience("all")).toBeNull();
    expect(audienceKey({ kind: "pick", ids: [ID] })).toBe("pick:1");
  });

  it("takes the first word of a name, and lets a list go without names when no variable greets by name", () => {
    expect(firstName("  سارة  خوري ")).toBe("سارة");
    expect(parseRecipients("0501234567").rows).toHaveLength(0);
    expect(parseRecipients("0501234567", { nameRequired: false }).rows).toEqual([{ phone: "+972501234567", name: "" }]);
  });
});
