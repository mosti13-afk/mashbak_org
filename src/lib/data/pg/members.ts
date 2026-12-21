import "server-only";
import type { Connection, MemberStats } from "@/lib/types";
import type { Db } from "@/server/db";
import type { MemberCard, ProfilePatch, Repo } from "../repo";
import { asViewer } from "./db";
import { likeAny, mapProgram, pgCode, plain, UUID, type Row } from "./map";

// Members as the session viewer (docs/plans/M3.md decision 1): other members come from member_profiles only, so no
// email, phone, birth date, CV or admin note of another member ever leaves the database. Phones reach other members
// only through connection_phone() after an accepted chat request (Q26).

/** Columns a member may change on their own profile (ProfilePatch); everything else is ignored. */
const PATCH_KEYS = [
  "full_name_ar", "full_name_en", "phone", "headline", "company", "sector", "sector_2", "sector_3", "city", "years_experience", "linkedin_url", "bio",
  "career_goals", "interests", "open_to_mentoring", "show_phone_to_connections", "locale", "notify_email", "notify_whatsapp",
  "notify_sms", "notify_prefs", "company_id", "open_to_referrals", "open_to_chats", "help_offers", "cv_url", "ai_opt_out", "job_search", "open_to", "mentor_requested_at", "mentee_requested_at", "role_insight", "job_fields", "job_roles", "expertise",
  "job_regions", "job_modes", "job_types", "job_manage",
] as const satisfies readonly (keyof ProfilePatch)[];

/** The viewer's connection with each of the others: the open one (pending or accepted) if any, else the newest. */
async function connectionsWith(c: Db, viewerId: string, others: string[]): Promise<Map<string, Connection>> {
  const out = new Map<string, Connection>();
  if (!others.length) return out;
  const rows = (
    await c.query(
      `select * from connections
        where (requester_id = $1 and recipient_id = any($2::uuid[])) or (recipient_id = $1 and requester_id = any($2::uuid[]))
        order by (status in ('pending', 'accepted')) desc, created_at desc`,
      [viewerId, others],
    )
  ).rows.map((r) => plain<Connection>(r));
  for (const x of rows) {
    const other = x.requester_id === viewerId ? x.recipient_id : x.requester_id;
    if (!out.has(other)) out.set(other, x);
  }
  return out;
}

export const membersRepo: Pick<
  Repo,
  "updateProfile" | "listMembers" | "getMember" | "memberStats" | "pendingCounts" | "setDeletionRequest" | "touchSeen"
  | "listGroups" | "groupMembers" | "setGroupMember" | "adminGroupMembers" | "adminSetGroupMember" | "eventAttendees" | "eventGoing" | "setMyGoing" | "afterEventCandidates"
