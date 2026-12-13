import "server-only";
import type { ConnectResult, ConnectionWithPeople } from "@/lib/types";
import type { Repo } from "../repo";
import { asViewer } from "./db";
import { MINI_COLS, plain, UUID } from "./map";

// Chat requests (docs/plans/M3.md decision 3): writes go through request_connection() and respond_connection() only,
// as the session viewer (the database takes the requester and the responder from auth.uid()).

const CONNECT_RESULTS: readonly ConnectResult[] = ["ok", "exists", "cooldown", "rate", "closed", "invalid"];

export const connectionsRepo: Pick<Repo, "requestConnection" | "respondConnection" | "listConnections" | "listTalked" | "answerTalked"> = {
  async requestConnection(_from, to, message) {
    if (!UUID.test(to)) return "invalid";
    const r = await asViewer(async (c) => (await c.query<{ r: string }>("select public.request_connection($1, $2) as r", [to, message])).rows[0].r);
    return (CONNECT_RESULTS as readonly string[]).includes(r) ? (r as ConnectResult) : "invalid";
  },

  async respondConnection(id, _viewerId, accept) {
    if (!UUID.test(id)) return false;
    return asViewer(async (c) => (await c.query<{ ok: boolean }>("select public.respond_connection($1, $2) as ok", [id, accept])).rows[0].ok);
  },

  // Both directions, newest first; the other member from the view (rows whose other member is no longer active are
  // dropped); the phone only after acceptance and only when that member shares it.
  async listConnections(viewerId) {
    return asViewer(async (c) =>
      (
        await c.query(
          `select c.*, case when c.recipient_id = $1 then 'incoming' else 'outgoing' end as direction, to_jsonb(m) as other,
                  case when c.status = 'accepted' then public.connection_phone(m.id) end as phone
             from connections c
             join lateral (select ${MINI_COLS} from member_profiles
                            where id = case when c.recipient_id = $1 then c.requester_id else c.recipient_id end) m on true
            where c.requester_id = $1 or c.recipient_id = $1
            order by c.created_at desc, c.id`,
          [viewerId],
        )
      ).rows.map((r) => plain<ConnectionWithPeople>(r)),
    );
  },

  // «تحدّثتما؟» (D121): only the viewer's own rows (RLS: member_id = auth.uid()); written through answer_talked() only
  async listTalked(viewerId) {
    return asViewer(async (c) =>
      (await c.query<{ connection_id: string; answer: "yes" | "not_yet"; answered_at: Date | string }>(
        "select connection_id, answer, answered_at from connection_talked where member_id = $1", [viewerId])).rows
        .map((r) => ({ connection_id: r.connection_id, answer: r.answer, answered_at: new Date(r.answered_at).toISOString() })),
    );
  },

  async answerTalked(id, _viewerId, yes) {
    if (!UUID.test(id)) return false;
    return asViewer(async (c) => (await c.query<{ ok: boolean }>("select public.answer_talked($1, $2) as ok", [id, yes])).rows[0].ok);
  },
};
