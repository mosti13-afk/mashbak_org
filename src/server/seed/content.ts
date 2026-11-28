// Content seed (docs/plans/M1.md task B2.4): programs, FAQs, testimonials, site settings, dropdown lists and
// companies from our copy of H/03-content in ./data (with the Q23 and Q29 copy changes). Insert-if-missing only, so
// edits made in the admin survive redeploys (decision 7). The same rows are the content repo's built-in defaults
// before the seed has run, like the reference lib/content.ts. No server-only import: the database CLI uses this file.
import type { DropdownOption, Faq, MemberReview, Program, SiteSettings } from "@/lib/types";
import type { Db } from "@/server/db";
import companiesJson from "./data/companies-seed.json";
import dropdownsJson from "./data/form-dropdown-options.json";
import faqsJson from "./data/faqs.json";
import programsJson from "./data/programs.json";
import settingsJson from "./data/site-settings-and-about-sections.json";
import reviewsJson from "./data/testimonials.json";

/** Handoff media paths (04-media/programs/x.png) are served from public/media (/media/programs/x.png). */
export function mediaUrl<T>(value: T): T {
  if (typeof value === "string") return (value.startsWith("04-media/") ? `/media/${value.slice("04-media/".length)}` : value) as T;
  if (Array.isArray(value)) return value.map((v) => mediaUrl(v)) as T;
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mediaUrl(v)])) as T;
  return value;
}

/** Programs as the reference installs them (lib/content.ts gives every program the same colour and icon). */
export const defaultPrograms: Program[] = (programsJson as unknown as Omit<Program, "color" | "icon">[]).map((p) => ({
  ...mediaUrl(p),
  color: "#0b486d",
  icon: "network",
}));
export const defaultFaqs: Faq[] = faqsJson as unknown as Faq[];
export const defaultReviews: MemberReview[] = (reviewsJson as unknown as Omit<MemberReview, "created_at">[]).map((r) => ({
  ...mediaUrl(r),
  created_at: "2026-11-01T00:00:00.000Z",
}));
export const defaultSettings: SiteSettings = mediaUrl(settingsJson as SiteSettings);
export const defaultDropdowns: DropdownOption[] = (
  dropdownsJson as { type: string; key: string; is_active: boolean; sort_order: number; label?: DropdownOption["label"] }[]
).map((d, i) => ({ id: -(i + 1), type: d.type, key: d.key, label: d.label ?? {}, sort_order: d.sort_order, is_active: d.is_active, status: "approved" }));
export const defaultCompanies = companiesJson.defaultCompanies;

async function insertRows(c: Db, sql: string, rows: unknown): Promise<number> {
  return (await c.query(sql, [JSON.stringify(rows)])).rowCount ?? 0;
}

/** Inserts the missing content rows and returns the number of rows inserted per table. Companies also fill a missing
 *  careers_url from the seed (docs/plans/M4.md decision 8), counted with the inserts; admin edits are never overridden. */
export async function seedContent(c: Db): Promise<Record<string, number>> {
  return {
    // Programs carry fixed ids and a unique slug: either conflict means the program is already there.
    programs: await insertRows(
      c,
      `insert into programs (id, slug, title, summary, body, target_audience, benefits, icon_url, image_url,
                             sessions_count, duration_months, color, icon, sort_order, is_active, is_group)
       select id, slug, title, summary, body, target_audience, benefits, icon_url, image_url,
              sessions_count, duration_months, color, icon, sort_order, is_active,
              coalesce(is_group, slug in ('accountnet-accounting-hub', 'leadtech-high-tech-club', 'qahwa-mashbak'))
         from jsonb_to_recordset($1::jsonb) as x(id uuid, slug text, title jsonb, summary jsonb, body jsonb,
              target_audience jsonb, benefits jsonb, icon_url text, image_url text, sessions_count int,
              duration_months int, color text, icon text, sort_order int, is_active boolean, is_group boolean)
       on conflict do nothing`,
      defaultPrograms,
    ),
    faqs: await insertRows(
      c,
      `insert into faqs (id, question, answer, sort_order, is_active)
       select id, question, answer, sort_order, is_active
         from jsonb_to_recordset($1::jsonb) as x(id uuid, question jsonb, answer jsonb, sort_order int, is_active boolean)
       on conflict (id) do nothing`,
      defaultFaqs,
    ),
    member_reviews: await insertRows(
      c,
      `insert into member_reviews (id, name, role_title, organization, photo_url, headline, quote, sort_order, is_active)
       select id, name, role_title, organization, photo_url, coalesce(headline, '{}'::jsonb), quote, sort_order, is_active
         from jsonb_to_recordset($1::jsonb) as x(id uuid, name jsonb, role_title jsonb, organization text,
              photo_url text, headline jsonb, quote jsonb, sort_order int, is_active boolean)
       on conflict (id) do nothing`,
      defaultReviews,
    ),
    site_settings: await insertRows(
      c,
      `insert into site_settings (key, value) select key, value from jsonb_each($1::jsonb) on conflict (key) do nothing`,
      defaultSettings,
    ),
    dropdown_options: await insertRows(
      c,
      `insert into dropdown_options (type, key, label, sort_order, is_active, status)
       select v->>'type', v->>'key', coalesce(v->'label', '{}'::jsonb), (v->>'sort_order')::int, (v->>'is_active')::boolean, 'approved'
         from jsonb_array_elements($1::jsonb) with ordinality as e(v, n)
        order by n
       on conflict (type, key) do nothing`,
      dropdownsJson,
    ),
    companies: await insertRows(
      c,
      `insert into companies (slug, name, name_ar, name_he, aliases, website, sector, careers_url, location_filter, sync_enabled, is_partner)
       select slug, name, name_ar, name_he, aliases, website, sector, careers_url, location_filter, sync_enabled, coalesce(is_partner, false)
         from jsonb_to_recordset($1::jsonb) as x(slug text, name text, name_ar text, name_he text, aliases text[],
              website text, sector text, careers_url text, location_filter text, sync_enabled boolean, is_partner boolean)
       on conflict (slug) do update set careers_url = excluded.careers_url
        where companies.careers_url is null and excluded.careers_url is not null`,
      defaultCompanies,
    ),
  };
}
