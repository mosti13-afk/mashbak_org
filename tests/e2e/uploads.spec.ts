import { expect, test } from "@playwright/test";
import opp from "../../src/i18n/messages/member-opportunities.json";
import { sql } from "./db";
import { createMember, e2eEmail, expectNoOverflow, signInAs } from "./members";

// Photo and PDF CV uploads (Q25 B, docs/plans/M3.md decision 9 and task A3.5), on the phone projects: the photo shows for
// another member, the CV downloads for its owner and for the insider it was sent to, and another member gets 404.
const O = opp.ar;
const fixture = (f: string) => `tests/fixtures/uploads/${f}`;

test.describe("uploads", () => {
  test.skip(({ isMobile }) => !isMobile, "phone projects (mobile, webkit-mobile)");

  test("avatar and CV upload, CV sent with a referral, other members locked out", async ({ browser }, info) => {
    const run = `${info.project.name}-${Date.now()}`;
    const [{ id: company }] = await sql<{ id: string }>(
      "insert into companies (slug, name, aliases) values ($1, $2, '{}') returning id", [`e2e-up-${run}`.toLowerCase(), `Upload Co ${run}`]);
    const emails = { a: e2eEmail("uploads", info, "a"), b: e2eEmail("uploads", info, "b"), c: e2eEmail("uploads", info, "c") };
    const a = await createMember(emails.a, { avatar_url: null, cv_file: null, cv_url: null });
    const b = await createMember(emails.b, { company_id: company, company: `Upload Co ${run}`, open_to_referrals: true });
    await createMember(emails.c);
    const [{ id: job }] = await sql<{ id: string }>(
      "insert into jobs (title, company, company_id, description, posted_by, source) values ($1, $2, $3, 'A role for the upload flow e2e.', $4, 'member') returning id",
      [`Upload role ${run}`, `Upload Co ${run}`, company, b]);

    // Member A: photo (automatic crop) and PDF CV from the profile editor
    const pa = await signInAs(browser, emails.a);
    await pa.goto("/ar/app/profile/edit/basics"); // the photo is in "Name and work", the CV with the phone (PLAN D93)
    const avatarDone = pa.waitForResponse((r) => r.url().endsWith("/api/upload/avatar") && r.request().method() === "POST");
    await pa.getByTestId("avatar-input").setInputFiles(fixture("photo.jpg"));
    // The member positions the photo in a round frame first (12 Nov 2026); what the frame shows is what is uploaded
    const crop = pa.getByTestId("photo-cropper");
    await expect(crop.getByRole("dialog")).toBeVisible();
    await crop.getByTestId("crop-zoom").fill("1.6");
    await crop.getByTestId("crop-save").click();
    expect((await avatarDone).status()).toBe(200);
    await expect(pa.getByTestId("photo-cropper")).toHaveCount(0);
    const [{ avatar_url }] = await sql<{ avatar_url: string }>("select avatar_url from profiles where id = $1", [a]);
    expect(avatar_url).toMatch(new RegExp(`^/api/media/avatar/${a}/[0-9a-f-]{36}\\.webp$`));
    await expect(pa.locator(`img[src="${avatar_url}"]:visible`).first()).toBeVisible();

    await pa.goto("/ar/app/profile/edit/contact");
    const cvDone = pa.waitForResponse((r) => r.url().endsWith("/api/upload/cv") && r.request().method() === "POST");
    await pa.getByTestId("cv-input").setInputFiles(fixture("cv.pdf"));
    expect((await cvDone).status()).toBe(200);
    const view = pa.locator('a[href="/api/cv/me"]');
    await expect(view).toBeVisible();
    const mine = await pa.request.get("/api/cv/me");
    expect(mine.status()).toBe(200);
    expect(mine.headers()["content-type"]).toBe("application/pdf");
    expect((await mine.body()).subarray(0, 5).toString()).toBe("%PDF-");
    await expectNoOverflow(pa, [360, 390]);

    // Member A asks B for a referral with the uploaded CV
    await pa.goto(`/ar/app/jobs/${job}`);
    const box = pa.getByTestId("referral-box");
    await box.locator(`input[name="insider_id"][value="${b}"]`).check();
    await box.locator("label", { hasText: O.referral.cvFile }).click();
    await box.locator('textarea[name="message"]').fill("I would value a referral for this role, my CV is attached.");
    await box.locator('button[type="submit"]').click();
    await expect(pa).toHaveURL(/asked=1/);
    const [ref] = await sql<{ id: string; cv_file: string }>("select id, cv_file from referral_requests where job_id = $1 and requester_id = $2", [job, a]);
    expect(ref.cv_file).toMatch(new RegExp(`^cvs/${a}/`));

    // Member C sees A's photo, but cannot get A's CV
    const pc = await signInAs(browser, emails.c);
    await pc.goto(`/ar/app/members/${a}`);
    const img = pc.locator(`img[src="${avatar_url}"]:visible`).first();
    await expect(img).toBeVisible();
    expect(await img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(512);
    expect((await pc.request.get(`/api/cv/referral/${ref.id}`, { maxRedirects: 0 })).status()).toBe(404);
    expect((await pc.request.get(`/api/cv/member/${a}`, { maxRedirects: 0 })).status()).toBe(403);

    // Insider B opens the CV the request was sent with
    const pb = await signInAs(browser, emails.b);
    const theirs = await pb.request.get(`/api/cv/referral/${ref.id}`);
    expect(theirs.status()).toBe(200);
    expect(theirs.headers()["content-type"]).toBe("application/pdf");

    for (const p of [pa, pb, pc]) await p.context().close();
  });
});
