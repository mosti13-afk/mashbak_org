import "server-only";
import type { AskReply, AskReplyResult, AskWithAuthor } from "@/lib/types";
import type { Db } from "@/server/db";
import type { Repo } from "../repo";
import { asViewer } from "./db";
import { miniOf, pgCode, plain, UUID } from "./map";

// Asks and offers as the session viewer (docs/plans/M4.md decision 1). RLS: active members read posts and write their
// own; members update only status and closed_at (column grants, 0004); replies are read by their writer and the
// post's author ("replies read") and inserted only into another member's open post ("replies insert", 0004).
// Authors come from member_profiles: a post whose member_id is set but missing from the view (suspended or pending
// author) is hidden; a deleted author (member_id null) shows with author null.

const VISIBLE = "(a.member_id is null or exists (select 1 from member_profiles p where p.id = a.member_id))";
const ASK_SELECT = `
  select a.*, ${miniOf("a.member_id")} as author,
         exists (select 1 from ask_replies r where r.ask_id = a.id and r.member_id = $1) as my_reply
    from asks a`;

async function withCounts(c: Db, rows: Record<string, unknown>[]): Promise<AskWithAuthor[]> {
  if (!rows.length) return [];
  const counts = new Map(
    (await c.query<{ ask_id: string; n: number }>("select ask_id, n from ask_reply_counts($1::uuid[])", [rows.map((r) => r.id)])).rows.map((r) => [
      r.ask_id,
      r.n,
    ]),
  );
  return rows.map((r) => plain<AskWithAuthor>({ ...r, replies: counts.get(r.id as string) ?? 0 }));
}

export const asksRepo: Pick<Repo, "listAsks" | "getAsk" | "createAsk" | "setAskStatus" | "replyAsk"> = {
  async listAsks({ viewerId, kind, mine, includeClosed, authorId, tag }) {
    const where = [VISIBLE];
    const vals: unknown[] = [viewerId];
    if (kind === "ask" || kind === "offer") {
      vals.push(kind);
      where.push(`a.kind = $${vals.length}`);
    }
    if (mine) where.push("a.member_id = $1");
    if (authorId) {
      if (!UUID.test(authorId)) return [];
      vals.push(authorId);
      where.push(`a.member_id = $${vals.length}::uuid`);
    }
    // A group's posts carry its tag (UX review 13 Nov 2026, item 27)
    if (tag?.trim()) {
      vals.push(tag.trim().toLowerCase());
      where.push(`exists (select 1 from unnest(a.tags) t where lower(t) = $${vals.length})`);
    }
    if (!includeClosed && !mine) where.push("a.status = 'open'");
    return asViewer(async (c) =>
      withCounts(c, (await c.query(`${ASK_SELECT} where ${where.join(" and ")} order by a.created_at desc, a.id limit 200`, vals)).rows),
    );
  },

  async getAsk(id, viewerId) {
    if (!UUID.test(id)) return null;
    return asViewer(async (c) => {
      const row = (await c.query(`${ASK_SELECT} where a.id = $2 and ${VISIBLE}`, [viewerId, id])).rows[0];
      if (!row) return null;
      const [ask] = await withCounts(c, [row]);
      // RLS returns every reply to the author, only their own to a replier, none to anyone else.
      const replies = (
        await c.query(`select r.*, ${miniOf("r.member_id")} as author from ask_replies r where r.ask_id = $1 order by r.created_at, r.id`, [id])
      ).rows.map((r) => plain<AskReply>(r));
      return { ask, replies };
    });
  },

  async createAsk(viewerId, a) {
    return asViewer(async (c) =>
      (
        await c.query<{ id: string }>("insert into asks (member_id, kind, title, body, tags) values ($1, $2, $3, $4, $5) returning id", [
          viewerId, a.kind, a.title, a.body, a.tags,
        ])
      ).rows[0].id,
    );
  },

  // Only the author; nothing matched (someone else's post, unknown id) raises "forbidden".
  async setAskStatus(id, viewerId, status) {
    if (!UUID.test(id) || (status !== "open" && status !== "closed")) throw new Error("forbidden");
    await asViewer(async (c) => {
      const res = await c.query(
        `update asks set status = $2, closed_at = case when $2 = 'closed' then coalesce(closed_at, now()) else null end
          where id = $1 and member_id = $3`,
        [id, status, viewerId],
      );
      if (!res.rowCount) throw new Error("forbidden");
    });
  },

  async replyAsk(askId, viewerId, message) {
    if (!UUID.test(askId) || !message.trim()) return "invalid";
    try {
      return await asViewer(async (c): Promise<AskReplyResult> => {
        const a = (
          await c.query<{ member_id: string | null; status: string; visible: boolean }>(
            `select a.member_id, a.status, ${VISIBLE} as visible from asks a where a.id = $1`,
            [askId],
          )
        ).rows[0];
        if (!a || !a.visible) return "invalid";
        if (a.member_id === viewerId) return "own";
        if (a.status !== "open" || !a.member_id) return "closed";
        await c.query("insert into ask_replies (ask_id, member_id, message) values ($1, $2, $3)", [askId, viewerId, message]);
        return "ok";
      });
    } catch (e) {
      if (pgCode(e) === "23505") return "duplicate";
      if (pgCode(e) === "42501") return "closed"; // the post closed between the check and the insert
      throw e;
    }
  },
};
