import type { L10n, Locale } from "@/i18n/config";
import type {
  Application, ApplicationStatus, AttendeeRow, ConnectionWithPeople, ContactMessage, EventItem, EventWithStats, Faq,
  JobType, JobWithPoster, MemberReview, Notification, Profile, Program, ReferralWithRequester, RequestStatus, SiteSettings,
  WorkMode, Connection, Job, DropdownOption, Company, CompanyCard, Insider, MemberStats, AskWithAuthor, AskReply, ReferralFull, ReferralOutcome,
  AuditAction, AuditEntry, AnalyticsSummary, MessageLogRow, MessageStatus, TemplateOverride,
  PublicProfile, RegisterOutcome, CancelResult, ConnectResult, ReferralResult, CvChoice, PendingCounts, ReferralCv, CheckinPreview,
  AskInput, AskReplyResult, BroadcastInput, BroadcastRow, DigestRun, AssistantMember, AiUsageSummary,
} from "../types";
import type { PreapprovedEntry } from "../preapproved";

export interface PreapprovedRow { id: string; kind: "email" | "phone"; value: string; note: string | null; created_at: string; used_at: string | null; expires_at: string }

export interface EventSurvey { rating: number; comment: string; improve: string }

export interface MemberCard extends PublicProfile {
  connection: Connection | null;
  /** connection_phone(): only after an accepted connection and only when the member shares it (Q26). */
  phone: string | null;
}

export interface ApplicationInput {
  full_name: string; email: string; phone: string; city?: string | null; headline: string; company?: string | null;
  sector?: string | null; sector_2?: string | null; sector_3?: string | null; years_experience: number; linkedin_url?: string | null; motivation: string;
  referral_source?: string | null; age_confirmed: boolean;
  date_of_birth?: string | null; gender?: "male" | "female" | null; academic_title?: string | null;
  is_manager?: boolean | null; mentoring_participated?: boolean | null; locale?: string;
  whatsapp_opt_in?: boolean; sms_opt_in?: boolean;
  /** PLAN D120: the optional consent to news, summaries and reminders. */
  news_consent?: boolean;
  /** PLAN D122: "conference" when the application came from the conference card. */
  came_for?: "conference" | null;
}
export interface ContactInput { name: string; email: string; phone: string | null; subject: string | null; message: string; locale: Locale }
export interface JobInput {
  title: string; company: string; city?: string | null; job_type: JobType; work_mode: WorkMode; is_managerial: boolean;
  description: string; requirements?: string | null; apply_url?: string | null;
  company_id?: string | null; source?: "member" | "link"; external_url?: string | null; location?: string | null;
}
export type ProfilePatch = Partial<Pick<Profile,
  "full_name_ar" | "full_name_en" | "phone" | "headline" | "company" | "sector" | "sector_2" | "sector_3" | "city" | "years_experience" | "linkedin_url" |
  "bio" | "career_goals" | "interests" | "open_to_mentoring" | "show_phone_to_connections" | "locale" | "notify_email" |
  "notify_whatsapp" | "notify_sms" | "notify_prefs" | "company_id" | "open_to_referrals" | "open_to_chats" | "help_offers" |
  "cv_url" | "ai_opt_out" | "job_search" | "open_to" | "mentor_requested_at" | "mentee_requested_at" | "role_insight" | "job_fields" | "job_roles" | "expertise" |
  "job_regions" | "job_modes" | "job_types" | "job_manage">>;   // avatar_url, cv_file and phone_verified_at are server-only (docs/plans/M3.md decision 1)

export interface CompanyInput {
  id?: string; slug: string; name: string; name_ar?: string | null; name_he?: string | null; aliases?: string[];
  logo_url?: string | null; website?: string | null; sector?: string | null; careers_url?: string | null;
  location_filter?: "israel" | "all"; sync_enabled?: boolean;
  /** Admins only (D65); a member's "add a company" never sets it. */
  is_partner?: boolean;
}
export interface SyncedJobRow {
  external_id: string; title: string; url: string; location: string | null; description?: string | null;
  job_type?: JobType; work_mode?: WorkMode; is_managerial?: boolean;
}

