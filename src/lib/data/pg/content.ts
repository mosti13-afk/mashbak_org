import "server-only";
import type { DropdownOption, SiteSettings } from "@/lib/types";
import { defaultDropdowns, defaultFaqs, defaultPrograms, defaultReviews, defaultSettings } from "@/server/seed/content";
import { withService, type Db } from "@/server/db";
import type { PlatformStats, Repo } from "../repo";
import { audit } from "./audit";
import { asAnon, asViewer } from "./db";
import { mapDropdown, mapFaq, mapProgram, mapReview } from "./map";

// Content reads run as an anonymous visitor and read no cookies (docs/plans/M1.md decision 8), so public pages can
// be static later. `all` (admin lists with inactive rows) uses the viewer: RLS shows inactive rows to admins only.
// As in the reference, the built-in content (src/server/seed/data) shows until the content seed has run.
// Writes run as the session viewer (RLS: admins only) and audit in the same transaction (docs/plans/M2.md decision 10).

const json = (v: unknown) => JSON.stringify(v ?? {});

/** Upserts one settings row as the viewer (updated_by = the admin). */
async function putSetting(c: Db, key: string, value: unknown): Promise<void> {
  await c.query(
    `insert into site_settings (key, value, updated_at, updated_by) values ($1, $2::jsonb, now(), auth.uid())
     on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid()`,
    [key, JSON.stringify(value ?? null)],
  );
}

/** Columns an admin may set on a dropdown option (partial updates keep the others). */
const DROPDOWN_FIELDS = ["type", "key", "label", "sort_order", "is_active", "status"] as const;

/** A sender name marked as spam this many times (by an admin, within SPAM_NAME_DAYS) files new messages from that
 *  name as spam on arrival (D63). */
export const SPAM_NAME_MIN = 3;
export const SPAM_NAME_DAYS = 180;
/** SQL: a sender name as it is compared (trimmed, one space between words, lower case). Matches the index of 0019. */
export const nameKey = (expr: string) => `lower(regexp_replace(btrim(${expr}), '\\s+', ' ', 'g'))`;

export const contentRepo: Pick<
  Repo,
  | "getSettings" | "saveSettings" | "resetSetting" | "listPrograms" | "getProgram" | "upsertProgram" | "deleteProgram"
  | "listFaqs" | "upsertFaq" | "deleteFaq" | "listReviews" | "upsertReview" | "deleteReview" | "listDropdowns"
  | "suggestDropdown" | "upsertDropdown" | "deleteDropdown" | "platformStats" | "createApplication" | "myCameFor" | "createContactMessage"
