import type { L10n, Locale } from "@/i18n/config";

export type UserRole = "member" | "admin";
export type MemberStatus = "pending" | "active" | "suspended";
export type ApplicationStatus = "pending" | "approved" | "rejected";
export type RequestStatus = "pending" | "accepted" | "declined" | "withdrawn";
export type RegistrationStatus = "registered" | "waitlist" | "cancelled" | "attended";
export type JobType = "full_time" | "part_time" | "contract" | "freelance";
export type WorkMode = "onsite" | "hybrid" | "remote";
export type EventStatus = "draft" | "published" | "cancelled";

export interface Profile {
  id: string;
  role: UserRole;
  status: MemberStatus;
  full_name_ar: string;
  full_name_en: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  headline: string | null;
  company: string | null;
  sector: string | null;
  /** A second field of work (PLAN D107), optional, from the same list, never the same as sector */
  sector_2?: string | null;
  /** A third field of work (PLAN D125), optional, from the same list, never the same as sector or sector_2 */
  sector_3?: string | null;
  city: string | null;
  years_experience: number | null;
  linkedin_url: string | null;
  bio: string | null;
  /** "From my experience" (PLAN D77). No longer asked, shown or quoted since PLAN D94 (22 Nov 2026); older answers stay stored. */
  role_insight?: string | null;
  /** "Areas of expertise" (PLAN D93): a few short tags in the member's own words; shown on the profile, read by Mashbakni */
  expertise?: string[] | null;
  career_goals: string[];
  interests: string[];
  /** UX review 13 Nov 2026, item 38: hiring, speaking, board. Not asked and not shown since PLAN D93 (the column stays). */
  open_to?: string[];
  /** item 26: open to job offers; private */
  job_search?: "yes" | "maybe" | "no" | null;
  /** What the member is looking for (PLAN D91, private): job-field keys (lib/job-fields.ts) and role names in their own
   *  words. When set, job suggestions come from them first, not from the CV. */
  job_fields?: string[];
  job_roles?: string[];
  /** Work preferences (PLAN D95, private, lib/job-prefs.ts): regions, work modes, job types, and whether the member
   *  wants a role that manages people. Set on the profile or said to Mashbakni; job suggestions follow them. */
  job_regions?: string[];
  job_modes?: string[];
  job_types?: string[];
  job_manage?: "yes" | "no" | null;
  open_to_mentoring: boolean;
  /** Mostafa 13 Nov 2026: a member asks to be a mentor; an admin approves (open_to_mentoring) */
  mentor_requested_at?: string | null;
  /** When the member said "I'm looking for a mentor" (PLAN D108); private, admins see who asked */
  mentee_requested_at?: string | null;
  show_phone_to_connections: boolean;
  locale: Locale;
  created_at: string;
  gender?: string | null;
  date_of_birth?: string | null;
  academic_title?: string | null;
  is_manager?: boolean | null;
  current_interests?: string[];
  top_career_challenges?: string[];
  interested_opportunities?: string[];
  interested_in_mentoring?: string[];
  cv_url?: string | null;
  /** Q25 B: uploaded PDF CV (Cloud Storage object), visible to the insiders a member asks and to admins. */
  cv_file?: string | null;
  /** Q22 B: "Don't suggest me in Mashbakni". */
  ai_opt_out?: boolean;
  /** Q31: account deletion requested (done within 30 days). */
  deletion_requested_at?: string | null;
  company_id?: string | null;
  open_to_referrals?: boolean;
  open_to_chats?: boolean;
  help_offers?: string[];
  onboarded_at?: string | null;
  /** When the member finished or skipped the app tour (PLAN D91); it opens by itself until then. */
  tour_done_at?: string | null;
  notify_email?: boolean;
  notify_whatsapp?: boolean;
  notify_sms?: boolean;
  notify_prefs?: import("./notify/prefs").NotifyPrefs | null;
  /** When the member answered Home's one-time question about community news on WhatsApp (PLAN D90). */
  news_wa_asked_at?: string | null;
  /** PLAN D120: when the member last opted in to the optional messages (summary, reminders, news); null: never. */
  news_consent_at?: string | null;
  /** PLAN D118: one-time consent to pass the CV to a partner company or employer for a specific job (null: not asked). */
  cv_share?: boolean | null;
  /** When the current cv_share answer was given (the record of the consent). */
  cv_share_at?: string | null;
  phone_verified_at?: string | null;
  phone_verified_via?: "twilio" | "simulated" | null; // M5 decision 9
}

