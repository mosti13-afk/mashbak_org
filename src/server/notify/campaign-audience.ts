import "server-only";
import { toE164 } from "@/lib/phone";
import { withService } from "@/server/db";
import { wants, type NotifyPrefs } from "@/lib/notify/prefs";
import { audienceCategory, firstName, type Audience, type CampaignRecipient, type EventSubset } from "./campaign-rules";

// Member audiences of the WhatsApp send page (PLAN D86). A member is reached only when active, with a phone and with
// WhatsApp on (notify_whatsapp, which an opt-out word turns off); the others are counted as skipped so the admin sees
// why the number is smaller. The first name follows the template's language (English name for an English template).

const SUBSET_SQL: Record<EventSubset, string> = {
  seats: "r.status in ('registered', 'attended')",
  confirmed: "r.status in ('registered', 'attended') and r.rsvp = 'confirmed'",
  unanswered: "r.status = 'registered' and r.rsvp is null",
  attended: "r.status = 'attended'",
  noshow: "r.status = 'registered' and e.ends_at < now()",
  waitlist: "r.status = 'waitlist'",
};

interface MemberRow { id: string; phone: string | null; notify_whatsapp: boolean; notify_prefs: NotifyPrefs | null; full_name_ar: string | null; full_name_en: string | null }

export interface ResolvedAudience { rows: CampaignRecipient[]; skipped: number }

/** The recipients of a member audience (never "list", which the form parses), deduplicated by phone. */
export async function resolveAudience(a: Exclude<Audience, { kind: "list" }>, lang: string): Promise<ResolvedAudience> {
  const cols = "p.id, p.phone, p.notify_whatsapp, p.notify_prefs, p.full_name_ar, p.full_name_en";
  const rows = await withService(async (c) => {
    if (a.kind === "members") return (await c.query<MemberRow>(`select ${cols} from profiles p where p.status = 'active' order by p.created_at`)).rows;
    if (a.kind === "pick") return (await c.query<MemberRow>(`select ${cols} from profiles p where p.status = 'active' and p.id = any($1::uuid[])`, [a.ids])).rows;
    if (a.kind === "group") {
      return (await c.query<MemberRow>(
        `select ${cols} from group_members g join profiles p on p.id = g.member_id where g.program_id = $1 and p.status = 'active' order by g.created_at`, [a.id],
      )).rows;
    }
    return (await c.query<MemberRow>(
      `select ${cols} from registrations r join events e on e.id = r.event_id join profiles p on p.id = r.member_id
        where r.event_id = $1 and p.status = 'active' and ${SUBSET_SQL[a.subset]} order by r.created_at`, [a.id],
    )).rows;
  });
  const en = lang.startsWith("en");
  // The same checks the outbox makes before sending, so the count the admin confirms is the count that goes out
  const cat = audienceCategory(a);
  const out: ResolvedAudience = { rows: [], skipped: 0 };
  const seen = new Set<string>();
  for (const m of rows) {
    const phone = m.notify_whatsapp && wants(m.notify_prefs, cat, "whatsapp") ? toE164(m.phone ?? "") : null;
    if (!phone) {
      out.skipped++;
      continue;
    }
    if (seen.has(phone)) continue;
    seen.add(phone);
    const name = firstName(en ? m.full_name_en || m.full_name_ar : m.full_name_ar || m.full_name_en) || "-";
    out.rows.push({ phone, name, memberId: m.id });
  }
  return out;
}

export interface AudienceOptions {
  events: { id: string; title: string; startsAt: string; ended: boolean; seats: number }[];
  groups: { id: string; name: string; members: number }[];
  members: { id: string; name: string; company: string }[];
}

/** The choices of the audience dropdown: published events from the last 60 days and coming, groups, reachable members. */
export async function audienceOptions(locale: string): Promise<AudienceOptions> {
  return withService(async (c) => {
    const events = (await c.query<{ id: string; title: Record<string, string>; starts_at: Date; ended: boolean; seats: number }>(
      `select e.id, e.title, e.starts_at, e.ends_at < now() as ended,
              (select count(*)::int from registrations r where r.event_id = e.id and r.status in ('registered', 'attended')) as seats
         from events e where e.status = 'published' and e.ends_at > now() - interval '60 days'
        order by e.starts_at desc limit 40`,
    )).rows;
    const groups = (await c.query<{ id: string; name: Record<string, string>; members: number }>(
      `select g.id, g.title as name, (select count(*)::int from group_members m where m.program_id = g.id) as members
         from programs g where g.is_group and g.is_active order by g.sort_order, g.slug`,
    )).rows;
    const members = (await c.query<{ id: string; full_name_ar: string | null; full_name_en: string | null; company: string | null }>(
      `select p.id, p.full_name_ar, p.full_name_en, p.company from profiles p
        where p.status = 'active' and p.notify_whatsapp and p.phone is not null order by p.full_name_ar limit 2000`,
    )).rows;
    const pick = (o: Record<string, string> | null) => (o ? o[locale] || o.ar || o.en || "" : "");
    return {
      events: events.map((e) => ({ id: e.id, title: pick(e.title), startsAt: new Date(e.starts_at).toISOString(), ended: e.ended, seats: e.seats })),
      groups: groups.map((g) => ({ id: g.id, name: pick(g.name), members: g.members })),
      members: members.map((m) => ({
        id: m.id, name: (locale === "en" ? m.full_name_en || m.full_name_ar : m.full_name_ar || m.full_name_en) || "-", company: m.company ?? "",
      })),
    };
  });
}