/** checkin (review R8): a waitlisted ticket is refused with reason "waitlist" and the member's name. */
export interface DoorRow { id: string; name_ar: string | null; name_en: string | null; checked_in_at: string | null }

export type CheckinResult =
  /** table (PLAN D127): the guest's table number, null when no place is free, and reg, their registration; both left out when the event has no tables */
  | { ok: true; already: boolean; name: string; table?: number | null; reg?: string }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "waitlist"; name: string };

/** reviewApplication (review R17): changed = the status changed (notify only then); duplicate = moving it back to
 *  pending would give the email a second pending application (applications_one_pending_idx). */
export type ReviewApplicationResult =
  | { result: "ok"; app: Application; changed: boolean }
  | { result: "not_found" | "duplicate"; app: null };

/** Waitlist promotions caused by an account deletion (review R3): send event_promoted to each member. */
export interface EventPromotions { eventId: string; memberIds: string[] }

/** Six numbers about how members use the app, last 30 days (member experience review, 13 Nov 2026). Counts, so the
 *  page shows "7 of 12" and never a percentage of a handful. */
export interface MemberHealth {
  joined: number; activated: number;      // joined in the last 30 days; of them, acted within 7 days of joining
  active: number; seen7: number;          // active members; opened the app in the last 7 days
  requests: number; answered3: number;    // chat and referral requests at least 3 days old; answered within 3 days
  asks: number; replied2: number;         // posts at least 48 hours old; first reply within 48 hours
  emails: number; opened: number; clicked: number; // tracked emails sent to members (PLAN D59); opened; button tapped
  event: { title: Record<string, string>; registered: number; attended: number; answers: number; average: number | null } | null; // the last event
}

export interface AdminStats {
  members: number; pending: number; events: number; jobs: number; connections: number; referrals: number;
}

export interface PlatformStats {
  members: number; events_upcoming: number; jobs_open: number; connections: number; programs: number;
  companies?: number; referrals?: number; hires?: number;
}

export interface Repo {
  // content
  getSettings(): Promise<SiteSettings>;
  saveSettings(patch: Partial<SiteSettings>): Promise<void>;
  listPrograms(opts?: { all?: boolean }): Promise<Program[]>;
  getProgram(slug: string): Promise<Program | null>;
  /** UX review 13 Nov 2026, item 27: groups (programs marked as groups) with their member counts and whether the
   *  viewer joined; the members of one group; join or leave. */
  /** Open groups, and the closed groups the viewer is in (an admin sees every group). */
  listGroups(viewerId: string): Promise<(Program & { members: number; joined: boolean })[]>;
  /** Admin: every member of a group with the email, newest first; add (by email) or remove one. */
  adminGroupMembers(programId: string): Promise<{ id: string; name_ar: string | null; name_en: string | null; email: string | null; headline: string | null }[]>;
  adminSetGroupMember(programId: string, who: { email?: string; memberId?: string }, on: boolean): Promise<"ok" | "not_found">;
  /** The other members who came to an event, for a member who came, until 14 days after it (0012). */
  eventAttendees(eventId: string): Promise<MemberCard[]>;
  /** PLAN D124: registered members of an upcoming event who show their name, newest first, with the viewer's connection. */
  eventGoing(eventId: string, viewerId: string): Promise<MemberCard[]>;
  /** PLAN D124: show or hide the viewer's own name on an event's "who's coming" list. */
  setMyGoing(eventId: string, show: boolean): Promise<void>;
  /** Home's "you met people at <event>?" card (28 Nov 2026): the events of the last 8 days the viewer came to, each with
   *  the others who came (event_attendees, so the D50 rules decide) and the viewer's connection with each of them. */
  afterEventCandidates(viewerId: string): Promise<{ event: { id: string; title: L10n; ends_at: string }; people: MemberCard[] }[]>;
  groupMembers(programId: string): Promise<MemberCard[]>;
  setGroupMember(viewerId: string, programId: string, on: boolean): Promise<void>;
  upsertProgram(p: Program): Promise<void>;
  deleteProgram(id: string): Promise<void>;
  listFaqs(opts?: { all?: boolean }): Promise<Faq[]>;
  upsertFaq(f: Faq): Promise<void>;
  deleteFaq(id: string): Promise<void>;
  listReviews(opts?: { all?: boolean }): Promise<MemberReview[]>;
  upsertReview(r: MemberReview): Promise<void>;
  deleteReview(id: string): Promise<void>;
  /** duplicate: the email is already with us; phone: the number is (PLAN D129). */
  createApplication(a: ApplicationInput): Promise<"ok" | "duplicate" | "phone">;
  /** PLAN D122: the viewer's latest approved application, whether it came from the conference card (my_came_for()). */
  myCameFor(): Promise<{ came_for: string | null; approved_at: string | null } | null>;
  /** all = admin view (inactive and pending), as viewer, no built-in fallback. */
  listDropdowns(opts?: { all?: boolean }): Promise<DropdownOption[]>;
  suggestDropdown(type: string, key: string): Promise<void>;
  /** With id: updates the given fields. Without id (bulk add, review R18): inserts a new key; an existing key keeps its
   *  label, order and active flag, and only a pending suggestion is upgraded to the given approved status. */
  upsertDropdown(d: Partial<DropdownOption> & { type: string; key: string }): Promise<void>;
  deleteDropdown(id: number): Promise<void>;
  platformStats(): Promise<PlatformStats>;
  /** Anonymous insert, no returning. `spam`: the sender's name was marked as spam three times in the last 180
   *  days, so the message was filed as spam on arrival (D63); the caller sends no reply and no alert for it. */
  createContactMessage(m: ContactInput): Promise<{ spam: boolean }>;

