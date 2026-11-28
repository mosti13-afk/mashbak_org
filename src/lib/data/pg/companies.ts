import "server-only";
import type { Company, CompanyCard, Insider } from "@/lib/types";
import type { CompanyInput, Repo } from "../repo";
import { audit } from "./audit";
import { asViewer } from "./db";
import { likeAny, MINI_COLS, plain, UUID } from "./map";

// Companies as the session viewer (RLS: active members read and add; admins manage). Member counts come from
// member_profiles; insiders are company_insiders() (load figures for the rotation) joined to the view.

const mapCompany = (r: Record<string, unknown>) => plain<Company>(r);
const aliasesOf = (c: CompanyInput) => [...new Set((c.aliases ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean))];

export const companiesRepo: Pick<
  Repo,
  "listCompanies" | "getCompany" | "companyHasHost" | "companyInsiders" | "followCompany" | "followedCompanyIds" | "upsertCompany" | "deleteCompany" | "listCompaniesAll"
> = {
  async listCompanies({ viewerId, q }) {
    const vals: unknown[] = [viewerId];
    let where = "true";
    if (q?.trim()) {
      vals.push(likeAny(q));
      where = `(c.name ilike $2 or c.name_ar ilike $2 or c.name_he ilike $2 or c.sector ilike $2
                or exists (select 1 from unnest(c.aliases) a where a ilike $2))`;
    }
    return asViewer(async (c) =>
      (
        await c.query(
          `select c.*,
                  (select count(*) from member_profiles p where p.company_id = c.id)::int as members,
                  (select count(*) from jobs j where j.company_id = c.id and j.is_open and not j.archived and j.expires_at > now())::int as jobs,
                  exists (select 1 from company_follows f where f.company_id = c.id and f.member_id = $1) as following
             from companies c where ${where} order by c.name, c.id limit 500`,
          vals,
        )
      ).rows.map((r) => plain<CompanyCard>(r)),
    );
  },

  async companyHasHost(host) {
    if (!/^[a-z0-9.-]{3,100}$/.test(host)) return false; // also keeps LIKE wildcards out
    return asViewer(async (c) =>
      !!(await c.query(
        `select 1 from companies
          where website is not null
            and lower(split_part(split_part(regexp_replace(website, '^[a-z]+://', '', 'i'), '/', 1), ':', 1)) = $1 limit 1`, [host])).rowCount);
  },

  async getCompany(idOrSlug) {
    const col = UUID.test(idOrSlug) ? "id" : "slug";
    return asViewer(async (c) => {
      const row = (await c.query(`select * from companies where ${col} = $1`, [idOrSlug])).rows[0];
      return row ? mapCompany(row) : null;
    });
  },

  async companyInsiders(companyId) {
    if (!UUID.test(companyId)) return [];
    return asViewer(async (c) =>
      (
        await c.query(
          `select ${MINI_COLS.split(", ").map((k) => `m.${k}`).join(", ")}, m.sector, m.open_to_chats,
                  i.pending, i.accepted, i.answered, i.total, i.last_asked
             from company_insiders($1) i join member_profiles m on m.id = i.member_id
            order by m.id`,
          [companyId],
        )
      ).rows.map((r) => plain<Insider>(r)),
    );
  },

  async followCompany(viewerId, companyId, on) {
    if (!UUID.test(companyId)) return;
    await asViewer((c) =>
      on
        ? c.query("insert into company_follows (member_id, company_id) values ($1, $2) on conflict do nothing", [viewerId, companyId])
        : c.query("delete from company_follows where member_id = $1 and company_id = $2", [viewerId, companyId]),
    );
  },

  async followedCompanyIds(viewerId) {
    return asViewer(async (c) =>
      (await c.query<{ company_id: string }>("select company_id from company_follows where member_id = $1 order by created_at", [viewerId])).rows.map(
        (r) => r.company_id,
      ),
    );
  },

  // Admins insert or update (audited). Members only add a missing company: its careers page link is kept for the
  // admin's review, always with sync off (docs/plans/M4.md review default); when the slug exists, nothing changes and
  // the existing company's id comes back.
  async upsertCompany(input, viewerId) {
    return asViewer(async (c) => {
      const admin = (await c.query<{ a: boolean }>("select public.is_admin() as a")).rows[0].a;
      const aliases = aliasesOf(input);
      if (!admin) {
        if (input.id) throw new Error("forbidden");
        const ins = await c.query<{ id: string }>(
          `insert into companies (slug, name, name_ar, name_he, aliases, logo_url, website, sector, careers_url, created_by, sync_enabled)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, false) on conflict (slug) do nothing returning id`,
          [input.slug, input.name, input.name_ar ?? null, input.name_he ?? null, aliases, input.logo_url ?? null, input.website ?? null,
            input.sector ?? null, input.careers_url ?? null, viewerId],
        );
        if (ins.rows[0]) return ins.rows[0].id;
        return (await c.query<{ id: string }>("select id from companies where slug = $1", [input.slug])).rows[0].id;
      }
      const vals = [
        input.slug, input.name, input.name_ar ?? null, input.name_he ?? null, aliases, input.logo_url ?? null, input.website ?? null,
        input.sector ?? null, input.careers_url ?? null, input.location_filter ?? "israel", input.sync_enabled ?? true,
        input.is_partner ?? false,
      ];
      let id: string;
      if (input.id) {
        const res = await c.query<{ id: string }>(
          `update companies set slug = $1, name = $2, name_ar = $3, name_he = $4, aliases = $5, logo_url = $6, website = $7, sector = $8,
                  careers_url = $9, location_filter = $10, sync_enabled = $11, is_partner = $12
            where id = $13 returning id`,
          [...vals, input.id],
        );
        if (!res.rows[0]) throw new Error("not_found");
        id = res.rows[0].id;
      } else {
        id = (
          await c.query<{ id: string }>(
            `insert into companies (slug, name, name_ar, name_he, aliases, logo_url, website, sector, careers_url, location_filter, sync_enabled, is_partner, created_by)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) returning id`,
            [...vals, viewerId],
          )
        ).rows[0].id;
      }
      await audit(c, "company.save", { id });
      return id;
    });
  },

  // Admin; the company's jobs cascade, members keep their company text (company_id set null).
  async deleteCompany(id) {
    if (!UUID.test(id)) return;
    await asViewer(async (c) => {
      if ((await c.query("delete from companies where id = $1", [id])).rowCount) await audit(c, "company.delete", { id });
    });
  },

  async listCompaniesAll() {
    return asViewer(async (c) => (await c.query("select * from companies order by name, id")).rows.map(mapCompany));
  },
};
