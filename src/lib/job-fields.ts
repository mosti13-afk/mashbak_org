/*
 * What a member's field or interest means in a job title (Mostafa, 14 Nov 2026: a member in finance saw no job "for
 * you", because the field on the profile is an Arabic choice from a list and job titles are mostly English, so the two
 * never met). Each group has the words that name it on a profile (the field list, the interest list, free text in
 * three languages) and the words that name it in a job title. Titles only: a description mentions many fields.
 * Phrases, not single loose words, where one word means two jobs ("product manager", not "product": an "IC Product
 * Engineer" is not a product role; "ux designer", not "design": an "ASIC Design Engineer" is not a designer).
 */
const GROUPS: { key: JobField; on: RegExp; terms: string[] }[] = [
  { key: "finance", on: /محاسب|تدقيق|مالي|مالية|بنوك|استثمار|ضرائب|رواتب|المال|financ|accounting|accountant|audit|\btax|payroll|bank|invest|fp&a|כספ|חשבונ|פיננס|ביקורת|מיסים|שכר|בנק/,
    terms: ["finance", "financial", "fp&a", "accounting", "accountant", "controller", "bookkeeper", "treasury", "tax", "payroll", "audit", "auditor", "budget", "billing", "revenue", "credit", "כספים", "חשב", "חשבת", "הנהלת חשבונות", "محاسب", "محاسبة", "مالي", "مالية"] },
  { key: "hr", on: /موارد بشرية|تطوير الأفراد|human resources|\bhr\b|recruit|talent|people ops|משאבי אנוש|גיוס/,
    terms: ["hr", "human resources", "hrbp", "recruiter", "recruiting", "recruitment", "talent", "people partner", "people operations", "learning and development", "משאבי אנוש", "גיוס", "موارد بشرية"] },
  { key: "software", on: /برمجيات|هندسة حاسوب|التكنولوجيا|software|developer|programm|backend|frontend|full.?stack|devops|תוכנה|פיתוח/,
    terms: ["software", "developer", "backend", "frontend", "full stack", "fullstack", "devops", "sre", "programmer", "qa", "automation", "embedded", "firmware", "mobile developer", "תוכנה", "מפתח", "מפתחת", "برمجيات", "مطور", "مطورة"] },
  { key: "data", on: /بيانات|ذكاء اصطناعي|\bdata\b|\bai\b|machine learning|analytics|\bbi\b|דאטה|נתונים|בינה מלאכותית/,
    terms: ["data analyst", "data engineer", "data scientist", "data science", "analytics", "bi", "machine learning", "ml", "ai", "deep learning", "algorithm", "algorithms", "דאטה", "נתונים", "بيانات"] },
  { key: "it", on: /أمن سيبراني|^شبكات$|شبكات الحاسوب|دعم تقني|cyber|security|network|\bit\b|technical support|סייבר|אבטחת מידע|רשתות|תמיכה/,
    terms: ["security", "cyber", "soc", "network", "noc", "it", "helpdesk", "system administrator", "sysadmin", "technical support", "סייבר", "אבטחת מידע", "أمن سيبراني"] },
  { key: "product", on: /إدارة منتجات|إدارة المنتجات|product manag|\bproduct\b|ניהול מוצר|מוצר/,
    terms: ["product manager", "product owner", "product management", "product lead", "head of product", "product marketing", "מנהל מוצר", "מנהלת מוצר", "مدير منتج", "مديرة منتج"] },
  { key: "design", on: /تجربة المستخدم|تصميم الواجهات|تصميم جرافيك|\bux\b|\bui\b|graphic|product design|עיצוב|חוויית משתמש/,
    terms: ["ux", "ui", "ux designer", "product designer", "graphic designer", "visual designer", "מעצב", "מעצבת", "مصمم", "مصممة"] },
  { key: "engineering", on: /هندسة كهربائية|هندسة ميكانيكية|هندسة صناعية|هندسة مدنية|هندسة طبية|الهندسة|hardware|electrical|mechanical|industrial eng|civil|chip|vlsi|asic|חומרה|חשמל|מכונות|תעשייה וניהול/,
    terms: ["hardware", "asic", "vlsi", "chip", "rtl", "verification", "fpga", "physical design", "analog", "electrical", "mechanical", "industrial engineer", "civil engineer", "biomedical", "חומרה", "חשמל", "מכונות"] },
  { key: "projects", on: /إدارة مشاريع|إدارة برامج|project manag|program manag|\bpmo\b|ניהול פרויקט/,
    terms: ["project manager", "program manager", "project management", "pmo", "project lead", "מנהל פרויקט", "מנהלת פרויקט", "مدير مشروع", "مديرة مشروع"] },
  { key: "operations", on: /إدارة عمليات|مشتريات|سلاسل إمداد|جودة وإنتاج|operations|supply chain|procurement|logistic|תפעול|רכש|שרשרת אספקה|לוגיסטיקה/,
    terms: ["operations", "supply chain", "procurement", "purchasing", "buyer", "logistics", "planner", "quality", "תפעול", "רכש", "לוגיסטיקה", "عمليات", "مشتريات"] },
  { key: "business", on: /إدارة أعمال|ريادة أعمال|تطوير أعمال|تطوير شراكات|استشارات|الإدارة والأعمال|business|strategy|partnership|consult|פיתוח עסקי|אסטרטגיה|ייעוץ/,
    terms: ["business development", "bizdev", "partnerships", "strategy", "business operations", "business analyst", "chief of staff", "consultant", "alliances", "פיתוח עסקי", "אסטרטגיה", "تطوير أعمال"] },
  { key: "marketing", on: /تسويق|علامات تجارية|العلامة الشخصية|صناعة محتوى|كتابة تسويقية|علاقات عامة|marketing|brand|content|seo|growth|שיווק|תוכן|מיתוג/,
    terms: ["marketing", "brand", "content", "copywriter", "social media", "seo", "growth", "communications", "public relations", "pr", "שיווק", "תוכן", "تسويق"] },
  { key: "sales", on: /مبيعات|خدمة عملاء|sales|account exec|customer|מכירות|שירות לקוחות|הצלחת לקוחות/,
    terms: ["sales", "account executive", "account manager", "customer success", "customer support", "customer service", "presales", "pre-sales", "מכירות", "שירות לקוחות", "مبيعات"] },
  { key: "education", on: /تدريس|تدريب|تصميم مناهج|إرشاد أكاديمي|تعليم|التعليم|teach|training|education|instruction|הוראה|הדרכה|חינוך/,
    terms: ["teacher", "trainer", "training", "instructional", "education", "lecturer", "tutor", "הדרכה", "מורה", "מדריך", "מדריכה", "تدريب", "معلم", "معلمة"] },
  { key: "health", on: /^طب$|الطب|تمريض|صيدل|علاج طبيعي|علاج وظيفي|مختبرات طبية|تغذية|الصحة|medical|nurs|pharma|clinic|health|רפואה|סיעוד|רוקחות|בריאות/,
    terms: ["nurse", "physician", "pharmacist", "clinical", "physiotherapist", "laboratory", "dietitian", "healthcare", "אח", "אחות", "רוקח", "רוקחת", "ممرض", "ممرضة", "صيدلي"] },
  { key: "legal", on: /محاماة|قانون|امتثال|سياسات عامة|علاقات حكومية|legal|law|compliance|regulat|policy|משפט|רגולציה|ציות/,
    terms: ["legal", "counsel", "lawyer", "attorney", "paralegal", "compliance", "regulatory", "policy", "government affairs", "עורך דין", "עורכת דין", "רגולציה", "محام", "محامية"] },
  { key: "media", on: /تصوير|مونتاج|صحافة|إنتاج إعلامي|الإعلام|كتابة|ترجمة|media|video|journal|photo|editor|translat|מדיה|וידאו|עריכה|תרגום/,
    terms: ["video editor", "editor", "photographer", "journalist", "producer", "writer", "translator", "localization", "עורך", "עורכת", "מתרגם", "מתרגמת", "محرر", "محررة", "مترجم"] },
  { key: "community", on: /عمل اجتماعي|تنمية مجتمعية|قائد مجتمع|قائدة مجتمع|إدارة مجتمع|بناء مجتمع|مجتمعات مهنية|منظمات غير ربحية|التأثير المجتمعي|المجتمع والخدمات|تنظيم فعاليات|community|social impact|nonprofit|non-profit|\bngo\b|events|קהילה|חברתי|עמותה|אירועים/,
    terms: ["community", "social impact", "csr", "esg", "nonprofit", "ngo", "diversity", "inclusion", "events", "event manager", "volunteer", "קהילה", "חברתי", "אירועים", "مجتمع", "مجتمعي"] },
];