  // events
  listEvents(opts: { when: "upcoming" | "past" | "all"; viewerId?: string | null; includeDrafts?: boolean; publicOnly?: boolean }): Promise<EventWithStats[]>;
  /** UX review 13 Nov 2026, item 12: the member's vote for the next event's topic (an option index), their votes, and
   *  the counts per topic for admins. */
  voteEventTopic(viewerId: string, topic: number): Promise<void>;
  /** The survey after an event (Mostafa, 13 Nov 2026): the member's own answer, saving it (the texts only when given),
   *  the newest event of the last 14 days they were at and have not answered, and the results for admins. */
  mySurvey(viewerId: string, eventId: string): Promise<EventSurvey | null>;
  saveSurvey(viewerId: string, eventId: string, s: { rating: number; comment?: string; improve?: string }): Promise<void>;
  pendingSurvey(viewerId: string): Promise<{ id: string; title: L10n } | null>;
  surveyResults(eventId: string): Promise<{ count: number; average: number | null; byRating: number[]; answers: { comment: string; improve: string; at: string }[] }>;
  myEventTopicVotes(viewerId: string): Promise<number[]>;
  eventTopicCounts(): Promise<{ topic: number; votes: number }[]>;
  /** A cancelled event comes back only to a member who holds a registration for it (status 'cancelled', review R24). */
  getEvent(id: string, viewerId?: string | null): Promise<EventWithStats | null>;
  registerForEvent(eventId: string, viewerId: string): Promise<RegisterOutcome>;
  cancelRegistration(eventId: string, viewerId: string): Promise<CancelResult>;
  /** Admin; audit event.save; promotes the waitlist when the capacity grew. */
  upsertEvent(e: EventItem): Promise<{ id: string; promoted: string[] }>;
  deleteEvent(id: string): Promise<void>;
  listAttendees(eventId: string): Promise<AttendeeRow[]>;
  checkin(eventId: string, code: string): Promise<CheckinResult>;
  /** Door helpers (13 Nov 2026): may the viewer check tickets in for this event (an admin, or a helper of this event). */
  atDoor(eventId: string): Promise<boolean>;
  /** Who holds a seat, by name, for the door page; empty unless atDoor. */
  doorList(eventId: string): Promise<DoorRow[]>;
  doorPreview(eventId: string, code: string): Promise<CheckinPreview | null>;
  /** Check-in at the door by ticket code or by the row of the door list. */
  doorCheckin(eventId: string, by: { code?: string; reg?: string }): Promise<CheckinResult>;
  /** Admin: the door helpers of an event, and adding (by email) or removing one. */
  listEventHelpers(eventId: string): Promise<{ id: string; name_ar: string | null; name_en: string | null; email: string | null }[]>;
  setEventHelper(eventId: string, who: { email?: string; memberId?: string }, on: boolean): Promise<"ok" | "not_found">;

