// What a question to Mashbakni is about (PLAN D113, Mostafa 2 Dec 2026: "D4, do it"). The team wants to know what
// members need help with; the conversations are not stored (Q22 B) and stay that way. So each question is sorted into
// one of nine topics by plain word rules, here, without another AI call, and only the topic is counted
// (ai_topics_daily: a day, a topic, a number; no text and no member).

export const AI_TOPICS = ["jobs", "cv", "interview", "salary", "career", "people", "events", "platform", "other"] as const;
export type AiTopic = (typeof AI_TOPICS)[number];

// The first rule that matches decides, so the narrow topics come before the wide ones: "how do I prepare for a salary
// talk in an interview for a management job" is about salary, not about jobs.
const RULES: [AiTopic, RegExp][] = [
  ["salary", /salary|compensation|\bpay\b|\braise\b|equity|stock options|راتب|رواتب|أجر|تفاوض|علاوة|שכר|משכורת|העלאה|אופציות/i],
  ["interview", /interview|مقابل[ةه]|مقابلات|ראיון|ראיונות/i],
  ["cv", /\bcv\b|resume|résumé|linkedin|about me|\bbio\b|cover letter|سيرة ذاتية|سيرتي|السيرة|نبذة|لينكد ?إن|رسالة تغطية|קורות חיים|לינקדאין|תיאור לפרופיל|על עצמי/i],
  ["events", /\bevents?\b|meetup|workshop|conference|webinar|فعالي[ةه]|فعاليات|لقاء|ورشة|مؤتمر|ندوة|אירוע|אירועים|מפגש|סדנה|כנס/i],
  ["jobs", /\bjobs?\b|vacanc|opening|hiring|referral|refer me|\bapply\b|وظيف[ةه]|وظائف|شاغر|توصية|يوصي|تقديم على|משרה|משרות|המלצה|להמליץ|להגיש מועמדות/i],
  ["career", /career|promotion|promoted|manager|management|leadership|team lead|change (my )?field|switch|transition|skills?|مسيرة|مسار|ترقية|إدار[ةي]|قياد[ةي]|مدير|تغيير (ال)?مجال|أغيّر مجالي|مهارات|קריירה|קידום|ניהול|מנהל|מעבר תחום|שינוי תחום|מיומנויות/i],
  ["people", /\bwho\b|mentor|introduce|meet|connect|network|member|مَن|من (في|هنا|يعمل)|مرشد|تعرّف|تعارف|تشبيك|أعضاء|عضو|מי |מנטור|להכיר|חברים|חברות וחברים|נטוורקינג/i],
  ["platform", /mashbak|profile|notification|settings|how do i use|مشبك|ملفي|الملف الشخصي|إشعار|إعدادات|משבק|פרופיל|התראות|הגדרות/i],
];

/** The topic of one question, by its words. Nothing matches: "other". */
export function topicOf(question: string): AiTopic {
  const q = (question ?? "").slice(0, 2000);
  for (const [topic, re] of RULES) if (re.test(q)) return topic;
  return "other";
}
