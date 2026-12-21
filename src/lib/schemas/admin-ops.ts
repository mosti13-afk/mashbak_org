import { z } from "zod";
import { fromLocalInput } from "@/lib/format";
import { checkbox, flag, httpsUrl, int, list, optInt, optional, optUuid, url, uuid } from "./shared";

const LOCAL_DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
/** datetime-local value read as Asia/Jerusalem, to ISO. */
const localDateTime = z.string().trim().regex(LOCAL_DT).transform(fromLocalInput);
const optLocalDateTime = z.string().trim().optional().transform((v) => (v ? v : null))
  .pipe(z.string().regex(LOCAL_DT).transform(fromLocalInput).nullable());
const text = (max: number) => z.string().trim().max(max).default("");

/** Admin event form (D4, decision 5). */
export const EventSchema = z
  .object({
    id: optUuid,
    title_ar: z.string().trim().min(1).max(160),
    title_en: text(160),
    title_he: text(160),
    description_ar: text(5000),
    description_en: text(5000),
    description_he: text(5000),
    location_ar: text(200),
    location_en: text(200),
    location_he: text(200),
    cover_url: z.string().trim().max(500).optional().transform((v) => v || null)
      .pipe(z.string().refine((v) => v.startsWith("/api/media/event/") || /^https:\/\/\S+$/i.test(v)).nullable()),
    is_online: checkbox,
    online_url: z.string().trim().max(400).optional().transform((v) => v || null)
      .pipe(z.url({ protocol: /^https$/ }).nullable()),
    starts_at: localDateTime,
    ends_at: localDateTime,
    capacity: optInt(1, 5000),
    registration_ends_at: optLocalDateTime,
    cancellation_deadline_hours: int(0, 168),
    waitlist_enabled: checkbox,
    members_only: checkbox,
    send_24h_reminder: checkbox,
    send_2h_reminder: checkbox,
    snake_game: checkbox,
    status: z.enum(["draft", "published", "cancelled"]),
    program_id: optUuid,
    recap: text(2000),
  })
  .superRefine((e, ctx) => {
    if (e.is_online && !e.online_url) ctx.addIssue({ code: "custom", path: ["online_url"], message: "required" });
    if (Date.parse(e.ends_at) < Date.parse(e.starts_at)) ctx.addIssue({ code: "custom", path: ["ends_at"], message: "before_start" });
    if (e.registration_ends_at && Date.parse(e.registration_ends_at) > Date.parse(e.starts_at)) {
      ctx.addIssue({ code: "custom", path: ["registration_ends_at"], message: "after_start" });
    }
  });
export type EventForm = z.output<typeof EventSchema>;

/** Lower-case slug from a name: runs of other characters become "-". */
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

/** Admin company form (D6 manual part). Sync now and the last sync stay hidden until M4. */
export const CompanySchema = z
  .object({
    id: optUuid,
    slug: z.string().trim().max(60).optional().transform((v) => v?.toLowerCase() || ""),
    name: z.string().trim().min(2).max(120),
    name_ar: optional(120),
    name_he: optional(120),
    aliases: list(20, 120).transform((a) => [...new Set(a.map((s) => s.toLowerCase()))]),
    logo_url: url(500),
    website: url(300),
    careers_url: httpsUrl(600), // https only, like the member form (the sync fetches it server side)
    sector: optional(80),
    location_filter: z.enum(["israel", "all"]),
    sync_enabled: checkbox,
    is_partner: checkbox,
  })
  .transform((c) => ({ ...c, slug: c.slug || slugify(c.name) }))
  .refine((c) => /^[a-z0-9-]{2,60}$/.test(c.slug), { path: ["slug"], message: "slug" });
export type CompanyForm = z.output<typeof CompanySchema>;

/** Check-in code from the QR link or typed by hand: last path or query segment, spaces removed, 16 hex characters. */
export const CheckinSchema = z.object({
  event_id: uuid,
  code: z.string().trim().max(600)
    .transform((v) => (v.split(/[/?&=#]/).filter(Boolean).pop() ?? "").replace(/\s+/g, "").toLowerCase())
    .pipe(z.string().regex(/^[0-9a-f]{16}$/)),
});

export const JobModerationSchema = z.object({ id: uuid, open: flag });