  // members & connections
  getProfile(id: string): Promise<Profile | null>;
  updateProfile(id: string, patch: ProfilePatch): Promise<void>;
  /** UX review 13 Nov 2026, item 10: marks this visit (at most every 30 minutes) and returns the visit before it. */
  touchSeen(): Promise<string | null>;
  /** Newest first; limit defaults to 300 (at most 1501: five "Show more" steps and the probe row). */
  /** `helps`: members who offer any of these kinds of help (the option's text in the three languages). `places`:
   *  members whose city names one of these localities (a region). Both are filters of the directory (15 Nov 2026). */
  listMembers(opts: { viewerId: string; q?: string; sector?: string; mentor?: boolean; companyId?: string; chats?: boolean; helps?: string[]; places?: string[]; limit?: number }): Promise<MemberCard[]>;
  memberStats(ids: string[]): Promise<Record<string, MemberStats>>;
  getMember(id: string, viewerId: string): Promise<MemberCard | null>;
  requestConnection(from: string, to: string, message: string): Promise<ConnectResult>;
  respondConnection(id: string, viewerId: string, accept: boolean): Promise<boolean>;
  listConnections(viewerId: string): Promise<ConnectionWithPeople[]>;
  /** «تحدّثتما؟» (D121): the viewer's own answers about the تشبيك requests they sent (connection_talked, 0052). */
  listTalked(viewerId: string): Promise<{ connection_id: string; answer: "yes" | "not_yet"; answered_at: string }[]>;
  /** The asker of an accepted request answers «نعم» (yes) or «ليس بعد»; false when it is not theirs or not accepted. */
  answerTalked(id: string, viewerId: string, yes: boolean): Promise<boolean>;
  /** Auto-accept list (PLAN D123, migration 0054): admins only; a visitor or member reads nothing and writes nothing. */
  listPreapproved(): Promise<PreapprovedRow[]>;
  /** Adds entries (existing ones get a fresh 30 days). Returns how many were new. */
  addPreapproved(entries: PreapprovedEntry[], note: string | null): Promise<number>;
  removePreapproved(id: string): Promise<void>;
  /** After the join form stored an application: accepts it when its email or phone is on the list (each entry once);
   *  byEmail = an email entry matched. Null otherwise. */
  autoApproveListed(email: string): Promise<{ app: Application; byEmail: boolean } | null>;
  /** After an admin added entries: the pending applications that already match, accepted now. Admins only. */
  approveListedPending(): Promise<Application[]>;

  // jobs & referrals
  /** withInsiders: only jobs with at least one insider (insiders_count > 0), filtered in SQL before the limit.
   *  mix: a seed (member and day). The list is then mixed instead of newest first: jobs members posted in the last 14
   *  days lead (newest first), then one job of each company, then a second one of each, and so on; which job of a
   *  company comes first, and the order of the companies, follow the seed (Mostafa, 14 Nov 2026: one company's
   *  import filled the first screens). The same seed gives the same order, so "Show more" keeps rows in place. */
  listJobs(opts: { viewerId: string; q?: string; managerialOnly?: boolean; includeClosed?: boolean; companyId?: string; companyIds?: string[]; source?: "member" | "careers"; mine?: boolean; withInsiders?: boolean; titleTerms?: string[]; places?: string[]; partnersOnly?: boolean; limit?: number; mix?: string }): Promise<JobWithPoster[]>;
  getJob(id: string, viewerId: string): Promise<JobWithPoster | null>;
  createJob(viewerId: string, j: JobInput): Promise<string>;
  setJobOpen(id: string, viewerId: string, open: boolean, asAdmin?: boolean): Promise<void>;
  deleteJob(id: string): Promise<void>;
  /** id = the new request's id when result is "ok" (review R22), else null. */
  requestReferral(r: { jobId: string; viewerId: string; insiderId: string | null; message: string; cv: CvChoice }): Promise<{ result: ReferralResult; id: string | null }>;
  listReferralsForJob(jobId: string): Promise<ReferralWithRequester[]>;
  respondReferral(id: string, viewerId: string, accept: boolean, note?: string | null): Promise<boolean>;
  withdrawReferral(id: string, viewerId: string): Promise<boolean>;
  referralOutcome(id: string, viewerId: string, outcome: ReferralOutcome): Promise<boolean>;
  listMyReferrals(viewerId: string): Promise<ReferralFull[]>;

