import { fieldsOf, sharedField } from "./fields";
import { cvFieldTerms, fieldSearchTerms, fieldTerms, isJobField, jobFieldTerms } from "./job-fields";
import { prefFit, prefsOf } from "./job-prefs";
import { MGMT, wantsManagement } from "./match";
import { JOB_GOAL, optionIndex } from "./onboarding-answers";
import { regionOf } from "./regions";
import type { EventWithStats, JobWithPoster, Profile } from "./types";

/*
 * Recommendations from the member's own profile (Mostafa, 12 Nov 2026): jobs, people and events are ranked by what
 * the profile says, and every suggestion carries the reason, so the member can see why it is there.
 * Rule-based like lib/match.ts (spec 7.10): no AI call, only facts the member can check. Jobs add to match.fit()
 * (followed company, management goal, field, colleagues inside): the member's role, interests and city.
 * All functions are pure; the pages pass the rows they already load.
 */

export type Why = { key: string; x?: string };

type Viewer = Pick<Profile, "career_goals" | "headline" | "years_experience" | "sector" | "city" | "interests" | "current_interests" | "company_id"> & { sector_2?: string | null; sector_3?: string | null; job_search?: string | null; mentee_requested_at?: string | null; bio?: string | null; company_sector?: string | null; cv_text?: string | null; job_fields?: string[] | null; job_roles?: string[] | null;
  job_regions?: string[] | null; job_modes?: string[] | null; job_types?: string[] | null; job_manage?: string | null };

/** What the member said they are looking for (PLAN D91): job-field keys and role names in their own words. */
const targetsOf = (v: { job_fields?: string[] | null; job_roles?: string[] | null }) => ({
  fields: (v.job_fields ?? []).filter(isJobField),
  roles: (v.job_roles ?? []).map((r) => r.trim()).filter((r) => r.length >= 2),
});

// Words that say nothing about a role or a topic on their own
const GENERIC = new Set([
  "senior", "junior", "lead", "staff", "principal", "manager", "management", "engineer", "engineering", "developer", "specialist",
  "associate", "expert", "team", "group", "head", "director", "intern", "student", "the", "and", "for", "with", "from", "israel",
  "مدير", "مديرة", "مهندس", "مهندسة", "أول", "في", "من", "على", "إلى", "عن", "مع",
  "מנהל", "מנהלת", "מהנדס", "מהנדסת", "בכיר", "בכירה", "של", "עם", "על",
]);

