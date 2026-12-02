import "server-only";
import { withService } from "@/server/db";
import type { EventPromotions, Repo } from "../repo";
import { asViewer, sessionViewerId } from "./db";
import { UUID } from "./map";

// Account deletion (docs/plans/M3.md decision 12, Q31). The admin check runs as the viewer; the deletion itself runs
// in one service transaction: login codes, every application and contact message with the member's email, their
// WhatsApp inbox conversation (SEC-03), then users (cascading to the profile, identities, follows, connections, referral
// requests, registrations, notifications). Jobs, asks and replies stay without a name (0003 on delete set null);
// message_log rows stay for the counts with member_id null, no address and no text (SEC-03). The
// audit row names the id only, never the email. The caller deletes the returned storage prefixes.
// Review R1: pending requests addressed to the member (as insider, or as poster of the job) are declined first, so
// they neither move to someone else nor block the requester (one open request per job). Review R3: seats the member
// held at upcoming events go to the waitlist in the same transaction; the promotions are returned for event_promoted.
export const accountRepo: Pick<Repo, "deleteMemberAccount"> = {
  async deleteMemberAccount(id) {
    if (!UUID.test(id)) throw new Error("not_found");
    const viewer = await sessionViewerId();
    const email = await asViewer(async (c) => {
      if (!(await c.query<{ a: boolean }>("select public.is_admin() as a")).rows[0].a) {
        throw Object.assign(new Error("admins only"), { code: "42501" });
      }
      if (id === viewer) throw new Error("self");
      return (await c.query<{ email: string }>("select email from profiles where id = $1", [id])).rows[0]?.email ?? null;
    });
    if (!email) throw new Error("not_found");
    const promoted: EventPromotions[] = [];
    await withService(async (c) => {
      await c.query("select set_config('app.user_id', $1, true)", [viewer]);
      await c.query("delete from login_codes where lower(email) = lower($1)", [email]);
      await c.query(
        `update referral_requests r set status = 'declined', responded_at = now()
          where r.status = 'pending' and r.requester_id <> $1
            and (r.insider_id = $1 or (r.to_poster and exists (select 1 from jobs j where j.id = r.job_id and j.posted_by = $1)))`,
        [id],
      );
      const seats = (
        await c.query<{ event_id: string }>(
          `select r.event_id from registrations r join events e on e.id = r.event_id
            where r.member_id = $1 and r.status = 'registered' and e.status = 'published' and e.starts_at > now()
            order by r.event_id`,
          [id],
        )
      ).rows.map((r) => r.event_id);
      // M5 (docs/plans/M5.md decision 6): queued messages to the member never go out once member_id is set null.
      await c.query(
        "update message_log set status = 'skipped', error = 'member deleted', next_attempt_at = null where member_id = $1 and status = 'pending'",
        [id],
      );
      // Review 16 Nov 2026, SEC-03: nothing that names or reaches the member stays behind. Their WhatsApp conversation
      // (matched by member, and by the profile's phone when that is safe, below), every application and contact message sent with their email,
      // and the address and text of the messages sent to them (the row stays for the counts, member_id goes null below).
      // By phone only when the number is verified and no other profile has it: a typed or shared number must never
      // take someone else's conversation with it (code review of PR #40).
      await c.query(
        `delete from wa_messages w where w.member_id = $1
            or exists (select 1 from profiles p where p.id = $1 and p.phone is not null and p.phone_verified_at is not null
                         and right(regexp_replace(p.phone, '[^0-9]', '', 'g'), 9) = right(regexp_replace(w.phone, '[^0-9]', '', 'g'), 9)
                         and not exists (select 1 from profiles o where o.id <> p.id and o.phone is not null
                                           and right(regexp_replace(o.phone, '[^0-9]', '', 'g'), 9) = right(regexp_replace(p.phone, '[^0-9]', '', 'g'), 9)))`,
        [id],
      );
      await c.query("delete from applications where lower(email) = lower($1)", [email]);
      // PLAN D114: the verification of a first sign-in by phone is kept under the application's email until a day after it expires
      await c.query("delete from phone_verifications where applicant_email = $1", [email]);
      await c.query("delete from contact_messages where lower(email) = lower($1)", [email]);
      await c.query(
        "update message_log set recipient = 'deleted', subject = null, body = null, html = null, payload = null where member_id = $1 or lower(recipient) = lower($2)",
        [id, email],
      );
      await c.query("delete from users where id = $1", [id]);
      for (const eventId of seats) {
        const memberIds = (await c.query<{ p: string[] }>("select public.promote_waitlist_internal($1) as p", [eventId])).rows[0].p ?? [];
        if (memberIds.length) promoted.push({ eventId, memberIds });
      }
      await c.query("insert into audit_log (actor, action, detail) values ($1, 'member.delete', $2::jsonb)", [viewer, JSON.stringify({ id })]);
    });
    return { prefixes: [`avatars/${id}/`, `cvs/${id}/`], promoted };
  },
};