  // companies & insiders
  listCompanies(opts: { viewerId: string; q?: string }): Promise<CompanyCard[]>;
  getCompany(idOrSlug: string): Promise<Company | null>;
  /** Is this host name the website of a company the viewer can read? (the logo route fetches icons only for those) */
  companyHasHost(host: string): Promise<boolean>;
  companyInsiders(companyId: string): Promise<Insider[]>;
  followCompany(viewerId: string, companyId: string, on: boolean): Promise<void>;
  followedCompanyIds(viewerId: string): Promise<string[]>;
  upsertCompany(c: CompanyInput, viewerId: string): Promise<string>;
  deleteCompany(id: string): Promise<void>;
  listCompaniesAll(): Promise<Company[]>;
  /** Stores jobs imported from a careers site; closes jobs that disappeared. Service pool. closeMissing default true; false for failed or
   *  suspicious syncs (docs/plans/M4.md decision 4). */
  saveSyncedJobs(company: Company, jobs: SyncedJobRow[], status: string, opts?: { closeMissing?: boolean }): Promise<{ added: number; updated: number; closed: number }>;

  // asks & offers
  /** authorId: only that member's posts (the member profile page). */
  listAsks(opts: { viewerId: string; kind?: "ask" | "offer"; mine?: boolean; includeClosed?: boolean; authorId?: string; tag?: string }): Promise<AskWithAuthor[]>;
  getAsk(id: string, viewerId: string): Promise<{ ask: AskWithAuthor; replies: AskReply[] } | null>;
  createAsk(viewerId: string, a: AskInput): Promise<string>;
  setAskStatus(id: string, viewerId: string, status: "open" | "closed"): Promise<void>;
  replyAsk(askId: string, viewerId: string, message: string): Promise<AskReplyResult>;

  // notifications
  listNotifications(viewerId: string): Promise<Notification[]>;
  unreadCount(viewerId: string): Promise<number>;
  /** The newest unread notification, for the live toast (PLAN D112) */
  latestUnread(viewerId: string): Promise<Notification | null>;
  markAllRead(viewerId: string): Promise<void>;
  /** Marks one of the viewer's notifications as read; returns its link (null when it has none or is not theirs). */
  markRead(id: string): Promise<string | null>;

  // admin
  /** Installs default programs, FAQs, testimonials and settings into empty tables. Returns rows added. */
  seedDefaults(): Promise<number>;
  adminStats(): Promise<AdminStats>;
  memberHealth(): Promise<MemberHealth>;
  listApplications(status?: ApplicationStatus): Promise<Application[]>;
  reviewApplication(id: string, status: ApplicationStatus, note: string | null, rejectReason?: string | null, rejectNotice?: boolean): Promise<ReviewApplicationResult>;
  getApplication(id: string): Promise<Application | null>;
  listAllMembers(): Promise<Profile[]>;
  addNotifications(memberIds: string[], kind: string, title: L10n, body: L10n, link: string | null): Promise<void>;
  adminUpdateMember(id: string, patch: Partial<Pick<Profile, "role" | "status" | "open_to_mentoring">> & { clearMentorRequest?: boolean }): Promise<void>;
  listMessages(): Promise<ContactMessage[]>;
  /** Admin (review E1). */
  countUnrepliedMessages(): Promise<number>;
  /** Admin (review E1); null when unknown. */
  getMessage(id: string): Promise<ContactMessage | null>;
  markMessageReplied(id: string): Promise<void>;
  /** Admin (D63). Marks this message as spam; with `sameName`, every inbox message from the same sender name too.
   *  Returns how many were moved. */
  markMessageSpam(id: string, sameName: boolean): Promise<number>;
  /** Admin (D63). Back to the inbox. */
  unmarkMessageSpam(id: string): Promise<void>;
  /** Admin (D63). Deletes every spam message for good; returns how many. */
  deleteSpamMessages(): Promise<number>;
  listAllJobs(): Promise<(Job & { poster_name: string; referral_count: number })[]>;