> = {
  async getSettings() {
    const rows = await asAnon(async (c) => (await c.query<{ key: string; value: unknown }>("select key, value from site_settings")).rows);
    const out: SiteSettings = structuredClone(defaultSettings);
    for (const r of rows) out[r.key] = r.value;
    return out;
  },

  async saveSettings(patch) {
    const keys = Object.keys(patch).filter((k) => patch[k] !== undefined);
    if (!keys.length) return;
    await asViewer(async (c) => {
      for (const k of keys) await putSetting(c, k, patch[k]);
      await audit(c, "settings.save", { keys });
    });
  },

  async resetSetting(key) {
    if (!Object.hasOwn(defaultSettings, key)) throw new Error(`unknown setting ${key}`);
    await asViewer(async (c) => {
      await putSetting(c, key, defaultSettings[key]);
      await audit(c, "settings.reset", { key });
    });
  },

  async listPrograms(o) {
    const rows = await (o?.all ? asViewer : asAnon)(async (c) =>
      (await c.query(`select * from programs ${o?.all ? "" : "where is_active"} order by sort_order, id`)).rows.map(mapProgram),
    );
    return rows.length || o?.all ? rows : defaultPrograms.filter((p) => p.is_active);
  },

  async getProgram(slug) {
    return asAnon(async (c) => {
      const row = (await c.query("select * from programs where slug = $1 and is_active", [slug])).rows[0];
      if (row) return mapProgram(row);
      const { n } = (await c.query<{ n: number }>("select count(*)::int as n from programs")).rows[0];
      return n ? null : (defaultPrograms.find((p) => p.slug === slug && p.is_active) ?? null);
    });
  },

  async upsertProgram(p) {
    await asViewer(async (c) => {
      const v = [p.slug, json(p.title), json(p.summary), json(p.body), JSON.stringify(p.target_audience ?? []), JSON.stringify(p.benefits ?? []),
        p.icon_url ?? null, p.image_url ?? null, p.sessions_count ?? null, p.duration_months ?? null, p.color || "#117286", p.icon || "network",
        p.sort_order ?? 0, p.is_active ?? true, p.is_group ?? false, p.group_closed ?? true];
      const id = p.id
        ? (await c.query<{ id: string }>(
            `update programs set slug = $2, title = $3, summary = $4, body = $5, target_audience = $6, benefits = $7, icon_url = $8,
                    image_url = $9, sessions_count = $10, duration_months = $11, color = $12, icon = $13, sort_order = $14, is_active = $15,
                    is_group = $16, group_closed = $17
              where id = $1 returning id`, [p.id, ...v])).rows[0]?.id
        : (await c.query<{ id: string }>(
            `insert into programs (slug, title, summary, body, target_audience, benefits, icon_url, image_url, sessions_count,
                                   duration_months, color, icon, sort_order, is_active, is_group, group_closed)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16) returning id`, v)).rows[0]?.id;
      if (id) await audit(c, "program.save", { id, slug: p.slug });
    });
  },

  async deleteProgram(id) {
    await asViewer(async (c) => {
      if ((await c.query("delete from programs where id = $1", [id])).rowCount) await audit(c, "program.delete", { id });
    });
  },

  async listFaqs(o) {
    const rows = await (o?.all ? asViewer : asAnon)(async (c) =>
      (await c.query(`select * from faqs ${o?.all ? "" : "where is_active"} order by sort_order, id`)).rows.map(mapFaq),
    );
    return rows.length || o?.all ? rows : defaultFaqs.filter((f) => f.is_active);
  },

  async upsertFaq(f) {
    await asViewer(async (c) => {
      const v = [json(f.question), json(f.answer), f.sort_order ?? 0, f.is_active ?? true];
      const id = f.id
        ? (await c.query<{ id: string }>("update faqs set question = $2, answer = $3, sort_order = $4, is_active = $5 where id = $1 returning id", [f.id, ...v])).rows[0]?.id
        : (await c.query<{ id: string }>("insert into faqs (question, answer, sort_order, is_active) values ($1, $2, $3, $4) returning id", v)).rows[0]?.id;
      if (id) await audit(c, "faq.save", { id });
    });
  },

  async deleteFaq(id) {
    await asViewer(async (c) => {
      if ((await c.query("delete from faqs where id = $1", [id])).rowCount) await audit(c, "faq.delete", { id });
    });
  },

  async listReviews(o) {
    const rows = await (o?.all ? asViewer : asAnon)(async (c) =>
      (await c.query(`select * from member_reviews ${o?.all ? "" : "where is_active"} order by sort_order, id`)).rows.map(mapReview),
    );
    return rows.length || o?.all ? rows : defaultReviews.filter((r) => r.is_active);
  },

  async upsertReview(r) {
    await asViewer(async (c) => {
      const v = [json(r.name), json(r.role_title), r.organization ?? null, r.photo_url ?? null, json(r.quote), r.sort_order ?? 0, r.is_active ?? true, json(r.headline ?? {})];
      const id = r.id
        ? (await c.query<{ id: string }>(
            `update member_reviews set name = $2, role_title = $3, organization = $4, photo_url = $5, quote = $6, sort_order = $7, is_active = $8, headline = $9
              where id = $1 returning id`, [r.id, ...v])).rows[0]?.id
        : (await c.query<{ id: string }>(
            `insert into member_reviews (name, role_title, organization, photo_url, quote, sort_order, is_active, headline)
             values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`, v)).rows[0]?.id;
      if (id) await audit(c, "review.save", { id });
    });
  },

  async deleteReview(id) {
    await asViewer(async (c) => {
      if ((await c.query("delete from member_reviews where id = $1", [id])).rowCount) await audit(c, "review.delete", { id });
    });
  },

  // Public lists: approved and active options (RLS), with the built-in lists until the content seed has run.
  // all (admin dropdown lists, D10): as the viewer, inactive and pending options too, no built-in fallback.
  async listDropdowns(o) {
    if (o?.all) {
      return asViewer(async (c) => (await c.query("select * from dropdown_options order by type, sort_order, id limit 10000")).rows.map(mapDropdown));
    }
    const rows = await asAnon(async (c) => (await c.query("select * from dropdown_options order by type, sort_order, id limit 5000")).rows.map(mapDropdown));
    return rows.some((r) => r.status === "approved") ? rows : [...defaultDropdowns, ...rows];
  },

  // Anonymous suggestion from the application form: RLS accepts pending, inactive rows only. No returning.
  // No ON CONFLICT: Postgres then also applies the SELECT policy to the new row, which visitors fail for pending rows.
  // A unique violation (23505) means the key is already listed or suggested, and is ignored.
  async suggestDropdown(type, key) {
    const k = key.trim().slice(0, 120);
    if (!k || !/^[A-Z_]{2,40}$/.test(type)) return;
    try {
      await asAnon((c) =>
        c.query("insert into dropdown_options (type, key, is_active, status, sort_order) values ($1, $2, false, 'pending', 999)", [type, k]),
      );
    } catch (e) {
      if ((e as { code?: string }).code !== "23505") throw e;
    }
  },

  async upsertDropdown(d) {
    const fields = DROPDOWN_FIELDS.filter((f) => d[f] !== undefined);
    const val = (f: (typeof DROPDOWN_FIELDS)[number]) => (f === "label" ? json(d.label) : d[f]);
    await asViewer(async (c) => {
      const before = d.id
        ? (await c.query<{ status: string }>("select status from dropdown_options where id = $1", [d.id])).rows[0]
        : (await c.query<{ status: string }>("select status from dropdown_options where type = $1 and key = $2", [d.type, d.key])).rows[0];
      let row: { id: string; status: DropdownOption["status"] } | undefined;
      if (d.id) {
        const sets = fields.map((f, i) => `${f} = $${i + 2}`).join(", ");
        row = (await c.query(`update dropdown_options set ${sets} where id = $1 returning id, status`, [d.id, ...fields.map(val)])).rows[0];
      } else {
        // Bulk add (review R18): an existing key keeps its label, order and active flag; only a pending suggestion is
        // approved (and switched on) when the caller adds it as approved. Anything else leaves the row untouched.
        row = (
          await c.query(
            `insert into dropdown_options (${fields.join(", ")}) values (${fields.map((_, i) => `$${i + 1}`).join(", ")})
             on conflict (type, key) do update set status = excluded.status, is_active = true
               where dropdown_options.status = 'pending' and excluded.status = 'approved'
             returning id, status`,
            fields.map(val),
          )
        ).rows[0];
      }
      if (!row) return;
      const approved = before?.status === "pending" && row.status === "approved";
      await audit(c, approved ? "dropdown.approve" : "dropdown.save", { id: Number(row.id), type: d.type, key: d.key, fields: fields.filter((f) => f !== "type" && f !== "key") });
    });
  },

  async deleteDropdown(id) {
    await asViewer(async (c) => {
      const row = (await c.query<{ type: string; key: string }>("delete from dropdown_options where id = $1 returning type, key", [id])).rows[0];
      if (row) await audit(c, "dropdown.delete", { id, type: row.type, key: row.key });
    });
  },

  async platformStats() {
    return asAnon(async (c) => (await c.query<{ s: PlatformStats }>("select platform_stats() as s")).rows[0].s);
  },

  // Decision 9: duplicate check through a security definer function, then an insert without returning (visitors have
  // no select policy). The partial unique index makes concurrent submissions race-safe.
  async createApplication(a) {
    try {
      return await asAnon(async (c) => {
        if ((await c.query<{ d: boolean }>("select application_duplicate($1) as d", [a.email])).rows[0].d) return "duplicate" as const;
        // PLAN D129: one account per phone number too
        if ((await c.query<{ t: boolean }>("select application_phone_taken($1) as t", [a.phone])).rows[0].t) return "phone" as const;
        await c.query(
          `insert into applications (full_name, email, phone, city, headline, company, sector, sector_2, sector_3, years_experience, linkedin_url, motivation,
                                     referral_source, age_confirmed, date_of_birth, gender, academic_title, is_manager,
                                     mentoring_participated, locale, whatsapp_opt_in, sms_opt_in, news_consent, came_for)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24)`,
          [a.full_name, a.email, a.phone, a.city ?? null, a.headline, a.company ?? null, a.sector ?? null, a.sector_2 ?? null, a.sector_3 ?? null, a.years_experience,
            a.linkedin_url ?? null, a.motivation, a.referral_source ?? null, a.age_confirmed, a.date_of_birth ?? null, a.gender ?? null,
            a.academic_title ?? null, a.is_manager ?? null, a.mentoring_participated ?? null, a.locale ?? "ar",
            a.whatsapp_opt_in ?? true, a.sms_opt_in ?? false, a.news_consent ?? false, a.came_for ?? null],
        );
        return "ok" as const;
      });
    } catch (e) {
      const err = e as { code?: string; constraint?: string };
      if (err.code === "23505" && err.constraint === "applications_one_pending_idx") return "duplicate";
      throw e;
    }
  },

  // PLAN D122: through the security definer my_came_for(), since members cannot read applications
  async myCameFor() {
    return asViewer(async (c) => {
      const r = (await c.query<{ came_for: string | null; approved_at: Date | string | null }>("select came_for, approved_at from public.my_came_for()")).rows[0];
      return r ? { came_for: r.came_for, approved_at: r.approved_at ? new Date(r.approved_at).toISOString() : null } : null;
    });
  },

  // Learned spam (D63): a visitor cannot read contact_messages, so the count runs through the service pool. Only
  // messages an admin marked are counted (never the ones filed here), so a name is forgotten 180 days after the
  // last time an admin marked it, and "not spam" on a marked message takes its count back.
  async createContactMessage(m) {
    const spam = await withService(async (c) =>
      (await c.query<{ n: number }>(
        `select count(*)::int as n from contact_messages
          where spam_at is not null and not spam_auto and spam_at > now() - interval '${SPAM_NAME_DAYS} days'
            and ${nameKey("name")} = ${nameKey("$1::text")}`,
        [m.name],
      )).rows[0].n >= SPAM_NAME_MIN,
    );
    await asAnon((c) =>
      c.query(
        `insert into contact_messages (name, email, phone, subject, message, locale, spam_at, spam_auto)
         values ($1, $2, $3, $4, $5, $6, case when $7::boolean then now() end, $7::boolean)`,
        [m.name, m.email, m.phone, m.subject, m.message, m.locale, spam],
      ),
    );
    return { spam };
  },
};