export interface Application {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  city: string | null;
  headline: string;
  company: string | null;
  sector: string | null;
  /** PLAN D125: up to two more fields of work (older rows: absent or null). */
  sector_2?: string | null;
  sector_3?: string | null;
  years_experience: number;
  linkedin_url: string | null;
  motivation: string;
  referral_source: string | null;
  /** PLAN D122: "conference" when the application came from the conference card (older rows: absent). */
  came_for?: string | null;
  age_confirmed: boolean;
  date_of_birth: string | null;
  gender: "male" | "female" | null;
  academic_title: string | null;
  is_manager: boolean | null;
  mentoring_participated: boolean | null;
  reject_reason: string | null;
  /** When the rejection notice is due (PLAN D110); null: none planned (not rejected, or rejected without notice) */
  reject_notify_at?: string | null;
  flagged: boolean;
  locale: Locale;
  status: ApplicationStatus;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface EventItem {
  id: string;
  title: L10n;
  description: L10n;
  cover_url: string | null;
  location: L10n;
  is_online: boolean;
  online_url: string | null;
  starts_at: string;
  ends_at: string;
  capacity: number | null;
  status: EventStatus;
  members_only: boolean;
  created_at: string;
  registration_ends_at?: string | null;
  waitlist_enabled?: boolean;
  cancellation_deadline_hours?: number;
  send_24h_reminder?: boolean;
  send_2h_reminder?: boolean;
  /** Members registered for this event may play Snake for the scoreboard (migration 0057). */
  snake_game?: boolean;
  program_id?: string | null;
  /** UX review 13 Nov 2026, item 31: a short recap after the event */
  recap?: string;
}

export interface EventWithStats extends EventItem {
  registered_count: number;
  /** Waitlisted registrations; admins only (0 for everyone else), review R25. */
  waitlist_count: number;
  my_registration: Registration | null;
}

export interface Registration {
  id: string;
  event_id: string;
  member_id: string;
  status: RegistrationStatus;
  checkin_code: string;
  checked_in_at: string | null;
  created_at: string;
  /** The answer to the event WhatsApp messages (PLAN D84). */
  rsvp?: "confirmed" | "declined" | null;
  feedback?: "great" | "ok" | "improve" | null;
  absence_reason?: "emergency" | "timing" | "forgot" | null;
  /** PLAN D124: the member's name shows on the event's "who's coming" list (new registrations yes, older ones no). */
  show_going?: boolean;
}

export interface Job {
  id: string;
  title: string;
  company: string;
  city: string | null;
  job_type: JobType;
  work_mode: WorkMode;
  is_managerial: boolean;
  description: string;
  requirements: string | null;
  apply_url: string | null;
  industry?: string | null;
  seniority?: string | null;
  notes_for_members?: string | null;
  archived?: boolean;
  posted_by: string | null;
  company_id?: string | null;
  source?: "member" | "careers" | "link";
  external_url?: string | null;
  location?: string | null;
  /** When the job page last tried to read the job's text from its own page (PLAN D91). */
  description_checked_at?: string | null;
  is_open: boolean;
  /** An admin closed the job: the poster cannot reopen or edit it (review R2, migration 0003_m3_fixes). */
  closed_by_admin: boolean;
  expires_at: string;
  created_at: string;
}

export interface JobWithPoster extends Job {
  poster: Pick<Profile, "id" | "full_name_ar" | "full_name_en" | "avatar_url" | "headline" | "company"> | null;
  /** The viewer's newest request; insider = the chosen insider from member_profiles (null when none was chosen, or the
   *  insider is no longer an active member), review R20. */
  my_referral: (ReferralRequest & { insider: MiniProfile | null }) | null;
  referral_count: number;
  company_ref?: Pick<Company, "id" | "slug" | "name" | "name_ar" | "name_he" | "logo_url" | "website" | "is_partner" | "sector"> | null;
  insiders_count?: number;
}

export interface ReferralRequest {
  id: string;
  job_id: string;
  requester_id: string;
  message: string;
  cv_url: string | null;
  /** Q25 B: uploaded PDF CV, the requester picks it or a link. */
  cv_file?: string | null;
  status: RequestStatus;
  responded_at: string | null;
  created_at: string;
  insider_id?: string | null;
  /** Addressed to the job's poster (no insider chosen at insert); review R1. */
  to_poster?: boolean;
  insider_note?: string | null;
  outcome?: ReferralOutcome | null;
  outcome_at?: string | null;
}

export type ReferralOutcome = "interview" | "offer" | "hired" | "no_news" | "rejected";

export interface Connection {
  id: string;
  requester_id: string;
  recipient_id: string;
  message: string;
  status: RequestStatus;
  responded_at: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  member_id: string;
  kind: string;
  title: L10n;
  body: L10n;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Program {
  id: string;
  slug: string;
  title: L10n;
  summary: L10n;
  body: L10n;
  target_audience: L10n[];
  benefits: L10n[];
  icon_url: string | null;
  image_url: string | null;
  sessions_count: number | null;
  duration_months: number | null;
  color: string;
  icon: string;
  sort_order: number;
  /** UX review 13 Nov 2026, item 27: shown as a group in the member area */
  is_group?: boolean;
  /** A closed group (the default): an admin adds its members, and only they see it (0012). */
  group_closed?: boolean;
  is_active: boolean;
}

export interface Faq {
  id: string;
  question: L10n;
  answer: L10n;
  sort_order: number;
  is_active: boolean;
}

export interface MemberReview {
  id: string;
  name: L10n;
  role_title: L10n;
  organization: string | null;
  photo_url: string | null;
  /** A short line shown in bold above the quote on the home page; empty languages show no headline. */
  headline: L10n;
  quote: L10n;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  locale: Locale;
  replied_at: string | null;
  /** Spam (D63): when it was marked, by an admin or on arrival. */
  spam_at: string | null;
  /** Filed as spam on arrival, because the sender's name had been marked three times. */
  spam_auto: boolean;
  created_at: string;
}

/** Site settings keyed like the live platform (HERO_SECTION, HOW_IT_WORKS_SECTION, CONTACT_INFO ...). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SiteSettings = Record<string, any>;

export interface DropdownOption {
  id: number;
  type: string;
  key: string;
  label: L10n;
  sort_order: number;
  is_active: boolean;
  status: "approved" | "pending";
}

export type MiniProfile = Pick<Profile, "id" | "full_name_ar" | "full_name_en" | "avatar_url" | "headline" | "company">;

/** Columns of public.member_profiles (decision 1): what one member may see of another. */
export type PublicProfile = Pick<Profile,
  "id" | "full_name_ar" | "full_name_en" | "avatar_url" | "headline" | "company" | "company_id" | "sector" | "city" |
  "years_experience" | "linkedin_url" | "bio" | "career_goals" | "interests" | "help_offers" | "open_to_mentoring" |
  "open_to_referrals" | "open_to_chats" | "created_at" | "open_to" | "role_insight" | "expertise" | "sector_2" | "sector_3">;
export type RegisterResult = "registered" | "waitlist" | "full" | "closed" | "not_found";
/** registerForEvent (review R3, R6): created is true only when this call inserted the row (or reused a cancelled one),
 *  so the confirmation goes out once; promoted = members moved from the waitlist to registered by this call (send
 *  event_promoted; may include the viewer when their own waitlist row was promoted, result is then "registered"). */
export interface RegisterOutcome { result: RegisterResult; created: boolean; promoted: string[] }
export type CancelResult = { result: "cancelled"; promoted: string[] } | { result: "deadline" | "not_registered"; promoted: [] };
export type ConnectResult = "ok" | "exists" | "cooldown" | "rate" | "closed" | "invalid";
export type ReferralResult = "ok" | "duplicate" | "closed" | "invalid";
export type CvChoice = { kind: "file" } | { kind: "link"; url: string } | { kind: "none" };
export interface PendingCounts { referrals: number; connections: number }
export interface ReferralCv { requester_id: string; cv_file: string | null; cv_url: string | null }
export interface CheckinPreview { name: string; status: RegistrationStatus; checked_in_at: string | null }

export interface Company {
  id: string;
  slug: string;
  name: string;
  name_ar: string | null;
  name_he: string | null;
  aliases: string[];
  logo_url: string | null;
  website: string | null;
  sector: string | null;
  careers_url: string | null;
  location_filter: "israel" | "all";
  sync_enabled: boolean;
  /** A Co-Impact partner company (D65): a badge on the company and on its jobs. Admins set it. */
  is_partner: boolean;
  last_synced_at: string | null;
  last_sync_status: string | null;
  last_sync_count: number | null;
  created_at: string;
}
export interface CompanyCard extends Company { members: number; jobs: number; following: boolean }

/** A member who works at a company, with load figures used for fair rotation. */
export interface Insider extends MiniProfile {
  pending: number; accepted: number; answered: number; total: number; last_asked: string | null;
  sector?: string | null; open_to_chats?: boolean;
}
export interface MemberStats { referrals: number; chats: number; answers: number; hires: number }

export interface Ask {
  // member_id is null when the author's account was deleted (docs/plans/M3.md decision 12).
  id: string; member_id: string | null; kind: "ask" | "offer"; title: string; body: string; tags: string[];
  status: "open" | "closed"; created_at: string; closed_at: string | null;
}
/** author null: the author's account was deleted (member_id null, "No name" label; docs/plans/M4.md decision 1). */
export interface AskWithAuthor extends Ask { author: MiniProfile | null; replies: number; my_reply: boolean }
export interface AskReply { id: string; ask_id: string; member_id: string | null; message: string; created_at: string; author: MiniProfile | null }

export interface ReferralFull extends ReferralRequest {
  job: Pick<Job, "id" | "title" | "company" | "company_id" | "external_url" | "apply_url">;
  requester: MiniProfile;
  insider: MiniProfile | null;
  direction: "incoming" | "outgoing";
}

export interface ConnectionWithPeople extends Connection {
  other: MiniProfile;
  direction: "incoming" | "outgoing";
  phone: string | null;
}

export interface ReferralWithRequester extends ReferralRequest {
  requester: MiniProfile;
}

export interface AttendeeRow extends Registration {
  member: MiniProfile & { email: string };
}

// ---------- M2: audit log, delivery log, template overrides, analytics (docs/plans/M2.md section 2) ----------
export type AuditAction =
  | "application.review" | "member.update" | "settings.save" | "settings.reset" | "content.seed"
  | "program.save" | "program.delete" | "faq.save" | "faq.delete" | "review.save" | "review.delete"
  | "dropdown.save" | "dropdown.approve" | "dropdown.delete" | "template.save" | "template.reset"
  | "notify.test" | "message.reply" | "message.replied" | "message.spam" | "message.not_spam" | "message.spam_deleted"
  | "event.save" | "event.delete" | "event.checkin" | "event.promote" | "event.tables" | "job.update" | "job.delete"
  | "company.save" | "company.delete" | "member.delete"
  | "company.sync" | "broadcast.send"
  | "phone.verify" | "account.open_by_phone" | "whatsapp.optout" | "members.export" | "cv.view"
  | "event.whatsapp" | "event.autoflow" | "event.answer" | "campaign.send" | "campaign.test" | "whatsapp.reply"
  | "calendar.connect" | "calendar.disconnect"
  | "preapproved.add" | "preapproved.remove" | "application.auto_approve";
export interface AuditEntry { id: number; actor: string | null; actor_name: string | null; action: AuditAction; detail: Record<string, unknown>; created_at: string }
export type MessageStatus = "pending" | "sent" | "failed" | "skipped" | "simulated";
export interface MessageLogRow {
  id: string; channel: Channel; provider: string | null; template: string | null; recipient: string;
  member_id: string | null; status: MessageStatus; attempts: number; error: string | null; subject: string | null;
  body: string | null; created_at: string; sent_at: string | null;
  // M5 (docs/plans/M5.md decisions 2 and 8)
  payload: { name: string; lang: string; params: string[] } | null; provider_message_id: string | null;
  delivery_status: DeliveryStatus | null; delivery_at: string | null; delivery_error: string | null;
}
export interface TemplateOverride {
  key: string; subject: Partial<L10n>; body: Partial<L10n>; whatsapp_template: { name?: string; lang?: string };
  email_enabled: boolean; whatsapp_enabled: boolean; updated_at?: string;
}
export interface AnalyticsSummary {
  days: number; views: number; byDay: { day: string; views: number }[]; topPaths: { path: string; views: number }[];
  referrers: { host: string; views: number }[]; devices: { mobile: number; desktop: number };
  funnel: { started: number; step2: number; step3: number; submitted: number };
}

// ---------- M4: asks and offers, share from a link, broadcast, digest (docs/plans/M4.md section 2) ----------
export type AskReplyResult = "ok" | "duplicate" | "closed" | "own" | "invalid";
export interface AskInput { kind: "ask" | "offer"; title: string; body: string; tags: string[] }
export interface JobPreview {
  title: string; company: string | null; location: string | null; description: string | null; url: string;
  job_type?: JobType; work_mode?: WorkMode; is_managerial?: boolean;
}
export type BroadcastAudience = "all" | "mentors" | `sector:${string}`;
export interface BroadcastInput { title: string; message: string; audience: BroadcastAudience; link: string | null; email: boolean; whatsapp: boolean }
export interface BroadcastRow {
  id: string; title: string; body: string; audience: string; channels: string[]; link: string | null; recipients: number;
  status: "queued" | "enqueued"; created_at: string; created_by_name: string | null;
  email: { pending: number; sent: number; simulated: number; failed: number };
}
export interface DigestRun { week: string; started_at: string; finished_at: string | null; members: number; queued: number }

// ---------- M5: channels, phone verification, Mashbakni (docs/plans/M5.md section 2) ----------
export type Channel = "email" | "whatsapp" | "sms";
export type DeliveryStatus = "sent" | "delivered" | "read" | "failed";
export interface AssistantMember {
  id: string; full_name_ar: string; full_name_en: string; headline: string | null; company: string | null; sector: string | null;
  city: string | null; years_experience: number | null; open_to_mentoring: boolean; connection: "accepted" | "pending" | null;
  role_insight?: string | null; expertise?: string[] | null;
}
export interface AiUsageSummary { month: string; costUsd: number; capUsd: number; calls: number; today: number; members: number; paused: boolean }