> = {
  async listGroups(viewerId) {
    return asViewer(async (c) =>
      (await c.query(
        `select g.*, (select count(*)::int from group_members gm join member_profiles mp on mp.id = gm.member_id where gm.program_id = g.id) as members,
                exists (select 1 from group_members gm where gm.program_id = g.id and gm.member_id = $1) as joined
           from programs g
          where g.is_group and g.is_active
            and (not g.group_closed or public.is_admin() or exists (select 1 from group_members gm where gm.program_id = g.id and gm.member_id = $1))
          order by g.sort_order, g.id`, [viewerId])).rows
        .map((r) => ({ ...mapProgram(r), members: Number(r.members) || 0, joined: !!r.joined })));
  },

  async groupMembers(programId) {
    if (!UUID.test(programId)) return [];
    return asViewer(async (c) =>
      (await c.query(
        `select mp.* from group_members gm join member_profiles mp on mp.id = gm.member_id where gm.program_id = $1 order by gm.created_at desc limit 200`,
        [programId])).rows.map((r) => ({ ...plain<MemberCard>(r), connection: null, phone: null })));
  },

  async adminGroupMembers(programId) {
    if (!UUID.test(programId)) return [];
    return asViewer(async (c) =>
      (await c.query<{ id: string; name_ar: string | null; name_en: string | null; email: string | null; headline: string | null }>(
        `select p.id, p.full_name_ar as name_ar, p.full_name_en as name_en, p.email, p.headline
           from group_members gm join profiles p on p.id = gm.member_id where gm.program_id = $1 order by gm.created_at desc`, [programId])).rows);
  },

  async adminSetGroupMember(programId, who, on) {
    if (!UUID.test(programId) || (who.memberId && !UUID.test(who.memberId))) return "not_found";
    return asViewer(async (c) => {
      const id = who.memberId ?? (await c.query<{ id: string }>("select id from profiles where lower(email) = lower($1) and status = 'active'", [who.email ?? ""])).rows[0]?.id;
      if (!id) return "not_found";
      if (on) await c.query("insert into group_members (program_id, member_id) values ($1, $2) on conflict do nothing", [programId, id]);
      else await c.query("delete from group_members where program_id = $1 and member_id = $2", [programId, id]);
      return "ok";
    });
  },

  async eventAttendees(eventId) {
    if (!UUID.test(eventId)) return [];
    return asViewer(async (c) =>
      (await c.query("select mp.* from member_profiles mp where mp.id in (select public.event_attendees($1)) order by mp.full_name_en, mp.id limit 300", [eventId])).rows
        .map((r) => ({ ...plain<MemberCard>(r), connection: null, phone: null })));
  },

  // PLAN D124: the database decides who is listed and who may see the list (event_going, migration 0055)
  async eventGoing(eventId, viewerId) {
    if (!UUID.test(eventId)) return [];
    return asViewer(async (c) => {
      const people = (await c.query(
        `select mp.* from public.event_going($1) g join member_profiles mp on mp.id = g.member_id order by g.registered_at desc, mp.id`, [eventId])).rows
        .map((r) => plain<MemberCard>(r));
      const cons = await connectionsWith(c, viewerId, people.map((m) => m.id));
      return people.map((m) => ({ ...m, connection: cons.get(m.id) ?? null, phone: null }));
    });
  },

  async setMyGoing(eventId, show) {
    if (!UUID.test(eventId)) return;
    await asViewer(async (c) => { await c.query("select public.set_my_going($1, $2)", [eventId, show]); });
  },

  async afterEventCandidates(viewerId) {
    return asViewer(async (c) => {
      // The viewer's own registrations only; event_attendees then lists the others only when the viewer came
      const events = (await c.query<{ id: string; title: Record<string, string> | null; ends_at: Date | string }>(
        `select e.id, e.title, e.ends_at from events e join registrations r on r.event_id = e.id and r.member_id = $1
          where r.status in ('registered', 'attended') and e.status = 'published'
            and e.ends_at <= now() and e.ends_at > now() - interval '8 days'
          order by e.ends_at desc limit 3`, [viewerId])).rows;
      const out = [];
      for (const e of events) {
        const people = (await c.query("select mp.* from member_profiles mp where mp.id in (select public.event_attendees($1)) order by mp.full_name_en, mp.id limit 300", [e.id])).rows
          .map((r) => plain<MemberCard>(r));
        const cons = await connectionsWith(c, viewerId, people.map((m) => m.id));
        out.push({
          event: { id: e.id, title: { ar: e.title?.ar ?? "", en: e.title?.en ?? "", he: e.title?.he ?? "" }, ends_at: new Date(e.ends_at).toISOString() },
          people: people.map((m) => ({ ...m, connection: cons.get(m.id) ?? null, phone: null })),
        });
      }
      return out;
    });
  },

  async setGroupMember(viewerId, programId, on) {
    if (!UUID.test(programId)) return;
    await asViewer((c) => on
      ? c.query("insert into group_members (program_id, member_id) values ($1, $2) on conflict do nothing", [programId, viewerId])
      : c.query("delete from group_members where program_id = $1 and member_id = $2", [programId, viewerId]));
  },

  async touchSeen() {
    const r = await asViewer((c) => c.query<{ prev: Date | string | null }>("select public.touch_seen() as prev"));
    const prev = r.rows[0]?.prev ?? null;
    return prev instanceof Date ? prev.toISOString() : prev;
  },

  async updateProfile(id, patch) {
    const sets: string[] = [];
    const vals: unknown[] = [id];
    for (const k of PATCH_KEYS) {
      if (!(k in patch) || patch[k] === undefined) continue;
      const v = patch[k];
      vals.push(k === "notify_prefs" ? (v == null ? null : JSON.stringify(v)) : v);
      sets.push(`${k} = $${vals.length}${k === "notify_prefs" ? "::jsonb" : ""}`);
    }
    if (!sets.length) return;
    try {
      await asViewer((c) => c.query(`update profiles set ${sets.join(", ")}, updated_at = now() where id = $1`, vals));
    } catch (e) {
      if (pgCode(e) === "42501") throw new Error("forbidden");
      throw e;
    }
  },

  async listMembers({ viewerId, q, sector, mentor, companyId, chats, helps, places, limit }) {
    const where = ["id <> $1"];
    const vals: unknown[] = [viewerId];
    const add = (sql: (n: string) => string, v: unknown) => {
      vals.push(v);
      where.push(sql(`$${vals.length}`));
    };
    if (sector) add((n) => `(sector = ${n} or sector_2 = ${n} or sector_3 = ${n})`, sector); // either field (PLAN D107)
    if (mentor) where.push("open_to_mentoring");
    if (companyId) add((n) => `company_id = ${n}::uuid`, companyId);
    if (chats) where.push("open_to_chats");
    if (helps?.length) add((n) => `help_offers && ${n}::text[]`, helps);
    if (places?.length) add((n) => `lower(coalesce(city, '')) like any(${n}::text[])`, places.map((p) => `%${p.toLowerCase().replace(/[\\%_]/g, "\\$&")}%`));
    if (q?.trim()) {
      add(
        (n) =>
          // "name, title, company or skill" (the search placeholder): skills are what a member offers help with and their
          // areas of expertise (PLAN D93; interests are private now and no longer searched)
          // The company by every spelling and sector the Companies page knows (review 16 Nov 2026, UX-02: «تيفع», «إنتل»
          // and «pharma» found nobody while the Companies search found Teva)
          `(full_name_ar ilike ${n} or full_name_en ilike ${n} or headline ilike ${n} or company ilike ${n} or sector ilike ${n} or sector_2 ilike ${n} or sector_3 ilike ${n} or city ilike ${n}
            or exists (select 1 from unnest(help_offers || expertise) t where t ilike ${n})
            or company_id in (select co.id from companies co where co.name ilike ${n} or co.name_ar ilike ${n} or co.name_he ilike ${n}
              or co.sector ilike ${n} or exists (select 1 from unnest(co.aliases) a where a ilike ${n})))`,
        likeAny(q),
      );
    }
    vals.push(Math.min(Math.max(limit ?? 300, 1), 1501)); // 1501: five "Show more" steps of 300 and the probe row
    return asViewer(async (c) => {
      const people = (
        await c.query(`select * from member_profiles where ${where.join(" and ")} order by created_at desc, id limit $${vals.length}`, vals)
      ).rows.map((r) => plain<MemberCard>(r));
      const cons = await connectionsWith(c, viewerId, people.map((p) => p.id));
      return people.map((p) => ({ ...p, connection: cons.get(p.id) ?? null, phone: null }));
    });
  },

  async getMember(id, viewerId) {
    if (!UUID.test(id)) return null;
    return asViewer(async (c) => {
      const row = (await c.query("select * from member_profiles where id = $1", [id])).rows[0];
      if (!row) return null;
      const connection = (await connectionsWith(c, viewerId, [id])).get(id) ?? null;
      const phone =
        connection?.status === "accepted"
          ? ((await c.query<{ p: string | null }>("select public.connection_phone($1) as p", [id])).rows[0].p ?? null)
          : null;
      return { ...plain<MemberCard>(row), connection, phone };
    });
  },

  async memberStats(ids) {
    const valid = ids.filter((x) => UUID.test(x));
    if (!valid.length) return {};
    return asViewer(async (c) => {
      const rows = (await c.query<Row>("select * from member_stats($1::uuid[])", [valid])).rows;
      return Object.fromEntries(
        rows.map(({ member_id, ...st }) => [member_id as string, st as unknown as MemberStats]),
      );
    });
  },

  async pendingCounts(viewerId) {
    return asViewer(async (c) => {
      const r = (
        await c.query<{ referrals: number; connections: number }>(
          `select (select count(*) from referral_requests r
                    where r.status = 'pending' and r.requester_id <> $1 and (r.insider_id = $1 or
                      (r.to_poster and exists (select 1 from jobs j where j.id = r.job_id and j.posted_by = $1))))::int as referrals,
                  (select count(*) from connections where recipient_id = $1 and status = 'pending')::int as connections`,
          [viewerId],
        )
      ).rows[0];
      return { referrals: r.referrals, connections: r.connections };
    });
  },

  async setDeletionRequest(_viewerId, on) {
    await asViewer((c) => c.query("select public.set_deletion_request($1)", [on]));
  },
};
