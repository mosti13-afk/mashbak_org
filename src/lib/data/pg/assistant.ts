import "server-only";
import { AI_MONTHLY_CAP_USD } from "@/lib/env";
import type { AiUsageSummary, AssistantMember } from "@/lib/types";
import { withViewer } from "@/server/db";
import type { Repo } from "../repo";
import { asViewer } from "./db";

// Mashbakni directory and the admin AI usage card (docs/plans/M5.md section 2, decisions 11 and 12).
// listAssistantMembers reads the assistant_members view as the viewer (RLS and is_active_member apply; opted-out,
// suspended and pending members are never in it). aiUsageSummary reads ai_calls as the viewer: admins see every row.
// Review 16 Nov 2026: the ranking matches the company's names in three languages and its aliases and the member's
// name (AI-01), ties fall to connections, the day last seen and the id so the order holds within a conversation
// (AI-10), and each row carries the member's choices: chats, referrals, up to 3 help offers (AI-03, read from member_profiles, the view
// members already read). "hiring" left with the "open to" labels (PLAN D93).

/** ILIKE pattern for a term: \, % and _ escaped (backslash is the default ILIKE escape). */
const pattern = (t: string) => `%${t.replace(/[\\%_]/g, "\\$&")}%`;
/** Chat reservation (budget.ts RESERVE_USD.chat): Mashbakni is paused when one no longer fits under the cap. */
const CHAT_RESERVE = 0.06;

export const assistantRepo: Pick<Repo, "listAssistantMembers" | "aiUsageSummary"> = {
  async listAssistantMembers(viewerId, o) {
    const limit = Math.min(250, Math.max(1, Math.floor(o.limit ?? 250)));
    const terms = o.terms.slice(0, 12).filter((t) => t.length > 0).map(pattern);
    return withViewer(viewerId, async (c) =>
      (
        await c.query<AssistantMember>(
          `select m.id, m.full_name_ar, m.full_name_en, m.headline, m.company, m.sector, m.sector_2, m.sector_3, m.city, m.years_experience,
                  m.open_to_mentoring, m.role_insight, m.expertise, k.status as connection, m.open_to_chats, m.open_to_referrals,
                  coalesce(p.help_offers[1:3], '{}') as help_offers
             from assistant_members m
             left join companies co on co.id = m.company_id
             left join member_profiles p on p.id = m.id
             left join lateral (
               select x.status::text as status from connections x
                where ((x.requester_id = $1 and x.recipient_id = m.id) or (x.recipient_id = $1 and x.requester_id = m.id))
                  and x.status::text in ('accepted', 'pending')
                order by (x.status::text = 'accepted') desc limit 1
             ) k on true
            where m.id <> $1
            order by ((coalesce(m.company ilike any($2::text[]), false) or coalesce(co.name ilike any($2::text[]), false)
                        or coalesce(co.name_ar ilike any($2::text[]), false) or coalesce(co.name_he ilike any($2::text[]), false)
                        or exists (select 1 from unnest(co.aliases) a where a ilike any($2::text[])))::int * 3
                      + (coalesce(m.full_name_ar ilike any($2::text[]), false) or coalesce(m.full_name_en ilike any($2::text[]), false))::int * 3
                      + (coalesce(m.sector ilike any($2::text[]), false) or coalesce(m.sector_2 ilike any($2::text[]), false) or coalesce(m.sector_3 ilike any($2::text[]), false))::int + coalesce(m.city ilike any($2::text[]), false)::int
                      + coalesce(m.headline ilike any($2::text[]), false)::int
                      + (exists (select 1 from unnest(m.expertise) x where x ilike any($2::text[])))::int * 2) desc,
                     (k.status = 'accepted') is true desc, date_trunc('day', m.last_seen_at) desc nulls last, m.id
            limit $3`,
          [viewerId, terms, limit],
        )
      ).rows.map((r) => ({ ...r, connection: r.connection === "accepted" || r.connection === "pending" ? r.connection : null })),
    );
  },

  async aiUsageSummary(): Promise<AiUsageSummary> {
    const r = await asViewer(async (c) =>
      (
        await c.query<{ month: string; usd: number; calls: number; today: number; members: number }>(
          `with t as (select (now() at time zone 'Asia/Jerusalem') as l),
                b as (select (select l from t)::date as day, date_trunc('month', (select l from t))::date as month)
           select to_char(b.month, 'YYYY-MM') as month,
                  coalesce(sum(case when a.status = 'reserved' then a.reserved_usd else coalesce(a.cost_usd, 0) end), 0)::float8 as usd,
                  (count(a.id) filter (where a.status <> 'failed'))::int as calls,
                  (count(a.id) filter (where a.day = b.day and a.kind = 'chat' and a.status <> 'failed'))::int as today,
                  (count(distinct a.member_id) filter (where a.status <> 'failed'))::int as members
             from b left join ai_calls a on a.month = b.month
            group by b.month`,
        )
      ).rows[0],
    );
    const costUsd = Math.round(r.usd * 10_000) / 10_000;
    return {
      month: r.month, costUsd, capUsd: AI_MONTHLY_CAP_USD, calls: r.calls, today: r.today, members: r.members,
      paused: costUsd + CHAT_RESERVE > AI_MONTHLY_CAP_USD + 1e-9,
    };
  },
};