  // admin, new in M2 (docs/plans/M2.md section 2): every one runs as the session viewer, so RLS limits them to admins
  audit(action: AuditAction, detail?: Record<string, unknown>): Promise<void>;
  /** Newest first, default limit 50, before = id cursor. */
  listAudit(opts?: { limit?: number; before?: number; action?: AuditAction }): Promise<AuditEntry[]>;
  /** Days ending today (Asia/Jerusalem). */
  analyticsSummary(days: number): Promise<AnalyticsSummary>;
  /** before = created_at ISO cursor, default limit 100. */
  listMessageLog(opts?: { limit?: number; before?: string; channel?: MessageLogRow["channel"]; status?: MessageStatus; template?: string }): Promise<MessageLogRow[]>;
  listTemplateOverrides(): Promise<TemplateOverride[]>;
  /** Upsert by key; audit template.save; clears the notify template cache. */
  saveTemplateOverride(t: TemplateOverride): Promise<void>;
  /** Reset to defaults; audit template.reset. */
  deleteTemplateOverride(key: string): Promise<void>;
  /** defaultSettings[key]; audit settings.reset. */
  resetSetting(key: string): Promise<void>;

  // new in M3 (docs/plans/M3.md section 2)
  /** Incoming pending referral and chat requests (Activity badge). */
  pendingCounts(viewerId: string): Promise<PendingCounts>;
  /** set_deletion_request(): sets deletion_requested_at once, or clears it. */
  setDeletionRequest(viewerId: string, on: boolean): Promise<void>;
  /** As viewer: RLS decides who may read the referral row. */
  getReferralCv(referralId: string): Promise<ReferralCv | null>;
  /** Admin; audit event.promote; returns the promoted member ids. */
  promoteWaitlist(eventId: string): Promise<string[]>;
  /** Admin. */
  checkinPreview(eventId: string, code: string): Promise<CheckinPreview | null>;
  /** Admin (decision 12); audit member.delete; returns the storage prefixes to delete and the waitlist promotions the
   *  freed seats caused (review R3: send event_promoted). */
  deleteMemberAccount(id: string): Promise<{ prefixes: string[]; promoted: EventPromotions[] }>;

  // new in M4 (docs/plans/M4.md section 2)
  /** Service pool: sync_enabled, careers_url set, last_synced_at null or older than olderThanHours (default 20), oldest first. */
  listSyncableCompanies(o?: { olderThanHours?: number; limit?: number }): Promise<Company[]>;
  /** Admin; inserts the broadcast (status queued), counts the audience, audit broadcast.send. A nonce already used
   *  (double submit, review D7) inserts nothing and returns that broadcast with duplicate: true. */
  createBroadcast(b: BroadcastInput & { nonce: string }, viewerId: string): Promise<{ id: string; recipients: number; duplicate: boolean }>;
  /** Admin; newest first (default 20), email progress from message_log by batch. */
  listBroadcasts(limit?: number): Promise<BroadcastRow[]>;
  /** Admin; the latest digest_runs row. */
  lastDigest(): Promise<DigestRun | null>;

  // new in M5 (docs/plans/M5.md section 2)
  /** As viewer through assistant_members (decision 12): at most `limit` (default 250), ranked by terms, then accepted
   *  connections, then last_seen_at desc nulls last; never the viewer. Terms are escaped for ILIKE. */
  listAssistantMembers(viewerId: string, o: { terms: string[]; limit?: number }): Promise<AssistantMember[]>;
  /** Admin; the current Asia/Jerusalem month. */
  aiUsageSummary(): Promise<AiUsageSummary>;
}

export type { RequestStatus };
