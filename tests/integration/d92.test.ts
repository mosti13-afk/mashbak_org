import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/types";

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw Object.assign(new Error("NEXT_REDIRECT"), { url });
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session", () => {
  const getViewer = vi.fn();
  return { getViewer, requireMember: vi.fn(() => getViewer()) };
});

import { getViewer } from "@/lib/session";
import onboarding from "@/i18n/messages/onboarding.json";
import { saveOnboarding } from "@/server/actions/onboarding";
import { saveProfile } from "@/server/actions/profile";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// PLAN D92 (Mostafa, 17 Nov 2026): the profile is saved one part at a time, and the onboarding questions no longer ask
// "open to job offers?" (the goal "A new job" answers it).

const viewer = vi.mocked(getViewer);
const row = async (id: string) => (await service<Record<string, unknown>>("select * from profiles where id = $1", [id])).rows[0] as unknown as Profile;
async function part(id: string, section: string, fields: Record<string, string | string[]>) {
  viewer.mockResolvedValue(await row(id));
  const f = new FormData();
  f.set("locale", "en");
  f.set("section", section);
  for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
  const e = (await saveProfile(f).then(() => null, (x: unknown) => x)) as { url?: string } | null;
  return e?.url;
}

beforeEach(() => viewer.mockReset());
afterAll(closePools);

describe("saveProfile: one part at a time (five parts since PLAN D93)", () => {
  it("saving Name and work leaves the bio, the goals, the phone and the switches as they were", async () => {
    const id = await makeMember();
    await service("update profiles set bio = 'My bio', career_goals = '{Own goal}', phone = '+972501230077', ai_opt_out = true, open_to_referrals = true, show_phone_to_connections = true, job_fields = '{finance}' where id = $1", [id]);
    expect(await part(id, "basics", { full_name_ar: "", full_name_en: "Rana Test", headline: "Data lead", company: "", city: "", sector: "", years_experience: "7", linkedin_url: "" })).toBe("/en/app/profile?saved=basics");
    expect(await row(id)).toMatchObject({ full_name_en: "Rana Test", headline: "Data lead", years_experience: 7, bio: "My bio", career_goals: ["Own goal"], phone: "+972501230077", ai_opt_out: true, open_to_referrals: true, show_phone_to_connections: true, job_fields: ["finance"] });
  });
  it("help saves its answers and cannot switch referrals off; goals, challenges and interests are saved with what I'm looking for", async () => {
    const id = await makeMember();
    await service("update profiles set headline = 'Keep me', open_to_referrals = true, open_to = '{speaking}' where id = $1", [id]);
    // no "on" for referrals in the form (the question is gone): the member stays open to referral requests
    expect(await part(id, "help", { help_opt: ["0", "2"], help_other: "" })).toBe("/en/app/profile?saved=help");
    expect(await part(id, "looking", { goals_opt: ["1"], goals_other: "Open a consultancy", challenges_opt: ["2"], challenges_other: "Balancing work and study", interests_opt: ["0"], interests_other: "" })).toBe("/en/app/profile?saved=looking");
    const r = await row(id);
    expect(r).toMatchObject({
      headline: "Keep me", career_goals: [onboarding.en.goals.options[1], "Open a consultancy"],
      help_offers: [onboarding.en.help.options[0], onboarding.en.help.options[2]], open_to_referrals: true, open_to: ["speaking"],
      current_interests: [onboarding.en.challenges.options[2], "Balancing work and study"],
    });
    expect(r.interests).toHaveLength(1);
  });
  it("About saves the bio and the areas of expertise, and the headline only when the profile writer applied one", async () => {
    const id = await makeMember();
    await service("update profiles set headline = 'New headline', interests = '{Kept interest}', role_insight = 'An older answer' where id = $1", [id]);
    // The page was drawn with an older headline, which comes along hidden for the writer: it is not saved
    expect(await part(id, "about", { bio: "Hello", role_insight: "", headline: "Old headline", writer_headline: "", expertise: "Accounting, Renewable energy، Accounting" })).toBe("/en/app/profile?saved=about");
    expect(await row(id)).toMatchObject({ headline: "New headline", bio: "Hello", expertise: ["Accounting", "Renewable energy"], interests: ["Kept interest"], role_insight: "An older answer" }); // no longer asked: an older answer is left alone
    expect(await part(id, "about", { bio: "Hello", role_insight: "", expertise: "a, b, c, d, e, f, g, h, i, j".replace(/(\w)/g, "$1$1") })).toBe("/en/app/profile?saved=about");
    expect((await row(id)).expertise).toHaveLength(8); // at most eight
    expect((await row(id)).headline).toBe("New headline");
    expect(await part(id, "about", { bio: "Hello", role_insight: "", headline: "Old headline", writer_headline: "Data lead at Acme" })).toBe("/en/app/profile?saved=about");
    expect(await row(id)).toMatchObject({ headline: "Data lead at Acme", expertise: [] });
  });
  it("mentoring through the Help part: a request, a withdrawal, an approved mentor turning it off, and an approval given while the form was open", async () => {
    const id = await makeMember();
    await part(id, "help", { mentor_shown: "request", mentor_request: "on" });
    expect((await row(id)).mentor_requested_at).not.toBeNull();
    expect((await row(id)).open_to_mentoring).toBe(false);
    await part(id, "help", { mentor_shown: "request" });
    expect((await row(id)).mentor_requested_at).toBeNull();
    // A member cannot make themself a mentor
    await part(id, "help", { mentor_shown: "approved", open_to_mentoring: "on" });
    expect((await row(id)).open_to_mentoring).toBe(false);
    // Approved while the form (drawn with the request switch) was open: saving it keeps the approval
    await service("update profiles set open_to_mentoring = true where id = $1", [id]);
    await part(id, "help", { mentor_shown: "request" });
    expect((await row(id)).open_to_mentoring).toBe(true);
    await part(id, "help", { mentor_shown: "approved" });
    expect((await row(id)).open_to_mentoring).toBe(false);
  });
  it("Contact saves the phone and the Mashbakni choice, and leaves the phone shared after an accepted chat", async () => {
    const id = await makeMember();
    await service("update profiles set show_phone_to_connections = true where id = $1", [id]);
    expect(await part(id, "contact", { phone: "050-123-0079", ai_opt_out: "on" })).toBe("/en/app/profile?saved=contact");
    expect(await row(id)).toMatchObject({ phone: "+972501230079", ai_opt_out: true, show_phone_to_connections: true });
  });
  it("a refused field returns to the part's own page, and nothing is saved", async () => {
    const id = await makeMember();
    await service("update profiles set phone = '+972501230078' where id = $1", [id]);
    expect(await part(id, "contact", { phone: "12" })).toBe("/en/app/profile/edit/contact?error=phone");
    expect(await part(id, "basics", { full_name_ar: "", full_name_en: "" })).toBe("/en/app/profile/edit/basics?error=full_name_ar");
    expect((await row(id)).phone).toBe("+972501230078");
    expect(await part(id, "nope", {})).toBe("/en/app/profile");
    expect(await part(id, "cv", {})).toBe("/en/app/profile"); // parts of D92 that no longer exist save nothing
    expect(await part(id, "work", { headline: "x" })).toBe("/en/app/profile");
  });
  it("what I'm looking for: fields from the list only, roles in the member's words, the job-offers answer", async () => {
    const id = await makeMember();
    expect(await part(id, "looking", { job_search: "no", job_fields: ["community", "not-a-field"], job_roles: "Community manager, Partnerships" })).toBe("/en/app/profile?saved=looking");
    expect(await row(id)).toMatchObject({ job_search: "no", job_fields: ["community"], job_roles: ["Community manager", "Partnerships"] });
  });
});

