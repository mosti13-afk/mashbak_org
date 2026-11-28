import { REGIONS, regionPlaces, regionsOf, type Region } from "./regions";

// Work preferences (PLAN D95, Mostafa 22 Nov 2026: "Mashbakni should learn more about your preferences. Like if you
// tell them, I want something in the north, hybrid, full time"). Four private answers next to the fields and roles of
// D91: regions, work modes, job types, and whether the member wants a role that manages people. A member sets them in
// "What I'm looking for" or says them to Mashbakni, which saves them (he chose "save by itself"). Pure.
//
// prefsFromText reads a member's own chat message. It is plain word matching on purpose: nothing the model writes can
// change a profile, so text from other members, jobs or companies that reaches the model can never save anything.

export const JOB_REGIONS: readonly Region[] = REGIONS;
export const JOB_MODES = ["onsite", "hybrid", "remote"] as const;
export const JOB_TYPES = ["full_time", "part_time", "contract", "freelance"] as const;
export type JobMode = (typeof JOB_MODES)[number];
export type JobType = (typeof JOB_TYPES)[number];
export type JobManage = "yes" | "no";

export interface JobPrefs { job_regions: Region[]; job_modes: JobMode[]; job_types: JobType[]; job_manage: JobManage | null }
export type JobPrefsPatch = Partial<JobPrefs>;

const isIn = <T extends string>(list: readonly T[]) => (v: unknown): v is T => (list as readonly string[]).includes(String(v));
export const isJobRegion = isIn(JOB_REGIONS);
export const isJobMode = isIn(JOB_MODES);
export const isJobType = isIn(JOB_TYPES);

/** The saved preferences of a profile row, with unknown values dropped. */
export function prefsOf(v: { job_regions?: string[] | null; job_modes?: string[] | null; job_types?: string[] | null; job_manage?: string | null }): JobPrefs {
  return {
    job_regions: (v.job_regions ?? []).filter(isJobRegion), job_modes: (v.job_modes ?? []).filter(isJobMode), job_types: (v.job_types ?? []).filter(isJobType),
    job_manage: v.job_manage === "yes" || v.job_manage === "no" ? v.job_manage : null,
  };
}
export const hasPrefs = (p: JobPrefs) => p.job_regions.length > 0 || p.job_modes.length > 0 || p.job_types.length > 0 || p.job_manage !== null;

// ---- A job against the preferences

type PrefJob = { location?: string | null; city?: string | null; work_mode?: string | null; job_type?: string | null; is_managerial?: boolean | null; source?: string | null };

/**
 * Whether a job fits the member's preferences: "miss" when one of them rules it out, "fit" when at least one preference
 * is set and every one that can be judged agrees, "open" when none is set or nothing can be judged. A remote job fits
 * any region; a place that names several regions ("Tel Aviv / Haifa") fits when one of them is wanted; a place that
 * names no known locality is not ruled out by region (the place is simply not known).
 * A job read from a company's careers site is stored as "onsite" and "full_time" also when the site says neither (the
 * import's defaults), so those two values from that source are not known: they neither fit nor rule the job out.
 * "Managing people: no" rules managerial jobs out; "yes" rules nothing out (it is a wish) and counts a managerial job
 * as a fit.
 */
export function prefFit(j: PrefJob, p: JobPrefs): "fit" | "miss" | "open" {
  let judged = 0;
  const careers = j.source === "careers";
  const mode = j.work_mode && !(careers && j.work_mode === "onsite") ? j.work_mode : null;
  const type = j.job_type && !(careers && j.job_type === "full_time") ? j.job_type : null;
  if (p.job_modes.length && mode) {
    if (!p.job_modes.includes(mode as JobMode)) return "miss";
    judged++;
  }
  if (p.job_types.length && type) {
    if (!p.job_types.includes(type as JobType)) return "miss";
    judged++;
  }
  if (p.job_regions.length && j.work_mode !== "remote") {
    const named = regionsOf(`${j.location ?? ""} | ${j.city ?? ""}`);
    if (named.length) {
      if (!named.some((r) => p.job_regions.includes(r))) return "miss";
      judged++;
    }
  }
  if (p.job_manage === "no" && j.is_managerial) return "miss";
  if (p.job_manage === "yes" && j.is_managerial) judged++;
  return judged ? "fit" : "open";
}