/** Lower-case words of 3 letters or more, in any of the three languages, without the Arabic article. */
export function words(s: string | null | undefined): string[] {
  return (s ?? "").toLowerCase().normalize("NFKC").split(/[^\p{L}\p{N}+#]+/u)
    .map((w) => (/^ال.{3,}/.test(w) ? w.slice(2) : w)).filter((w) => w.length >= 3 || /^(?:ux|ui|qa|bi|ai|hr|pm|c\+\+|c#|go)$/.test(w));
}
const topicWords = (s: string | null | undefined) => words(s).filter((w) => !GENERIC.has(w));
// For what a member needs or offers, "management" and "interview" are the point, so only filler words are dropped
const FILLER = new Set([
  "the", "and", "for", "with", "from", "into", "about", "your", "you", "are", "can", "how", "what", "some", "someone", "could", "would",
  "please", "have", "has", "that", "this", "who", "any", "more", "new", "first", "getting", "looking", "moving", "finding", "other", "members",
  "في", "من", "على", "إلى", "عن", "مع", "أو", "ما", "هل", "كيف", "أي", "أول",
  "של", "עם", "על", "או", "מה", "איך", "אני",
]);
const needWords = (s: string | null | undefined) => words(s).filter((w) => !FILLER.has(w));
const same = (a?: string | null, b?: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
const has = (text: string, phrase: string) => {
  const p = phrase.trim().toLowerCase();
  return p.length >= 2 && new RegExp(`(?:^|[^\\p{L}\\p{N}])${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|[^\\p{L}\\p{N}])`, "u").test(text);
};

// ---------- jobs ----------
type RecJob = Pick<JobWithPoster, "company_id" | "is_managerial" | "title" | "description" | "insiders_count" | "location" | "city"> & {
  company_ref?: { is_partner?: boolean; sector?: string | null } | null; work_mode?: string | null; job_type?: string | null; source?: string | null };

// The kind of work a title names (UX review 13 Nov 2026, items 16 to 18): "Product Manager" and "Test Product Engineer"
// share the word "product" and are different jobs. The family is the role word of the title's head, the part before the
// first comma, dash or bracket ("Manager, DFT Architecture" is a manager; "Fuse Configuration Manager, IC Product
// Engineering" is a manager of fuse configuration, not a product role).
const FAMILY: [RegExp, string][] = [
  [/^(manager|managers|director|head|vp|chief|lead|leader|مدير|مديرة|قائد|قائدة|مسؤول|مسؤولة|מנהל|מנהלת|ראש)$/, "manager"],
  [/^(engineer|engineers|developer|programmer|مهندس|مهندسة|מהנדס|מהנדסת|מפתח|מפתחת)$/, "engineer"],
  [/^(analyst|محلل|محللة|אנליסט|אנליסטית)$/, "analyst"],
  [/^(accountant|auditor|controller|bookkeeper|محاسب|محاسبة|مدقق|مدققة|רואה|חשב|חשבת)$/, "accountant"],
  [/^(designer|مصمم|مصممة|מעצב|מעצבת)$/, "designer"],
  [/^(architect)$/, "architect"],
  [/^(scientist|researcher|باحث|باحثة|חוקר|חוקרת)$/, "researcher"],
  [/^(recruiter|sourcer)$/, "recruiter"],
  [/^(consultant|advisor|مستشار|مستشارة|יועץ|יועצת)$/, "consultant"],
  [/^(specialist|coordinator|associate|officer|administrator|representative)$/, "specialist"],
  [/^(teacher|lecturer|instructor|معلم|معلمة|מורה)$/, "teacher"],
  [/^(lawyer|attorney|counsel|محام|محامية|עורך|עורכת)$/, "lawyer"],
  [/^(nurse|pharmacist|physician|doctor|ممرض|ممرضة|صيدلي|صيدلانية|طبيب|طبيبة)$/, "clinician"],
];
const LEADER = /\b(director|vp|vice president|head of|chief|c[eto]o|founder|general manager)\b|مدير عام|مديرة عامة|סמנכ|מנכ/i;
const NEWCOMER = /career change|career-change|junior|student|intern|graduate|تغيير مسار|تغيير المجال|مبتدئ|مبتدئة|متدرب|متدربة|خريج|خريجة|סטודנט|ג'וניור|מתמחה|הסבה/i;
const SENIOR_TITLE = /\b(senior|sr\.?|principal|staff|lead|head|director|manager|vp|chief)\b|בכיר|ראש|مدير|أول/i;
const familyOf = (w: string) => FAMILY.find(([re]) => re.test(w))?.[1] ?? null;
const bare = (t: string | null | undefined) => (t ?? "").replace(/\([^)]*\)/g, " ");
const headOf = (t: string) => bare(t).split(/\s[-\u2013\u2014]\s|[,:|]|\s[-\u2013\u2014]|[-\u2013\u2014]\s/)[0] ?? "";

/** The role a title names: its family ("manager", "engineer", ...), the words of its head that say what the work is
 *  about, and those of the whole title. */
export function roleOf(title: string | null | undefined): { family: string | null; head: string[]; topics: string[] } {
  const head = words(headOf(title ?? ""));
  const all = words(bare(title));
  const family = head.map(familyOf).find(Boolean) ?? all.map(familyOf).find(Boolean) ?? null;
  const topic = (ws: string[]) => [...new Set(ws.filter((w) => !GENERIC.has(w) && !familyOf(w)))];
  return { family, head: topic(head), topics: topic(all) };
}

/** Words to look jobs up by, so a fitting job older than the newest ones is still found: the subject of the
 *  member's role and the first stated interests. */
export function jobSearchTerms(v: Pick<Viewer, "headline" | "interests"> & { sector?: string | null; sector_2?: string | null; sector_3?: string | null; bio?: string | null; cv_text?: string | null; job_fields?: string[] | null; job_roles?: string[] | null }): string[] {
  // What the member is looking for comes first (PLAN D91), and the CV is left out once it is set
  const t = targetsOf(v);
  if (t.fields.length || t.roles.length) {
    const own = [...t.roles.flatMap((r) => [r, ...fieldSearchTerms(r, 1)]), ...t.fields.flatMap((k) => jobFieldTerms(k).slice(0, 2))];
    return [...new Set(own.map((x) => x.toLowerCase()))].slice(0, 8);
  }
  const r = roleOf(v.headline);
  const interests = (v.interests ?? []).map((i) => i.trim()).filter((i) => i.length >= 3).slice(0, 2);
  // The field and the interests as job titles name them (14 Nov 2026): "محاسبة" is looked up as "finance", "accounting";
  // the work the member's own title and bio name, too (15 Nov 2026, D78: "تشبيك وأفكار تسويقية" is looked up as "marketing")
  const fields = [...fieldSearchTerms(v.sector, 3), ...fieldSearchTerms(v.sector_2, 2), ...fieldSearchTerms(v.sector_3, 2), ...fieldSearchTerms(v.headline, 2), ...interests.flatMap((i) => fieldSearchTerms(i, 1)), ...fieldSearchTerms(v.bio, 1),
    ...cvFieldTerms(v.cv_text).filter((t) => /^[a-z&+ -]{4,}$/.test(t)).slice(0, 1)];
  const terms = [...(r.head.length ? r.head : r.topics).slice(0, 2), ...interests, ...fields];
  return [...new Set(terms.map((t) => t.toLowerCase()))].slice(0, 8);
}

/** Reasons that say the job itself fits the member: the role, a stated interest, a followed company, and the member's
 *  field when the job's title names it (key "field", 14 Nov 2026). A management role, the field as a word somewhere in
 *  the description, the city and colleagues inside support a fit and do not make one ("Creative Manager" does not fit
 *  a software engineer who wants to lead; "IC Product Engineering" is not the field of a product manager). */
const STRONG = new Set(["target", "role", "interest", "follow", "field", "cv"]);
// "prefs" (PLAN D95: the job fits the region, work mode or job type the member chose) supports a fit like the city does
export const strongMatch = (why: Why[]) => why.some((w) => STRONG.has(w.key));
/** A job close to the member's work without fitting it: the field as a word in the description, or a management role
 *  for a member who wants one. The city, the region, the partner badge or colleagues inside alone never make a job
 *  "closest to your profile" (D78: a community leader was shown mechanical engineering because the company is a partner). */
const NEAR = new Set(["sector", "mgmt", "industry"]);
export const nearMatch = (why: Why[]) => why.some((w) => NEAR.has(w.key));

export function jobFit(j: RecJob, v: Viewer, followed: string[]): { score: number; why: Why[] } {
  const why: (Why & { w: number })[] = [];
  let score = 0;
  const wantsMgmt = wantsManagement(v);
  if (j.company_id && followed.includes(j.company_id)) { score += 3; why.push({ key: "follow", w: 3 }); }
  // The member's role: the same kind of work (family) about the same thing (topic). A member who chose management
  // also matches a manager of their own subject ("Software Manager" for a software engineer).
  const mine = roleOf(v.headline);
  const job = roleOf(j.title);
  // the subject must be in the job's head when the head names one; then every shared word counts
  const subject = mine.head.length ? mine.head : mine.topics;
  const inHead = (job.head.length ? job.head : job.topics).some((w) => subject.includes(w));
  const shared = inHead ? job.topics.filter((w) => mine.topics.includes(w)).length : 0;
  // A director or a VP is not shown engineer and analyst roles as a fit (item 18): only roles that lead
  const leader = LEADER.test(v.headline ?? "");
  // Someone new to a field is not shown senior roles as "close to your role" (item 18): a career change, a junior
  // title, or "Changing field" as a goal
  const newcomer = NEWCOMER.test(v.headline ?? "") || (v.career_goals ?? []).some((g) => optionIndex("goals", g) === 2);
  const level = (!leader || job.family === "manager") && !(newcomer && SENIOR_TITLE.test(bare(j.title)));
  const sameKind = !mine.family || !job.family || mine.family === job.family || (wantsMgmt && job.family === "manager");
  if (shared && sameKind && level) { score += shared >= 2 ? 4 : 3; why.push({ key: "role", w: 3.5 }); }
  // An interest the member named, in the title or the description
  const text = `${j.title} ${j.description ?? ""}`.toLowerCase();
  const title = bare(j.title).toLowerCase();
  const names = (field: string | null | undefined) => fieldTerms(field).some((t) => has(title, t));
  // ... or an interest from the list ("المالية والاستثمار"), by the words job titles use for it
  const interest = (v.interests ?? []).find((i) => has(text, i)) ?? (v.interests ?? []).find(names);
  if (interest && level) { score += 2.5; why.push({ key: "interest", x: interest, w: 3 }); }
  // The member's field, named in the job's title (a member in accounting and a "Financial Controller")
  // either of the member's two fields (PLAN D107)
  const inField = level && fieldsOf(v).some(names);
  if (inField) { score += 2.5; why.push({ key: "field", w: 2.8 }); }
  // The position itself (Mostafa, 15 Nov 2026, D78: "you are only taking the field, take the position itself"): the
  // work the member's own title names, in any language, against the job's title, for the same kind of role ("قائد
  // مجتمع | أفكار تسويقية" meets "Communications Manager", not "Performance Marketing Analyst"). The bio is a weaker
  // second source. Both say "close to your role", and only when the role words above found nothing.
  if (!why.some((w) => w.key === "role") && sameKind && level) {
    if (names(v.headline)) { score += 3; why.push({ key: "role", w: 3.5 }); }
    else if (names(v.bio)) { score += 2; why.push({ key: "role", w: 3.2 }); }
    // The CV (PLAN D81): a field it keeps coming back to, named in the job's title; weaker than the title and the bio
    else if (cvFieldTerms(v.cv_text).some((t) => has(title, t))) { score += 2; why.push({ key: "cv", w: 3.1 }); }
  }
  // A management role, only for a member who chose management as a goal or named it as the challenge
  if (j.is_managerial && wantsMgmt) { score += 2; why.push({ key: "mgmt", w: 2 }); }
  if (!inField && fieldsOf(v).some((s) => has(text, s))) { score += 1; why.push({ key: "sector", w: 1 }); }
  const where = `${j.location ?? ""} ${j.city ?? ""}`.toLowerCase();
  if (v.city && has(where, v.city)) { score += 1; why.push({ key: "city", w: 0.8 }); }
  // The same part of the country (Mostafa, 15 Nov 2026: a member whose role and field match no open job saw "newest
  // jobs" instead of recommended ones): weaker than the city, and enough to be "closest to your profile"
  else if (regionOf(v.city) && regionOf(v.city) === regionOf(where)) { score += 0.5; why.push({ key: "region", w: 0.6 }); }
  // A company in the same industry as the member's own (D78, Mostafa: "the position, the field, the company and the
  // about me"): supports a fit, and is enough for "close to your work"; another job at the member's own company counts too
  if (v.company_sector && j.company_id && (j.company_id === v.company_id || same(j.company_ref?.sector, v.company_sector))) { score += 1; why.push({ key: "industry", w: 0.9 }); }
  // A Co-Impact partner company (D65): half a point and no sentence, the job row already carries the partner badge
  if (j.company_ref?.is_partner) score += 0.5;
  // Colleagues inside help, and never outweigh what the job is: a quarter point each, up to three
  const n = Math.min(j.insiders_count ?? 0, 3);
  if (n) { score += n * 0.25; why.push({ key: "insiders", w: 0.5 }); }
  // What the member is looking for (PLAN D91, Mostafa: "my CV says one thing, but what I'm looking for is a different
  // thing"): a job in a chosen field or with a chosen role is the best fit; once anything is chosen, a job outside it no
  // longer fits because of the CV, the current role or the field, and keeps a small part of its score for ordering only.
  const tg = targetsOf(v);
  if (tg.fields.length || tg.roles.length) {
    const hit = tg.fields.some((k) => jobFieldTerms(k).some((t) => has(title, t)))
      || tg.roles.some((r) => has(title, r.toLowerCase()) || fieldTerms(r).some((t) => has(title, t)) || (roleOf(r).topics.length > 0 && roleOf(r).topics.every((w) => job.topics.includes(w))));
    if (hit && level) { score += 5; why.unshift({ key: "target", w: 4 }); }
    else {
      score *= 0.3;
      for (let k = why.length - 1; k >= 0; k--) if (["role", "field", "cv", "interest"].includes(why[k].key)) why.splice(k, 1);
    }
  }
  // Work preferences (PLAN D95, Mostafa: "I want something in the north, hybrid, full time"): a job that one of them
  // rules out is not a suggestion for this member, whatever else fits (it keeps a little of its score, for the order
  // of lists that show every job); a job that agrees with them gets a point and can say so.
  const pref = prefFit(j, prefsOf(v));
  if (pref === "miss") return { score: score * 0.1, why: [] };
  if (pref === "fit") { score += 1; why.push({ key: "prefs", w: 1.2 }); }
  return { score, why: why.sort((a, z) => z.w - a.w).slice(0, 2).map(({ key, x }) => (x ? { key, x } : { key })) };
}

/**
 * Jobs by fit, best first; ties keep the input order (newest first from the repo). At most `perCompany` jobs of one
 * company (default 2), so one employer never fills the block; the rest only when nothing else is left.
 * `matchedOnly` keeps the jobs with a reason that says the job itself fits (role, interest, goal, followed company, field).
 * `rotate(job)` (0 to 1, the daily hash) orders jobs that fit about equally (the same whole-number score), so the block
 * does not show the same jobs every day; without it ties keep the input order.
 * `strictCap`: never more than `perCompany` of one company, even when that leaves the block short (14 Nov 2026: a
 * member who follows one large company saw only that company's jobs).
 */
export function recommendJobs<J extends RecJob>(jobs: J[], v: Viewer, followed: string[], o: { limit: number; matchedOnly?: boolean; perCompany?: number; rotate?: (j: J) => number; strictCap?: boolean }) {
  const ranked = jobs.map((j, idx) => ({ j, idx, r: o.rotate ? o.rotate(j) : 0, ...jobFit(j, v, followed) }))
    .sort((a, z) => (o.rotate ? Math.round(z.score) - Math.round(a.score) || a.r - z.r : z.score - a.score) || a.idx - z.idx);
  const pool = o.matchedOnly ? ranked.filter((r) => strongMatch(r.why)) : ranked;
  const cap = o.perCompany ?? 2;
  const seen = new Map<string, number>();
  const picked: typeof pool = [], held: typeof pool = [];
  for (const r of pool) {
    const k = r.j.company_id ?? `t:${r.idx}`;
    if ((seen.get(k) ?? 0) < cap) { picked.push(r); seen.set(k, (seen.get(k) ?? 0) + 1); } else held.push(r);
    if (picked.length >= o.limit) break;
  }
  return [...picked, ...(o.strictCap ? [] : held)].slice(0, o.limit);
}

// ---------- people ----------
type RecMember = {
  id: string; headline?: string | null; sector?: string | null; sector_2?: string | null; sector_3?: string | null; city?: string | null; company?: string | null; company_id?: string | null;
  interests?: string[] | null; help_offers?: string[] | null; open_to_mentoring?: boolean | null; expertise?: string[] | null;
};
const MENTOR = /mentor|إرشاد|مرشد|חניכ|מנטור/i;
const INTERVIEW = /^(مقابلات|مقابلة|interview|interviews|ראיון|ראיונות)$/;
const GENERAL_OFFER = new Set(["تجريبية", "تجريبي", "mock", "practice", "عمل", "job", "jobs", "work", "סימולציה"]);

export function personFit(m: RecMember, v: Viewer, followed: string[]): { score: number; why: Why[] } {
  const why: (Why & { w: number })[] = [];
  let score = 0;
  // What the member is looking for or struggling with, against what this person offers help with
  const need = new Set([...(v.career_goals ?? []), ...(v.current_interests ?? [])].flatMap(needWords));
  // "Interviews" alone is too wide (item 20): "finance interviews" helps a member who needs interviews only when the
  // field is the same; a general offer ("mock interview") helps anyone.
  const needsInterview = [...need].some((w) => INTERVIEW.test(w));
  const offer = (m.help_offers ?? []).find((h) => {
    const ws = needWords(h);
    const hit = ws.filter((w) => need.has(w) || (needsInterview && INTERVIEW.test(w)));
    if (!hit.length) return false;
    if (!hit.every((w) => INTERVIEW.test(w))) return true;
    return ws.every((w) => INTERVIEW.test(w) || GENERAL_OFFER.has(w)) || !!sharedField(v, m);
  });
  if (offer) { score += 3; why.push({ key: "pHelp", x: offer, w: 3 }); }
  if (m.company_id && followed.includes(m.company_id) && m.company) { score += 2.5; why.push({ key: "pFollow", x: m.company, w: 2.5 }); }
  if (wantsManagement(v) && MGMT.test(m.headline ?? "")) { score += 2; why.push({ key: "pLead", w: 2 }); }
  if (m.open_to_mentoring && (!!v.mentee_requested_at || (v.career_goals ?? []).some((g) => MENTOR.test(g)))) { score += 2; why.push({ key: "pMentor", w: 2.2 }); }
  // An area of expertise the person listed (PLAN D93, public) that meets what the member wants or follows
  const wants = new Set([...need, ...(v.interests ?? []).flatMap(needWords)]);
  const expert = (m.expertise ?? []).find((x) => needWords(x).some((w) => wants.has(w)));
  if (expert) { score += 2.5; why.push({ key: "pExpert", x: expert, w: 2.8 }); }
  // Someone who already does the work the member is looking for (PLAN D107 review, 2 Dec 2026): the chosen job fields
  // and role names (D91) against this person's title. The reason is shown to the member only, about their own choice,
  // and never to a member who answered "no" to job offers.
  const tg = targetsOf(v);
  const title = (m.headline ?? "").toLowerCase();
  const inTarget = v.job_search !== "no" && !!title && (tg.fields.some((k) => jobFieldTerms(k).some((t) => has(title, t))) || tg.roles.some((r) => has(title, r.toLowerCase())));
  if (inTarget) { score += 2.5; why.push({ key: "pTarget", w: 2.6 }); }
  if (sharedField(v, m)) { score += 2; why.push({ key: "sector", w: 1.8 }); }
  // Interests are private since D93: shared ones still count, and the reason names none of them
  const mine = new Set((v.interests ?? []).map((s) => s.trim().toLowerCase()));
  const shared = (m.interests ?? []).filter((s) => mine.has(s.trim().toLowerCase()));
  if (shared.length) { score += Math.min(shared.length, 2) * 1.5; why.push({ key: "pInterest", w: 1.6 }); }
  if (same(m.city, v.city)) { score += 0.5; why.push({ key: "city", w: 0.4 }); }
  return { score, why: why.sort((a, z) => z.w - a.w).slice(0, 1).map(({ key, x }) => (x ? { key, x } : { key })) };
}

/** People by fit; `rotate(id)` (0 to 1, the daily hash) breaks ties and rotates members who match equally. One person
 *  per company first (item 20), so the block is not three colleagues of one employer. */
export function recommendPeople<M extends RecMember>(members: M[], v: Viewer, followed: string[], o: { limit: number; rotate: (id: string) => number }) {
  const ranked = members.map((m) => ({ m, ...personFit(m, v, followed), r: o.rotate(m.id) })).sort((a, z) => (z.score + z.r) - (a.score + a.r));
  const seen = new Set<string>();
  const picked: typeof ranked = [], held: typeof ranked = [];
  for (const x of ranked) {
    const k = x.m.company_id ?? (x.m.company ? `n:${x.m.company.toLowerCase()}` : `m:${x.m.id}`);
    if (seen.has(k)) held.push(x); else { picked.push(x); seen.add(k); }
    if (picked.length >= o.limit) break;
  }
  return [...picked, ...held].slice(0, o.limit);
}

// ---------- events ----------
type RecEvent = Pick<EventWithStats, "id" | "title" | "description" | "location" | "is_online" | "starts_at" | "my_registration">;
const l10nText = (x: unknown) => (x && typeof x === "object" ? Object.values(x as Record<string, unknown>).filter((s): s is string => typeof s === "string").join(" ") : "");

export function eventFit(e: RecEvent, v: Viewer): { score: number; why: Why[] } {
  const why: (Why & { w: number })[] = [];
  let score = 0;
  const text = `${l10nText(e.title)} ${l10nText(e.description)}`.toLowerCase();
  const interest = (v.interests ?? []).find((i) => has(text, i));
  if (interest) { score += 2; why.push({ key: "interest", x: interest, w: 2 }); }
  if (wantsManagement(v) && MGMT.test(text)) { score += 2; why.push({ key: "eGoal", w: 2.2 }); }
  // What the member said is hard right now, or is aiming for, named in the event
  const need = new Set([...(v.career_goals ?? []), ...(v.current_interests ?? [])].flatMap(needWords));
  const title = new Set(needWords(l10nText(e.title)));
  if ([...need].some((w) => title.has(w))) { score += 1.5; why.push({ key: "eNeed", w: 1.7 }); }
  if (fieldsOf(v).some((s) => has(text, s))) { score += 1; why.push({ key: "sector", w: 1 }); }
  if (!e.is_online && v.city && has(l10nText(e.location).toLowerCase(), v.city)) { score += 1; why.push({ key: "city", w: 0.8 }); }
  return { score, why: why.sort((a, z) => z.w - a.w).slice(0, 1).map(({ key, x }) => (x ? { key, x } : { key })) };
}

/** Upcoming events for the home page: the ones the member registered for first (soonest first), then by fit, then by date. */
export function recommendEvents<E extends RecEvent>(events: E[], v: Viewer, o: { limit: number }) {
  return events.map((e, idx) => ({ e, idx, mine: !!e.my_registration && e.my_registration.status !== "cancelled", ...eventFit(e, v) }))
    .sort((a, z) => Number(z.mine) - Number(a.mine) || z.score - a.score || a.idx - z.idx).slice(0, o.limit);
}

// ---------- asks and offers ----------
type RecAsk = { id: string; member_id: string | null; kind: "ask" | "offer"; title: string; body?: string | null; tags?: string[] | null; my_reply?: boolean };

/** An ask the member may be able to answer (their help offers, role, field, interests), or an offer close to what the member is looking for. */
export function askFit(a: RecAsk, v: Viewer & { help_offers?: string[] | null }): { score: number; why: Why[] } {
  const text = new Set(needWords(`${a.title} ${a.body ?? ""} ${(a.tags ?? []).join(" ")}`));
  const hit = (xs: (string | null | undefined)[]) => xs.flatMap(needWords).filter((w) => text.has(w)).length;
  if (a.kind === "ask") {
    // the headline counts by the words that name the work, not "senior" or "manager"
    const n = hit([...(v.help_offers ?? []), ...fieldsOf(v), ...(v.interests ?? [])]) + topicWords(v.headline).filter((w) => text.has(w)).length;
    return n ? { score: 2 + Math.min(n, 3), why: [{ key: "aHelp" }] } : { score: 0, why: [] };
  }
  const n = hit([...(v.career_goals ?? []), ...(v.current_interests ?? []), ...(v.interests ?? [])]);
  return n ? { score: 2 + Math.min(n, 3), why: [{ key: "aNeed" }] } : { score: 0, why: [] };
}

/** Open asks and offers from other members: the ones that fit first, then the newest; the member's own and the answered ones are left out. */
export function recommendAsks<A extends RecAsk>(asks: A[], v: Viewer & { help_offers?: string[] | null }, viewerId: string, o: { limit: number }) {
  return asks.filter((a) => a.member_id !== viewerId && !a.my_reply)
    .map((a, idx) => ({ a, idx, ...askFit(a, v) })).sort((x, z) => z.score - x.score || x.idx - z.idx).slice(0, o.limit);
}

// ---------- members who mainly give (UX review 13 Nov 2026, items 8 and 29) ----------
const HELPING_GOAL = 5;

/** A member who joined to help: "Helping other members" is the only goal chosen, or the title is director, VP or above. */
export function givesMostly(v: Pick<Viewer, "career_goals" | "headline">): boolean {
  const idx = (v.career_goals ?? []).map((g) => optionIndex("goals", g));
  const helps = idx.includes(HELPING_GOAL);
  const seeks = idx.some((i) => i >= 0 && i !== HELPING_GOAL) || idx.some((i) => i < 0); // any other goal, the ones added later too (D109)
  return (helps && !seeks) || LEADER.test(v.headline ?? "");
}

// What each kind of help offer is good for, as goals members share on their profile (goal option indexes)
const HELP_SERVES: Record<number, number[]> = { 0: [0], 1: [2, 3, 6], 2: [0, 2], 3: [0, 1], 4: [4, 1, 6] }; // 6: growing in the current role (D109)
/** A goal as an option index; a goal in the member's own words is read by its words (a mentor, management, a job). */
const goalKind = (g: string) => {
  const i = optionIndex("goals", g);
  if (i >= 0) return i;
  return MENTOR.test(g) ? 4 : MGMT.test(g) ? 1 : /\bjob\b|\brole\b|وظيفة|عمل جديد|משרה|עבודה חדשה/i.test(g) ? 0 : -1;
};
type RecHelpee = RecMember & { career_goals?: string[] | null };

/** Members whose goals the giver's offers serve (challenges are not used). Goals are private since PLAN D93: the
 *  reason names none, the goal "a new job" is never used, and a member is never suggested this way to someone at their
 *  own company, so nobody can read "is looking for a new job" from the list. The privacy policy says how goals are used. */
export function recommendHelpees<M extends RecHelpee>(members: M[], v: Viewer & { help_offers?: string[] | null; open_to_mentoring?: boolean | null; company?: string | null }, o: { limit: number; rotate: (id: string) => number }) {
  const offers = (v.help_offers ?? []).map((h) => optionIndex("help", h)).filter((i) => i >= 0);
  const serves = new Set(offers.length ? offers.flatMap((i) => HELP_SERVES[i] ?? []) : [0, 1, 2, 3, 4]);
  // Someone looking for a mentor is shown only to approved mentors (Mostafa, 13 Nov 2026)
  if (v.open_to_mentoring) serves.add(4); else serves.delete(4);
  // Looking for a new job is the one goal a member may not want anyone to work out (Mostafa, 22 Nov, after the review):
  // it never puts a member on this list, whatever the giver offers. Job seekers still find insiders themselves.
  serves.delete(JOB_GOAL);
  const out: { m: M; why: Why[]; score: number }[] = [];
  for (const m of members) {
    if ((m.company_id && m.company_id === v.company_id) || same(m.company, v.company)) continue;
    const goal = (m.career_goals ?? []).find((g) => serves.has(goalKind(g)));
    if (!goal) continue;
    // The goal itself is private since D93: the reason says only that the member's experience can help
    out.push({ m, why: [{ key: "gGoal" }], score: (sharedField(v, m) ? 1 : 0) + o.rotate(m.id) });
  }
  return out.sort((a, z) => z.score - a.score).slice(0, o.limit);
}

/** Ready-made first posts from the member's own onboarding answers (item 14): what is hard becomes an "I need", what
 *  they offer becomes an "I can". Only the member sees them. */
export function askStarters(v: Pick<Viewer, "current_interests"> & { help_offers?: string[] | null }): { kind: "ask" | "offer"; x: string }[] {
  const needs = (v.current_interests ?? []).filter((c) => optionIndex("challenges", c) !== 8).slice(0, 2).map((x) => ({ kind: "ask" as const, x }));
  const offers = (v.help_offers ?? []).slice(0, 3 - needs.length).map((x) => ({ kind: "offer" as const, x }));
  return [...needs, ...offers].slice(0, 3);
}

/** The questions to suggest for Mashbakni (item 9): one from the first goal, one from the first challenge, as option
 *  indexes into the copy's lists; "who should I meet first" fills a gap. */
export function askQuestions(v: Pick<Viewer, "career_goals" | "current_interests">): { from: "goal" | "challenge"; i: number }[] {
  const g = (v.career_goals ?? []).map((x) => optionIndex("goals", x)).find((i) => i >= 0);
  const c = (v.current_interests ?? []).map((x) => optionIndex("challenges", x)).find((i) => i >= 0 && i !== 8);
  const out: { from: "goal" | "challenge"; i: number }[] = [];
  if (g !== undefined) out.push({ from: "goal", i: g });
  if (c !== undefined) out.push({ from: "challenge", i: c });
  // "Moving into management" and "My first management role" ask the same question; so do the three "who should I meet"
  const key = (q: { from: string; i: number }) => (q.from === "challenge" && q.i === 3 ? "goal:1" : q.from === "challenge" && (q.i === 6 || q.i === 8) ? "goal:3" : `${q.from}:${q.i}`);
  for (const f of [{ from: "goal" as const, i: 3 }, { from: "challenge" as const, i: 1 }, { from: "challenge" as const, i: 0 }]) {
    if (new Set(out.map(key)).size >= 2) break;
    out.push(f);
  }
  const seen = new Set<string>();
  return out.filter((q) => !seen.has(key(q)) && seen.add(key(q))).slice(0, 2);
}

/** An event suits the member when it has a reason, is online, or is in the member's city (item 13). */
export function eventSuits(e: RecEvent, v: Viewer): boolean {
  if (e.is_online || eventFit(e, v).why.length) return true;
  return !!v.city && has(l10nText(e.location).toLowerCase(), v.city);
}
