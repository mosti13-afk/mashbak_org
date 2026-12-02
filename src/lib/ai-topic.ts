// What a question to Mashbakni is about (PLAN D113, Mostafa 2 Dec 2026: "D4, do it"). The team wants to know what
// members need help with; the conversations are not stored (Q22 B) and stay that way. So each question is sorted into
// one of nine topics by plain word rules, here, without another AI call, and only the topic is counted
// (ai_topics_weekly: a week, a topic, a number; no text and no member).

export const AI_TOPICS = ["jobs", "cv", "interview", "salary", "career", "people", "events", "platform", "other"] as const;
export type AiTopic = (typeof AI_TOPICS)[number];

// Whole words only (review of D113: «سيرتي» inside «مسيرتي», «כנס» inside «להיכנס» and "about me" inside "about
// members" sorted questions into the wrong topic). A word may carry the short prefixes of Arabic (و، ف، ب، ل، ك، ال)
// or Hebrew (ו, ש, ה, ב, ל, מ, כ) and a pronoun ending; other forms are listed as their own words.
const EDGE_A = "(?<![\\p{L}\\p{N}])";
const EDGE_Z = "(?![\\p{L}\\p{N}])";
const AR = (words: string[]) => `${EDGE_A}(?:[وف]?[بلك]?(?:ال|لل)?)(?:${words.join("|")})(?:ي|ك|ه|ها|نا|كم|هم)?${EDGE_Z}`;
const HE = (words: string[]) => `${EDGE_A}[ושהבלמכ]{0,3}(?:${words.join("|")})(?:ים|ות|י|ך|נו)?${EDGE_Z}`;
const EN = (words: string[]) => `\\b(?:${words.join("|")})\\b`;
const rule = (en: string[], ar: string[], he: string[]) => new RegExp([EN(en), AR(ar), HE(he)].join("|"), "iu");

// The first rule that matches decides, so the narrow topics come before the wide ones: "how do I prepare for a salary
// talk in an interview for a management job" is about salary, not about jobs. Arabic words are written the way
// `plain` leaves them: no vowel marks, and every form of alef as «ا».
const RULES: [AiTopic, RegExp][] = [
  ["salary", rule(
    ["salary", "salaries", "compensation", "pay", "paid", "pay raise", "salary raise", "a raise", "equity", "stock options", "negotiat\\w*"],
    ["راتب", "رواتب", "اجر", "اجور", "تفاوض", "علاوة", "معاش"],
    ["שכר", "משכורת", "העלאה", "אופציות", "משא ומתן"])],
  ["interview", rule(["interviews?", "interviewing"], ["مقابلة", "مقابلات", "مقابله"], ["ראיון", "ראיונות", "ריאיון"])],
  ["cv", rule(
    ["cv", "resume", "résumé", "linkedin", "about me", "bio", "cover letter", "headline", "profile"],
    ["سيرة ذاتية", "سيرة", "سيرتي", "سيرتك", "نبذة", "لينكد ?ان", "رسالة تغطية", "ملف"],
    ["קורות ה?חיים", "לינקדאין", "על עצמי", "פרופיל"])],
  ["events", rule(
    ["events?", "meetups?", "workshops?", "conferences?", "webinars?"],
    ["فعالية", "فعاليات", "ورشة", "ورشات", "مؤتمر", "ندوة", "ندوات"],
    ["אירוע", "אירועים", "מפגש", "מפגשים", "סדנה", "סדנאות", "כנס", "כנסים"])],
  ["jobs", rule(
    ["jobs?", "vacanc(?:y|ies)", "openings?", "hiring", "referrals?", "refer me", "apply", "applying"],
    ["وظيفة", "وظائف", "شاغر", "شواغر", "توصية", "توصيات", "يوصي", "اوصي"],
    ["משרה", "משרות", "המלצה", "המלצות", "להמליץ", "מועמדות"])],
  ["career", rule(
    ["career", "promotion", "promoted", "managers?", "management", "managing", "leadership", "team", "chang(?:e|ing) (?:my )?fields?", "transition", "skills?", "grow", "growing", "growth"],
    ["مسيرة", "مسيرتي", "مسار", "ترقية", "ادارة", "اداري", "ادارية", "قيادة", "قيادي", "قيادية", "مدير", "مديرة", "تغيير (?:ال)?مجال", "اغير مجال", "مجال(?:ا)? جديد(?:ا)?", "مهارة", "مهارات", "تطور", "اتطور", "تطوير", "فريق"],
    ["קריירה", "קידום", "ניהול", "ניהולי", "מנהל", "מנהלת", "מעבר תחום", "שינוי תחום", "מיומנויות", "להתפתח", "התפתחות", "צוות"])],
  ["people", rule(
    ["who", "mentors?", "mentoring", "introduc\\w*", "meet", "connect", "network(?:ing)?", "members?"],
    ["من (?:في|هنا|يعمل|يستطيع|يمكن)", "مرشد", "مرشدة", "ارشاد", "تعرف", "تعارف", "تشبيك", "اعضاء", "عضو", "عضوة"],
    ["מי", "מנטור", "מנטורית", "מנטורינג", "להכיר", "חברים", "חברות", "נטוורקינג"])],
  ["platform", rule(
    ["mashbak", "mashbakni", "notifications?", "settings", "account", "how do i use"],
    ["مشبك", "مشبكني", "اشعار", "اشعارات", "اعدادات", "حساب"],
    ["משבק", "משבקני", "התראות", "הגדרות", "חשבון"])],
];

/** A question that opens with "who" is looking for a person, whatever else it names ("Who here is a product manager?").
 *  Arabic «من» is also "from": «من أين أبدأ؟» and the like are not a "who". */
const WHO_FIRST = /^\s*(?:(?:and\s+)?who\b|و?من\s+(?!اين|فضلك|خلال|المهم|الممكن|اجل|بين)|(?:את\s+|ו|ל)?מי(?![\p{L}\p{N}]))/iu;

/** Arabic as the rules read it: no vowel marks or stretching, one alef, and «ى» as «ي». */
const plain = (s: string) => s.replace(/[ً-ْٰـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي");

/** The topic of one question, by its words. Nothing matches: "other". */
export function topicOf(question: string): AiTopic {
  const q = plain((question ?? "").slice(0, 2000));
  if (WHO_FIRST.test(q)) return "people";
  for (const [topic, re] of RULES) if (re.test(q)) return topic;
  return "other";
}