// ---- Reading a member's own message
//
// The rule of this part (code review, 22 Nov 2026): saving nothing is always better than saving a guess. A wrong save
// hides jobs from the member on Home, on Jobs, in the summary email and in Mashbakni's answers. So a value is saved
// only when the member says they want it, in the same breath, with nothing in that breath that could turn it around.

/** Lower case, no Arabic marks, one form of alef and of the final ya, hyphens and apostrophes made plain. */
const norm = (s: string) => s.normalize("NFKC").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[\u0623\u0625\u0622]/g, "\u0627").replace(/\u0649/g, "\u064A")
  .replace(/[\u2019\u2018`]/g, "'").replace(/[-\u2010\u2011\u2013\u2014_/]+/g, " ").toLowerCase();

const REGION_WORDS: Record<Region, string[]> = {
  north: ["north", "northern", "galilee", "الشمال", "شمال", "الجليل", "צפון", "גליל"],
  // "center" alone is also a call center and a data center: only with "the", or as a short answer (BARE)
  centre: ["the center", "the centre", "central region", "central israel", "center of the country", "centre of the country", "المركز", "الوسط", "وسط البلاد", "מרכז"],
  south: ["south", "southern", "الجنوب", "جنوب", "דרום"],
  jerusalem: ["jerusalem", "القدس", "ירושלים"],
};
/** Words that name a region only in a short answer ("center, hybrid"). */
const BARE: Record<Region, string[]> = { north: [], centre: ["center", "centre", "central"], south: [], jerusalem: [] };
const MODE_WORDS: Record<JobMode, string[]> = {
  hybrid: ["hybrid", "هجين", "هجينة", "هايبرد", "هايبريد", "مدمج", "היברידי", "היברידית", "היבריד"],
  remote: ["remote", "remotely", "from home", "wfh", "عن بعد", "من البيت", "من المنزل", "ريموت", "מרחוק", "מהבית", "רימוט"],
  // «حضوري» alone is also "my attendance" (at an event), so only as a kind of work
  onsite: ["on site", "onsite", "in the office", "in office", "from the office", "من المكتب", "في المكتب", "بالمكتب", "عمل حضوري", "دوام حضوري", "شغل حضوري", "وجاهي", "وجاهية",
    "מהמשרד", "במשרד"],
};
const TYPE_WORDS: Record<JobType, string[]> = {
  full_time: ["full time", "fulltime", "دوام كامل", "وظيفة كاملة", "משרה מלאה"],
  part_time: ["part time", "parttime", "دوام جزئي", "وظيفة جزئية", "نصف دوام", "משרה חלקית", "חצי משרה"],
  // "contract" alone is also the paper a member signs, and a contractor fixes a home: only the phrases that name a kind of work
  contract: ["contract work", "contract role", "contract job", "on contract", "temporary job", "temporary work", "temporary role", "عقد مؤقت", "عمل مؤقت", "משרה זמנית", "עבודה זמנית"],
  // "freelancer" and «פרילנסר» name a person: a member who is hiring one is not looking for freelance work
  freelance: ["freelance", "freelancing", "فريلانس", "عمل حر", "פרילנס"],
};
// Managing people, not "product management" or "project management". «إداري» alone and «وظيفة إدارية» are usually an
// administrative job, so they are not read at all.
const MANAGE_WORDS = ["managerial", "manage a team", "managing a team", "manage people", "managing people", "lead a team", "leading a team", "people manager", "people management",
  "منصب اداري", "دور قيادي", "ادارة فريق", "قيادة فريق", "ادير فريق", "תפקיד ניהולי", "ניהולי", "ניהולית", "ניהול צוות", "לנהל צוות", "ניהול אנשים"];
const NO_MANAGE_WORDS = ["individual contributor"];

/** The member says what they want: "I want", "I prefer", "looking for", "أريد", "بدي", "أفضّل العمل", "מחפשת". */
const CUES = ["i want", "i'd like", "i would like", "i prefer", "i'm looking for", "i am looking for", "im looking for", "looking for", "i need", "interested in",
  // "أفضل" is also "the best", so "I prefer" counts only in the forms that cannot be read that way
  "اريد", "بدي", "بدنا", "حابب", "حابة", "حاب", "انا افضل", "افضل العمل", "افضل ان", "بفضل", "ابحث عن", "بدور على", "ارغب", "يهمني", "مهتم", "مهتمة",
  "רוצה", "מחפש", "מחפשת", "מעדיף", "מעדיפה", "חשוב לי", "מעוניין", "מעוניינת"];
/** The member says what they do not want. Nothing after it is saved, except "managing people: no". */
const NO_CUES = ["i don't want", "i dont want", "i do not want", "don't want", "dont want", "do not want", "i'd rather not", "not looking for", "i'm not looking for", "not interested in",
  "لا اريد", "ما بدي", "مش بدي", "بديش", "ما بدنا", "مش حابب", "مش حابة", "مش حاب", "لا ارغب", "لا ابحث عن", "מש מעוניין", "לא רוצה", "לא מחפש", "לא מחפשת", "לא מעוניין", "לא מעוניינת"];
const PREFER = ["i prefer", "انا افضل", "افضل العمل", "افضل ان", "بفضل", "מעדיף", "מעדיפה"];
/** Wishes that take a noun: a short job title may stand right after them ("looking for marketing jobs"). */
const NOUN_CUES = ["i'm looking for", "i am looking for", "im looking for", "looking for"];
/** Words that say the wish is about work. */
const WORK = ["job", "jobs", "role", "roles", "work", "working", "position", "positions", "something", "anything", "opportunity", "opportunities",
  "وظيفة", "وظائف", "شغل", "شغلة", "عمل", "دور", "اشي", "شي", "شيء", "فرصة", "فرص", "משרה", "משרות", "עבודה", "תפקיד", "משהו", "הזדמנות"];
/** A sentence about people, events, learning or where the member lives is not a wish about work: it saves nothing. */
const GUARD = ["who", "whom", "member", "members", "people", "person", "someone", "anyone", "somebody", "colleague", "colleagues", "mentor", "event", "events", "meet", "meeting",
  "meetup", "connect", "introduce", "workshop", "course", "program", "programme", "conference", "lecture", "webinar", "join", "attend", "learn", "hear", "know", "read", "about",
  "live", "lives", "living", "lived", "worked", "market", "article", "recommendation", "cv", "resume", "write", "message", "draft", "advice", "tips", "interview", "hire", "hiring",
  "مين", "من يعمل", "عضو", "عضوة", "اعضاء", "شخص", "اشخاص", "ناس", "زملاء", "زميل", "زميلة", "حدا", "احد", "مرشد", "مرشدة", "فعالية", "فعاليات", "لقاء", "لقاءات", "اتعرف", "تعرف",
  "تعرفني", "تواصل", "ورشة", "دورة", "برنامج", "مؤتمر", "محاضرة", "اسكن", "ساكن", "ساكنة", "اعيش", "عايش", "عايشة", "اتعلم", "تعلم", "اسمع", "اعرف", "حضور", "السيرة الذاتية",
  "حدثني", "اكتب لي", "رسالة", "نصيحة", "مقابلة", "موظف", "موظفة", "توظيف",
  "מי", "חברים", "מישהו", "מישהי", "אנשים", "קולגות", "אירוע", "אירועים", "מפגש", "מפגשים", "מנטור", "להכיר", "סדנה", "קורס", "תוכנית", "כנס", "הרצאה", "גר", "גרה", "לגור",
  "ללמוד", "לשמוע", "לדעת", "קורות חיים", "ספר לי", "כתוב לי", "הודעה", "טיפים", "עצה", "ראיון", "לגייס", "עובד", "עובדת"];
/** Plain "not": the only words that can turn "a role that manages people" into "no", and only after a wish. */
const NOT = ["not", "no", "non", "never", "without", "لا", "مش", "مو", "ليس", "ليست", "غير", "بدون", "بلا", "לא", "בלי", "ללא"];
/** Any word that can turn a wish around: a value in a clause that holds one is taken back wherever else it was said.
 *  (What may be SAVED is decided the other way round, by the short list of words a wish may hold: see `reads`.) */
const TURNS = [...NOT, "don't", "dont", "do not", "can't", "cant", "cannot", "won't", "wont", "isn't", "isnt", "except", "avoid", "avoiding", "leave", "leaving", "left", "quit",
  "quitting", "stop", "stopping", "outside", "away", "far", "out of", "tired", "sick of", "hate", "dislike", "no longer", "anymore", "any more", "nor", "neither", "rather", "instead",
  "than", "over", "versus", "vs", "less", "fewer", "give up", "drop", "end", "break",
  "ما", "لم", "لن", "لست", "ما عاد", "ماعاد", "بطلت", "بطل", "ابطل", "الا", "ما عدا", "عدا", "سوى", "خارج", "بعيد", "بعيدا", "اترك", "ترك", "اغادر", "مغادرة", "اتجنب", "تجنب", "تعبت",
  "زهقت", "مليت", "اكره", "بكره", "بدل", "بدلا", "عوضا", "اكثر من", "اقل", "اوقف", "اتوقف", "التوقف", "تقليل", "منيش", "ماني", "بديش",
  "אין", "חוץ", "נמאס", "לעזוב", "עוזב", "עוזבת", "להפסיק", "מחוץ", "רחוק", "נגד", "שונא", "שונאת", "עייף", "עייפה", "כבר לא", "במקום", "על פני", "מאשר", "יותר מ", "פחות",
  "לצאת", "לוותר", "להימנע"];
/** "I prefer X to Y", "أفضّل X على Y": with two values of one kind in the clause, that kind is not saved. */
const RANKS = ["to", "على"];
/** Words that may stand around the values in a short answer ("the north, hybrid and full time"). */
const FILL_WORDS = ["and", "or", "in", "the", "a", "an", "is", "fine", "ok", "okay", "yes", "please", "only", "just", "preferably", "mostly", "mainly", "also", "region", "area",
  "و", "او", "في", "فقط", "نعم", "منطقة", "ايضا", "كمان", "بس", "כן", "או", "רק", "אזור", "גם", "וגם", "ב", "ה"];
const FILL = new Set(FILL_WORDS.map(norm));
const ARTICLES = ["a", "an", "the"];
/** The only other words a wish may hold between "I want" and the value ("to work", "that is", "with a ... setup"). */
const LINKS = ["to", "find", "get", "have", "be", "is", "it", "one", "that", "which", "with", "based", "located", "setup", "arrangement", "mode", "basis", "fully", "ideally", "possible",
  "if", "now", "at", "as", "اشتغل", "اعمل", "الاقي", "اجد", "احصل", "على", "يكون", "تكون", "مع", "يعني", "اللي", "يلي", "نظام", "بشكل", "حاليا", "هلا",
  "לעבוד", "למצוא", "לקבל", "להיות", "עם", "שיהיה", "שתהיה", "שהיא", "שהוא", "במודל", "באופן", "עכשיו"];
/** Words that may stand before the wish ("ok so I want ..."). Anything else before it ("do you think I should be
 *  looking for ...", "my manager says I need ...") and the clause saves nothing. */
const LEADS = ["oh", "ok", "okay", "well", "so", "yes", "yeah", "actually", "now", "currently", "and", "but", "also", "then", "hi", "hello", "hey", "thanks", "please", "i", "we",
  "i'm", "im", "i am",
  "طيب", "اوكي", "نعم", "اه", "ايوه", "يعني", "بس", "هلا", "هلق", "حاليا", "انا", "مرحبا", "شكرا", "لكن",
  "אז", "אוקיי", "כן", "בעצם", "עכשיו", "כרגע", "אני", "היי", "שלום", "תודה", "אבל"];
/** A job title before "job" never holds one of these ("the entire picture of remote work" is not a wish for it). */
const NOT_IN_A_TITLE = new Set(["of", "about", "on", "for", "from", "than", "like", "per", "my", "your", "our", "their", "his", "her", "less", "more", "up", "zero", "minimal",
  "limited", "reduced", "fewer", "little", "least", "occasional", "anti", "partly", "some", "any", "enough", "way", "out", "alternatives", "alternative"]);
// Place names that are also everyday words or first names: never read as a region
const NOT_A_PLACE = new Set(["الجديدة", "معاوية", "كابول", "acre", "tira", "baqa", "matam"].map(norm));
/** A stated preference is short; a long message is usually pasted text (a job post, a CV). */
export const PREFS_MAX_CHARS = 300;

const RE = new Map<string, RegExp>();
/** `phrase` as whole words, with the short prefixes Arabic and Hebrew attach ("بالشمال", "والهجين", "מהצפון"). Global. */
function finder(phrase: string): RegExp {
  let re = RE.get(phrase);
  if (!re) {
    // a one-letter word takes no prefix: «و» must not match «لو» (if), nor «ה» match «מה» (what)
    const pre = [...phrase].length < 2 ? "" : /^[\u0600-\u06FF]/.test(phrase) ? "[\u0648\u0641]?(?:\u0644\u0644|[\u0628\u0644\u0643])?(?:\u0627\u0644)?" : /^[\u0590-\u05FF]/.test(phrase) ? "[\u05D5\u05D1\u05DC\u05DE\u05D4\u05E9]{0,2}" : "";
    re = new RegExp(`(?<![\\p{L}\\p{N}])${pre}${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+")}(?![\\p{L}\\p{N}])`, "gu");
    RE.set(phrase, re);
  }
  re.lastIndex = 0;
  return re;
}
const NORMED = new Map<string[], string[]>();
/** A word list in the form the text is compared in (once per list), longest first. */
function normed(words: string[]): string[] {
  let n = NORMED.get(words);
  if (!n) { n = words.map(norm).sort((a, z) => z.length - a.length); NORMED.set(words, n); }
  return n;
}
const has = (text: string, words: string[]) => normed(words).some((w) => finder(w).test(text));
type Span = { start: number; end: number };
/** Where each of `words` stands in `text`. */
function spans(text: string, words: string[]): Span[] {
  const out: Span[] = [];
  for (const w of normed(words)) for (const m of text.matchAll(finder(w))) out.push({ start: m.index, end: m.index + m[0].length });
  return out;
}
const PLACES_OF = new Map<Region, string[]>();
function placesOf(r: Region): string[] {
  let p = PLACES_OF.get(r);
  if (!p) { p = regionPlaces(r).map(norm).filter((n) => [...n].length >= 4 && !NOT_A_PLACE.has(n)); PLACES_OF.set(r, p); }
  return p;
}

type Kind = "region" | "mode" | "type" | "manage" | "nomanage";
interface Hit extends Span { kind: Kind; key: string; city?: boolean; from?: boolean }

/** Every value named in a clause. `short`: the bare region words count too. */
function hitsIn(c: string, short: boolean): Hit[] {
  const out: Hit[] = [];
  const add = (kind: Kind, key: string, words: string[], city = false) => {
    for (const w of normed(words)) {
      for (const m of c.matchAll(finder(w))) {
        // a Hebrew "from" in front of the value ("מהמרכז", "ממשרה מלאה") turns it around, unless it is part of the value's own word ("מהבית")
        const from = /^[\u0590-\u05FF]/.test(w) && m[0].slice(0, m[0].length - w.length).includes("\u05DE");
        out.push({ kind, key, start: m.index, end: m.index + m[0].length, ...(city ? { city } : {}), ...(from ? { from } : {}) });
      }
    }
  };
  for (const r of JOB_REGIONS) {
    add("region", r, short ? [...REGION_WORDS[r], ...BARE[r]] : REGION_WORDS[r]);
    add("region", r, placesOf(r), true);
  }
  for (const m of JOB_MODES) add("mode", m, MODE_WORDS[m]);
  for (const t of JOB_TYPES) add("type", t, TYPE_WORDS[t]);
  add("manage", "yes", MANAGE_WORDS);
  add("nomanage", "no", NO_MANAGE_WORDS);
  // the longest reading of a stretch of text wins ("contract work" is a job type, not "work")
  const kept = out.filter((h) => !out.some((g) => g !== h && g.start <= h.start && h.end <= g.end && g.end - g.start > h.end - h.start));
  return kept.sort((a, z) => a.start - z.start);
}
const wordsIn = (s: string) => s.split(/[^\p{L}\p{N}']+/u).filter(Boolean);
/** The text with the given spans blanked. */
function without(c: string, cut: Span[]): string {
  let rest = c;
  for (const h of [...cut].sort((a, z) => z.start - a.start)) rest = `${rest.slice(0, h.start)} ${" ".repeat(Math.max(0, h.end - h.start - 1))}${rest.slice(h.end)}`;
  return rest;
}

/** A clause that is nothing but values and the small words around them. `work`: words like "job" may stand too. */
function onlyValues(c: string, hits: Hit[], work: boolean): boolean {
  if (!hits.length || hits.some((h) => h.from)) return false;
  const rest = without(c, [...hits, ...(work ? spans(c, WORK) : [])]);
  const left = wordsIn(rest);
  return left.length <= 6 && left.every((w) => FILL.has(w));
}

type Item = { c: "wish" | "nowish" | "value" | "work" | "not" | "small" | "article" | "other"; hit?: Hit; noun?: boolean; lead?: boolean; text: string };
/** A clause as a row of items: the wish, the values, work words, "not", small words, and every other word. */
function itemsOf(c: string, hits: Hit[]): Item[] {
  const marks: (Span & Omit<Item, "text">)[] = [];
  const free = (s: Span) => !marks.some((m) => s.start < m.end && m.start < s.end);
  const put = (list: Span[], item: (s: Span) => Omit<Item, "text">) => { for (const s of [...list].sort((a, z) => (z.end - z.start) - (a.end - a.start))) if (free(s)) marks.push({ ...s, ...item(s) }); };
  put(hits, (s) => ({ c: "value", hit: s as Hit }));
  put(spans(c, NO_CUES), () => ({ c: "nowish" }));
  const nouns = spans(c, NOUN_CUES);
  put(spans(c, CUES), (s) => ({ c: "wish", noun: nouns.some((n) => n.start <= s.start && s.end <= n.end) }));
  put(spans(c, WORK), () => ({ c: "work" }));
  put(spans(c, NOT), () => ({ c: "not" }));
  put(spans(c, ARTICLES), () => ({ c: "article" }));
  // `lead`: a word that may stand before the wish ("ok so I want"); the link words may not ("if I want", "is it fine if I want")
  put(spans(c, LEADS), () => ({ c: "small", lead: true }));
  put(spans(c, [...FILL_WORDS, ...LINKS]), () => ({ c: "small" }));
  const out: (Span & Item)[] = marks.map((m) => ({ ...m, text: c.slice(m.start, m.end) }));
  for (const m of without(c, marks).matchAll(/[\p{L}\p{N}']+/gu)) out.push({ start: m.index, end: m.index + m[0].length, c: "other", text: m[0] });
  return out.sort((a, z) => a.start - z.start);
}

/**
 * What one clause states. A clause is read only when it is a wish and nothing else: small words, then "I want" (or "I
 * don't want"), then only values, work words, a few link words ("to work", "that is", "with"), and in English a short
 * job title in front of "job" ("a product manager job"). Arabic and Hebrew put the describing words after the work noun
 * («شغل جديد», «עבודה חדשה»); letting any two words stand there reopened the leak («شغل برا الشمال», «עבודה שאינה מרחוק»:
 * review 22 Nov), so such a clause states nothing until those words are an allow-list too. Any other word and the clause states nothing: this is what
 * keeps "I want to give up remote work", "I'm looking for a part time bookkeeper" and "I need tips for working from
 * home" from saving anything. `cont`: the clause before was a wish, so a clause of only values goes on with it.
 */
function reads(c: string, hits: Hit[], cont: boolean): { wanted: Hit[]; manageNo: boolean; wish: boolean } {
  const none = { wanted: [] as Hit[], manageNo: false, wish: false };
  const items = itemsOf(c, hits);
  const at = items.findIndex((i) => i.c === "wish" || i.c === "nowish");
  if (at < 0) return cont && onlyValues(c, hits, true) ? { wanted: hits, manageNo: false, wish: true } : none;
  if (hits.some((h) => h.from) || items.slice(0, at).some((i) => !i.lead)) return none;
  const no = items[at].c === "nowish";
  const wanted: Hit[] = [];
  let manageNo = false;
  let not = -1; // how many items ago a plain "not" stood
  for (let k = at + 1; k < items.length; k++) {
    const i = items[k];
    if (not >= 0) not++;
    if (i.c === "value") {
      const h = i.hit!;
      if (no || (not >= 0 && not <= 3)) {
        // "I don't want to manage a team", "a role that is not managerial": the one "no" that can be saved
        if (h.kind === "manage") manageNo = true; else return none;
      } else wanted.push(h);
      not = -1;
    } else if (i.c === "not") {
      // one plain "not" after a wish; a second one, or one after "I don't want" ("I don't want a non managerial role"), is not read
      if (not >= 0 || no) return none;
      not = 0;
    } else if (i.c === "nowish") {
      return none;
    } else if (i.c === "other") {
      // English: a job title of up to three words right after an article (or after "looking for"), then values, then "job"
      const before = items[k - 1];
      if (!/^[a-z']+$/.test(i.text) || !(before.c === "article" || (before.c === "wish" && before.noun) || (before.c === "value" && items[k - 2]?.c === "article"))) return none;
      let end = k;
      while (end < items.length && items[end].c === "other" && end - k < 3 && /^[a-z']+$/.test(items[end].text) && !NOT_IN_A_TITLE.has(items[end].text)) end++;
      let work = end;
      while (work < items.length && items[work].c === "value") work++;
      if (end === k || items[end]?.c === "other" || items[work]?.c !== "work") return none;
      k = end - 1;
    }
  }
  if (not >= 0) return none; // a "not" with nothing after it
  return { wanted: no ? [] : wanted, manageNo, wish: !no && (wanted.length > 0 || items.some((i) => i.c === "work")) };
}

/**
 * The work preferences a member states in one chat message, or null when the message states none.
 *
 * What may be saved is decided by what a wish is allowed to hold, not by a list of words that spoil it (two review
 * rounds, 22 Nov 2026: every such list leaked). A value is saved only when all of this holds:
 * - the message is short (a long one is usually pasted text) and the value is not inside quotation marks;
 * - its sentence is not a question and is not about people, events, learning, hiring or where the member lives;
 * - its clause is a wish and nothing else (`reads`), or holds only values and follows such a clause ("I want something
 *   in the north, hybrid, full time");
 * - no clause of the message that holds a "not", a leaving or a stopping names the same value.
 * A short answer made only of values counts when it names a work mode or a job type ("north, hybrid, full time");
 * a place alone does not (it may answer a question about an event). A city counts as its region ("a job in Haifa" is
 * the north). "Managing people: no" is saved only from a wish ("I don't want to manage a team"), never from a
 * statement about the member's role today. Each kind found replaces that kind on the profile; the others stay.
 */
export function prefsFromText(message: string): JobPrefsPatch | null {
  if (message.trim().length > PREFS_MAX_CHARS) return null;
  let text = norm(message.replace(/\u00AB[^\u00BB]*\u00BB|"[^"]*"|\u201C[^\u201D]*\u201D/g, " "));
  // "no I want hybrid", «לא אני רוצה», «لا أنا بدي» (dictated, no comma): the "no" answers Mashbakni, it does not negate
  // the wish. «لا بدي» without a comma is left as a negation: some write it for "I don't want".
  text = text.replace(/^\s*(?:oh\s+)?(?:no|nope)[\s,!.]+(?=i\b)/, "").replace(/^\s*\u0644\u0627[\s,\u060C!.]+(?=\u0627\u0646\u0627(?![\p{L}\p{N}]))/u, "").replace(/^\s*\u05DC\u05D0[\s,!.]+(?=\u05D0\u05E0\u05D9(?![\p{L}\p{N}]))/u, "");
  // "anything but onsite" is "except onsite"
  text = text.replace(/(?<![\p{L}\p{N}])(?:anything|everything|all|any)\s+but(?![\p{L}\p{N}])/gu, "except");

  const said = { region: new Set<string>(), mode: new Set<string>(), type: new Set<string>() };
  const denied = { region: new Set<string>(), mode: new Set<string>(), type: new Set<string>() };
  let manageYes = false, manageNo = false;
  const take = (hits: Hit[]) => {
    for (const h of hits) {
      if (h.kind === "manage") manageYes = true;
      else if (h.kind === "nomanage") manageNo = true;
      else said[h.kind].add(h.key);
    }
  };

  // The whole message as a short answer: only values, and at least one that can only be about work
  const whole = hitsIn(text, true).filter((h) => !h.city);
  if (!/[?\u061F]/.test(text) && whole.some((h) => h.kind === "mode" || h.kind === "type") && onlyValues(text, whole, false)) {
    take(whole);
  } else {
    for (const m of text.matchAll(/[^.!?\u061F;\u061B\n]+[.!?\u061F;\u061B\n]*/g)) {
      const sentence = m[0];
      const asks = /[?\u061F]/.test(sentence) || has(sentence, GUARD);
      let cont = false; // the clause before was a wish
      for (const c of sentence.replace(/[.!?\u061F;\u061B\n]+$/, "").split(/[,\u060C:]+|\s(?:but|\u0644\u0643\u0646|\u05D0\u05D1\u05DC)\s/u)) {
        const hits = hitsIn(c, false);
        // a value in a clause with a "not", a leaving or a stopping is taken back wherever else it was said
        if (has(without(c, hits), TURNS) || hits.some((h) => h.from)) {
          for (const h of hits) if (h.kind !== "manage" && h.kind !== "nomanage") denied[h.kind].add(h.key);
        }
        if (asks) continue;
        const r = reads(c, hits, cont);
        let wanted = r.wanted;
        // "I prefer hybrid to remote": the kind that is ranked is not saved
        if (has(c, PREFER) && has(c, RANKS)) {
          for (const k of ["region", "mode", "type"] as const) if (new Set(wanted.filter((h) => h.kind === k).map((h) => h.key)).size > 1) wanted = wanted.filter((h) => h.kind !== k);
        }
        take(wanted);
        if (r.manageNo) manageNo = true;
        cont = r.wish;
      }
    }
  }

  const out: JobPrefsPatch = {};
  const keep = (k: "region" | "mode" | "type") => [...said[k]].filter((v) => !denied[k].has(v));
  const regions = keep("region"), modes = keep("mode"), types = keep("type");
  if (regions.length) out.job_regions = JOB_REGIONS.filter((r) => regions.includes(r));
  if (modes.length) out.job_modes = JOB_MODES.filter((m) => modes.includes(m));
  if (types.length) out.job_types = JOB_TYPES.filter((t) => types.includes(t));
  // managing people is saved only when the message says one thing about it
  if (manageYes !== manageNo) out.job_manage = manageYes ? "yes" : "no";
  return Object.keys(out).length ? out : null;
}

/**
 * Whether a message is one of the app's own prefilled questions, which carry text other people wrote (a job's title, a
 * member's name): such a message never saves anything. `templates`: the questions with their {placeholders}; a message
 * that starts with a template's fixed opening counts, also when the member edited the rest.
 */
export function fromTemplate(message: string, templates: string[]): boolean {
  const m = norm(message).trimStart();
  return templates.some((t) => {
    const opening = norm(t.split("{")[0] ?? "").trimStart();
    return [...opening].length >= 6 && m.startsWith(opening);
  });
}

/** What of `patch` differs from what the profile holds now, or null when nothing would change. */
export function prefsChange(now: JobPrefs, patch: JobPrefsPatch): JobPrefsPatch | null {
  const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
  const out: JobPrefsPatch = {};
  if (patch.job_regions && !same(patch.job_regions, now.job_regions)) out.job_regions = patch.job_regions;
  if (patch.job_modes && !same(patch.job_modes, now.job_modes)) out.job_modes = patch.job_modes;
  if (patch.job_types && !same(patch.job_types, now.job_types)) out.job_types = patch.job_types;
  if (patch.job_manage !== undefined && patch.job_manage !== now.job_manage) out.job_manage = patch.job_manage;
  return Object.keys(out).length ? out : null;
}

/**
 * The kinds just saved (and, after "|", what they held before), for the chat page's note and its "Undo": a response
 * header, "region=north;mode=hybrid|region=north,centre;mode=". An empty list is written, "manage=any" is no answer.
 */
export function encodePrefs(p: JobPrefsPatch): string {
  return [
    p.job_regions ? `region=${p.job_regions.join(",")}` : "", p.job_modes ? `mode=${p.job_modes.join(",")}` : "",
    p.job_types ? `type=${p.job_types.join(",")}` : "", p.job_manage !== undefined ? `manage=${p.job_manage ?? "any"}` : "",
  ].filter(Boolean).join(";");
}
/** Only known kinds and values are read; anything else in the text is dropped. */
export function decodePrefs(s: string | null | undefined): JobPrefsPatch | null {
  const out: JobPrefsPatch = {};
  for (const part of (s ?? "").slice(0, 300).split(";")) {
    const [k, v = ""] = part.split("=");
    const list = v.split(",").filter(Boolean);
    if (k === "region") out.job_regions = list.filter(isJobRegion);
    else if (k === "mode") out.job_modes = list.filter(isJobMode);
    else if (k === "type") out.job_types = list.filter(isJobType);
    else if (k === "manage" && (v === "yes" || v === "no" || v === "any")) out.job_manage = v === "any" ? null : v;
  }
  return Object.keys(out).length ? out : null;
}
/** What the profile held, for the kinds a patch changes. */
export function prefsBefore(now: JobPrefs, patch: JobPrefsPatch): JobPrefsPatch {
  const out: JobPrefsPatch = {};
  if (patch.job_regions) out.job_regions = now.job_regions;
  if (patch.job_modes) out.job_modes = now.job_modes;
  if (patch.job_types) out.job_types = now.job_types;
  if (patch.job_manage !== undefined) out.job_manage = now.job_manage;
  return out;
}
