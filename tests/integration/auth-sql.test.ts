import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { closePools } from "@/server/db";
import { DEMO_MEMBER_EMAIL } from "@/server/seed/demo-accounts";
import { as, makeMember, service } from "./helpers";

// Sign-in gate and first sign-in in SQL (docs/specs/03-auth.md; spec 7.1, 7.2; CL-5, CL-6).
const email = (tag: string) => `${tag}-${randomUUID().slice(0, 8)}@mashbak.test`;
const canSignIn = async (e: string) => (await service<{ ok: boolean }>("select can_sign_in($1) as ok", [e])).rows[0].ok;

async function apply(e: string, status: "pending" | "approved" | "rejected", extra: Record<string, unknown> = {}) {
  const row = {
    full_name: "Applicant Name", email: e, phone: "+972500000950", headline: "Data Analyst", company: "Intel", sector: "Hardware", city: "حيفا",
    years_experience: 6, linkedin_url: "https://www.linkedin.com/in/example", motivation: "To learn from peers", age_confirmed: true,
    gender: "female", date_of_birth: "1990-05-17", academic_title: "master", is_manager: true, mentoring_participated: false,
    locale: "he", whatsapp_opt_in: false, sms_opt_in: true, status, reviewed_at: status === "pending" ? null : new Date().toISOString(), ...extra,
  };
  const cols = Object.keys(row).join(", ");
  await service(`insert into applications (${cols}) select ${cols} from jsonb_populate_record(null::applications, $1::jsonb)`, [JSON.stringify(row)]);
}

afterAll(closePools);

describe("can_sign_in (CL-6)", () => {
  it("is false for an unknown email", async () => {
    expect(await canSignIn(email("unknown"))).toBe(false);
  });

  it("is false for a pending or rejected application, true for an approved one", async () => {
    const p = email("pending");
    await apply(p, "pending");
    expect(await canSignIn(p)).toBe(false);
    const r = email("rejected");
    await apply(r, "rejected");
    expect(await canSignIn(r)).toBe(false);
    const ok = email("approved");
    await apply(ok, "approved");
    expect(await canSignIn(ok)).toBe(true);
    expect(await canSignIn(ok.toUpperCase())).toBe(true);
  });

  it("is true for an active profile and false for a suspended one", async () => {
    expect(await canSignIn(DEMO_MEMBER_EMAIL)).toBe(true);
    const s = email("suspended");
    await makeMember({ email: s, status: "suspended" });
    expect(await canSignIn(s)).toBe(false);
  });

  it("refuses a suspended member even when their application was approved", async () => {
    const s = email("suspended-applicant");
    await apply(s, "approved");
    await makeMember({ email: s, status: "suspended" });
    expect(await canSignIn(s)).toBe(false);
  });

  it("is callable by the runtime role for anonymous visitors without exposing applications", async () => {
    const ok = email("approved-anon");
    await apply(ok, "approved");
    expect((await as<{ ok: boolean }>(null, "select can_sign_in($1) as ok", [ok])).rows[0].ok).toBe(true);
    expect((await as(null, "select id from applications where email = $1", [ok])).rowCount).toBe(0);
    expect((await as<{ p: boolean }>(null, "select application_pending($1) as p", [ok])).rows[0].p).toBe(false);
  });
});

describe("first sign-in (handle_new_user on users)", () => {
  it("creates an active profile from the approved application", async () => {
    const e = email("first");
    await apply(e, "approved");
    const id = (await service<{ id: string }>("insert into users (email) values ($1) returning id", [e.toUpperCase()])).rows[0].id;
    const p = (await service("select * from profiles where id = $1", [id])).rows[0];
    expect(p).toMatchObject({
      status: "active", role: "member", full_name_ar: "Applicant Name", full_name_en: "Applicant Name", phone: "+972500000950",
      headline: "Data Analyst", company: "Intel", sector: "Hardware", city: "حيفا", years_experience: 6,
      linkedin_url: "https://www.linkedin.com/in/example", gender: "female", academic_title: "master", is_manager: true,
      mentoring_participated: false, locale: "he", notify_whatsapp: false, notify_sms: true,
      show_phone_to_connections: true, ai_opt_out: false, cv_file: null, deletion_requested_at: null,
    });
    expect((p.date_of_birth as Date).getFullYear()).toBe(1990);
    const linked = await service("select c.slug from profiles p join companies c on c.id = p.company_id where p.id = $1", [id]);
    expect(linked.rows).toEqual([{ slug: "intel" }]);
  });

  it("creates a pending profile when there is no approved application", async () => {
    const e = email("stranger");
    const id = (await service<{ id: string }>("insert into users (email) values ($1) returning id", [e])).rows[0].id;
    expect((await service("select status, full_name_en, email from profiles where id = $1", [id])).rows[0]).toEqual({ status: "pending", full_name_en: "", email: e });
  });

  it("users.email is unique without regard to case", async () => {
    const e = email("dup");
    await service("insert into users (email) values ($1)", [e]);
    await expect(service("insert into users (email) values ($1)", [e.toUpperCase()])).rejects.toMatchObject({ code: "23505" });
  });
});