describe("saveOnboarding: no job question", () => {
  async function wizard(id: string, goals: number[]) {
    viewer.mockResolvedValue(await row(id));
    const f = new FormData();
    f.set("locale", "en"); f.set("wizard", "1");
    for (const g of goals) f.append("goals", String(g));
    f.append("challenges", "0"); f.append("help", "0");
    return ((await saveOnboarding(f).then(() => null, (x: unknown) => x)) as { url?: string } | null)?.url;
  }
  it("'A new job' answers 'open to job offers?' with yes; another goal leaves it for the Jobs page; an answer given stays", async () => {
    const a = await makeMember();
    await service("update profiles set job_search = null, onboarded_at = null where id = $1", [a]);
    expect(await wizard(a, [0])).toBe("/en/app?welcome=1");
    expect(await row(a)).toMatchObject({ job_search: "yes" });
    const b = await makeMember();
    await service("update profiles set job_search = null, onboarded_at = null where id = $1", [b]);
    expect(await wizard(b, [1])).toBe("/en/app?welcome=1");
    expect((await row(b)).job_search).toBeNull();
    expect((await row(b)).onboarded_at).not.toBeNull();
    const c = await makeMember();
    await service("update profiles set job_search = 'no' where id = $1", [c]);
    await wizard(c, [0]);
    expect((await row(c)).job_search).toBe("no");
  });
});