/** The fields a member can filter jobs by (15 Nov 2026), in the order of the list. */
export const JOB_FIELDS = ["finance", "hr", "software", "data", "it", "product", "design", "engineering", "projects", "operations", "business",
  "marketing", "sales", "education", "health", "legal", "media", "community"] as const;
export type JobField = (typeof JOB_FIELDS)[number];
export const isJobField = (v: string | null | undefined): v is JobField => (JOB_FIELDS as readonly string[]).includes(v ?? "");
/** The words that name a field in a job title, for the "Field" filter of the jobs page. */
export const jobFieldTerms = (key: JobField): string[] => GROUPS.find((g) => g.key === key)?.terms ?? [];
/** The field a profile's field or interest belongs to, or null (the filter's "my field" default is never guessed). */
export const jobFieldOf = (text: string | null | undefined): JobField | null => {
  const t = (text ?? "").toLowerCase().normalize("NFKC").trim();
  return t.length < 2 ? null : GROUPS.find((g) => g.on.test(t))?.key ?? null;
};

/** The words that name this field or interest in a job title; empty when the text names no known field. */
export function fieldTerms(text: string | null | undefined): string[] {
  const s = (text ?? "").toLowerCase().normalize("NFKC").trim();
  if (s.length < 2) return [];
  return [...new Set(GROUPS.filter((g) => g.on.test(s)).flatMap((g) => g.terms))];
}

/** English words to look jobs up by for a field or interest (the title search of the job pool): the first few. */
export function fieldSearchTerms(text: string | null | undefined, limit = 2): string[] {
  return fieldTerms(text).filter((t) => /^[a-z&+ -]{4,}$/.test(t)).slice(0, limit);
}

/** The words that name, in a job title, the fields a CV keeps coming back to (PLAN D81): a field counts when the CV
 *  names it at least `minHits` times, so one line about a course or a side project does not make it the member's work. */
export function cvFieldTerms(text: string | null | undefined, minHits = 2): string[] {
  const s = (text ?? "").toLowerCase().normalize("NFKC");
  if (s.length < 20) return [];
  const hits = (re: RegExp) => (s.match(new RegExp(re.source.replace(/\^|\$/g, ""), "g")) ?? []).length;
  return [...new Set(GROUPS.filter((g) => hits(g.on) >= minHits).flatMap((g) => g.terms))];
}
