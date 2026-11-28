// Demo seed (docs/plans/M1.md task B2.4), ported from H/06-source-code/src/lib/data/demo-seed.ts and the demo store
// set-up in lib/data/demo.ts: members with photos, company links and follows, member and careers jobs, referrals,
// connections, asks, events with registrations, notifications, applications and a contact message.
// Local and staging only: refuses APP_ENV=production. Fixed ids (demoId) and insert-if-missing, so a rerun inserts
// nothing and edits made on staging survive. Every demo email ends in @mashbak.test; the reference demo member
// (Yousef) and demo admin (Nabil) are the demo sign-in accounts. Run after the content seed (companies).
import { createHash } from "node:crypto";
import type { Db } from "@/server/db";
import { fmtDate } from "@/lib/format";
import { greetingName, inAppBody } from "@/server/notify/in-app";
import { fill } from "@/server/notify/render";
import templatesJson from "@/server/notify/templates.json";
import { DEMO_ADMIN_EMAIL, DEMO_MEMBER_EMAIL } from "./demo-accounts";

const DAY = 86_400_000;
function at(days: number, hour: number, minute = 0): string {
  const d = new Date(Date.now() + days * DAY);
  d.setUTCHours(hour - 2, minute, 0, 0); // about Israel local time
  return d.toISOString();
}
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

/** Stable UUID for a reference demo id ("u-yousef", "job-em-infra"), so reruns hit the same rows. */
export function demoId(key: string): string {
  const h = createHash("sha1").update(`mashbak-demo:${key}`).digest("hex");
  const variant = ((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

export const DEMO_MEMBER_ID = demoId("u-yousef");
export const DEMO_ADMIN_ID = demoId("u-nabil");

interface Person {
  key: string;
  email: string;
  role?: "member" | "admin";
  ar: string;
  en: string;
  phone?: string;
  avatar?: string;
  headline: string;
  company: string;
  sector: string;
  city: string;
  years: number;
  bio?: string;
  goals?: string[];
  interests?: string[];
  mentor?: boolean;
  helps?: string[];
  days?: number; // created this many days ago (reference default 200)
}

const PEOPLE: Person[] = [
  { key: "u-yousef", email: DEMO_MEMBER_EMAIL, ar: "يوسف نصّار", en: "Yousef Nassar", phone: "+972500000005", avatar: "m5.jpg",
    headline: "Senior Data Engineer", company: "Check Point", sector: "Data & AI", city: "حيفا", years: 7,
    bio: "أبني منصّات بيانات على نطاق واسع. أبحث عن خطوتي الأولى في إدارة فريق.", goals: ["دور إداري", "Data Platform"],
    interests: ["Spark", "Mentoring"], days: 120 },
  { key: "u-nabil", email: DEMO_ADMIN_EMAIL, role: "admin", ar: "نبيل حدّاد", en: "Nabil Haddad", phone: "+972500000002", avatar: "m2.jpg",
    headline: "VP R&D", company: "Amdocs", sector: "Software", city: "الناصرة", years: 19,
    bio: "قدت فرق هندسة في ثلاث قارات. أساعد مديرين جدد في سنتهم الأولى.", goals: ["إرشاد", "شراكات"],
    interests: ["Leadership", "Architecture"], mentor: true, days: 400 },
  { key: "u-omar", email: "omar@mashbak.test", ar: "عمر خطيب", en: "Omar Khatib", phone: "+972500000001", avatar: "m0.jpg",
    headline: "Engineering Manager", company: "Wix", sector: "Software", city: "تل أبيب-يافا", years: 11,
    bio: "أدير فريقين في البنية التحتية. انتقلت من مهندس إلى مدير قبل 3 سنوات ويسعدني مشاركة التجربة.", goals: ["Director", "إرشاد"],
    interests: ["Platform", "Hiring"], mentor: true, days: 300 },
  { key: "u-lina", email: "lina@mashbak.test", ar: "لينا منصور", en: "Lina Mansour", phone: "+972500000003", avatar: "m1.jpg",
    headline: "Senior Product Manager", company: "monday.com", sector: "Product", city: "رام الله", years: 9,
    bio: "مديرة منتجات في B2B SaaS. مهتمة بمسارات الانتقال من الهندسة إلى المنتج.", goals: ["Group PM"], interests: ["B2B", "Growth"],
    mentor: true, days: 250 },
  { key: "u-rana", email: "rana@mashbak.test", ar: "رنا أبو أحمد", en: "Rana Abu Ahmad", avatar: "m3.jpg",
    headline: "QA Group Lead", company: "Intel", sector: "Hardware", city: "الطيبة", years: 12,
    bio: "أقود مجموعة جودة من 14 مهندسًا في وحدة السيليكون. بدأت كمهندسة اختبار قبل 12 سنة، وأحب الحديث عن بناء فرق الجودة وعن الانتقال من دور تقني إلى قيادة مجموعة.",
    goals: ["ترقية داخلية"], interests: ["Automation", "Leadership"], helps: ["مقابلات QA", "قيادة فريق لأول مرة"], days: 180 },
  { key: "u-maya", email: "maya@mashbak.test", ar: "مايا سالم", en: "Maya Salem", phone: "+972500000004", avatar: "m4.jpg",
    headline: "UX Research Lead", company: "Microsoft", sector: "Design", city: "حيفا", years: 8,
    bio: "أقود أبحاث المستخدمين لمنتجات المؤسسات. أعمل مع فرق المنتج والهندسة على تحويل المقابلات والبيانات إلى قرارات، ويسعدني مراجعة ملفات أعمال المصممين والباحثين في بداية الطريق.",
    goals: ["Design Manager"], interests: ["Research Ops", "B2B"], helps: ["مراجعة ملف أعمال", "الانتقال إلى UX"], days: 160 },
  { key: "u-huda", email: "huda@mashbak.test", ar: "هدى زعبي", en: "Huda Zoabi", avatar: "m6.jpg",
    headline: "Finance Business Partner", company: "Teva", sector: "Finance", city: "الناصرة", years: 10,
    bio: "شريكة مالية لإدارة العمليات منذ 10 سنوات، بين التخطيط والميزانيات والتحليل. أساعد من يريد الانتقال من المحاسبة إلى FP&A أو التحضير لمقابلات في أقسام المالية.",
    goals: ["CFO track"], interests: ["FP&A", "Leadership"], helps: ["مسار FP&A", "مقابلات مالية"], mentor: true, days: 140 },
  { key: "u-samer", email: "samer@mashbak.test", ar: "سامر عودة", en: "Samer Odeh", phone: "+972500000007", avatar: "m7.jpg",
    headline: "Founder & CEO", company: "Nuqta Labs", sector: "Startups", city: "شفاعمرو", years: 13,
    bio: "مؤسس شركة ناشئة في مجال البيانات الصحية. نوظّف قريبًا.", goals: ["شركاء", "مستثمرون"], interests: ["HealthTech"], days: 90 },
  // V2 insiders (reference seedMoreProfiles)
  { key: "u-ahmad", email: "ahmad@mashbak.test", ar: "أحمد زعبي", en: "Ahmad Zoabi", headline: "Senior Software Architect", company: "Amdocs",
    sector: "Software", city: "الناصرة", years: 14, helps: ["مقابلات تقنية", "الانتقال لدور معماري"], mentor: true,
    bio: "معماري برمجيات في أنظمة الفوترة والاتصالات. قضيت 14 سنة بين التطوير والتصميم، وأرافق مهندسين في التحضير للمقابلات التقنية وفي الخطوة من مطوّر أول إلى معماري.",
    goals: ["Principal Architect"], interests: ["Architecture", "Leadership"] },
  { key: "u-reem", email: "reem@mashbak.test", ar: "ريم عثامنة", en: "Reem Athamna", headline: "Product Manager", company: "Amdocs",
    sector: "Product", city: "عرعرة", years: 8, helps: ["الانتقال للمنتج", "CV"],
    bio: "مديرة منتج في حلول الدفع. انتقلت إلى إدارة المنتجات من تحليل الأعمال قبل خمس سنوات، ويسعدني مشاركة ما تعلّمته عن هذا الانتقال وعن كتابة سيرة ذاتية تناسب أدوار المنتج.",
    goals: ["Senior PM"], interests: ["B2B", "Growth"] },
  { key: "u-khaled", email: "khaled@mashbak.test", ar: "خالد مصاروة", en: "Khaled Masarwa", headline: "Delivery Manager", company: "Amdocs",
    sector: "Software", city: "الطيبة", years: 12, helps: ["إدارة مشاريع", "ترقية لدور إداري"],
    bio: "أدير تسليم مشاريع لعملاء في أوروبا مع فرق في ثلاث دول. أحب مساعدة من يستعد لأول دور إداري، خصوصًا في إدارة المشاريع والعمل مع العملاء.",
    goals: ["Director of Delivery"], interests: ["Leadership", "Hiring"] },
  { key: "u-sana", email: "sana@mashbak.test", ar: "سناء حاج يحيى", en: "Sana Haj Yahya", headline: "ASIC Design Engineer", company: "NVIDIA",
    sector: "Hardware", city: "يافة الناصرة", years: 6, helps: ["مقابلات Hardware"],
    bio: "مهندسة تصميم ASIC في فريق الشبكات. خريجة التخنيون، وأعمل في تصميم الشرائح منذ 6 سنوات. يسعدني مساعدة الطلاب والخريجين الجدد في التحضير لمقابلات الهاردوير.",
    goals: ["Tech Lead"], interests: ["Automation", "Mentoring"] },
  { key: "u-majd", email: "majd@mashbak.test", ar: "مجد عودة", en: "Majd Odeh", headline: "Software Engineering Manager", company: "NVIDIA",
    sector: "Software", city: "حيفا", years: 13, helps: ["أول دور إداري", "مقابلات Behavioral"], mentor: true,
    bio: "أدير فريق هندسة برمجيات من 9 مهندسين في حيفا. بدأت مطوّرًا وانتقلت إلى الإدارة قبل أربع سنوات، وأرشد مهندسين يفكرون بالخطوة نفسها أو يستعدون لمقابلات إدارية.",
    goals: ["Director"], interests: ["Platform", "Mentoring", "Hiring"] },
  { key: "u-tamer", email: "tamer@mashbak.test", ar: "تامر بشارة", en: "Tamer Bishara", headline: "Verification Lead", company: "NVIDIA",
    sector: "Hardware", city: "كفر ياسيف", years: 10, helps: ["مقابلات Verification"],
    bio: "أقود فريق التحقق في مشروع شرائح للشبكات. عملت 10 سنوات في Verification، وأهتم ببناء بيئات اختبار قابلة لإعادة الاستخدام وبتطوير المهندسين الجدد في الفريق.",
    goals: ["Engineering Manager"], interests: ["Automation"] },
  { key: "u-dana", email: "dana@mashbak.test", ar: "دانا سليمان", en: "Dana Suleiman", headline: "Senior Recruiter", company: "Intel",
    sector: "HR", city: "حيفا", years: 7, helps: ["CV", "LinkedIn", "التفاوض على الراتب"],
    bio: "أعمل في التوظيف التقني منذ 7 سنوات. أرى مئات السير الذاتية كل شهر، وأحب أن أشرح ما الذي يلفت نظر فرق التوظيف وكيف يُدار الحديث عن الراتب بثقة.",
    goals: ["Talent Acquisition Lead"], interests: ["Hiring", "Mentoring"] },
];

const id = demoId;
/** A LinkedIn address that cannot be a real person's profile. */
const demoLinkedIn = (p: Person) => `https://www.linkedin.com/in/mashbak-demo-${p.en.toLowerCase().replace(/[^a-z]+/g, "-")}`;
const L = (ar: string, en: string, he: string) => ({ ar, en, he });

function events() {
  const ev = (key: string, x: Record<string, unknown>) => ({ id: id(key), status: "published", created_at: ago(30), cover_url: null, online_url: null, ...x });
  return [
    ev("ev-leaders-dinner", {
      cover_url: "/media/about/01a1a08e-a51a-731b-9ed5-122a8f4fd978.jpg", // demo cover photo (10 Nov 2026)
      title: L("عشاء القادة: من مهندس إلى مدير", "Leaders' dinner: from engineer to manager", "ארוחת מובילים: ממהנדס למנהל"),
      description: L(
        "أمسية صغيرة لـ30 عضوًا مع مديرين انتقلوا مؤخرًا لأدوار إدارية. أسئلة صريحة، بدون شرائح.",
        "A small evening for 30 members with managers who recently stepped into leadership. Honest questions, no slides.",
        "ערב אינטימי ל-30 חברים עם מנהלים שעברו לאחרונה לתפקידי ניהול. שאלות כנות, בלי מצגות.",
      ),
      location: L("حيفا، مجمّع مَتام", "Haifa, MATAM park", "חיפה, פארק מת״ם"),
      is_online: false, starts_at: at(9, 19), ends_at: at(9, 22), capacity: 30, members_only: true,
    }),
    ev("ev-referrals-webinar", {
      cover_url: "/media/about/01a1a0b0-e8bf-75fa-a067-46e27261fd76.jpg", // demo cover photo (10 Nov 2026)
      title: L("كيف تطلب توصية تُقرأ؟", "How to ask for a referral that gets read", "איך לבקש המלצה שקוראים"),
      description: L(
        "ورشة أونلاين لمدة ساعة: صياغة طلب التوصية، السيرة الذاتية المختصرة، وما يبحث عنه المُوصي.",
        "A one-hour online workshop: writing the request, the short CV, and what referrers look for.",
        "סדנה מקוונת של שעה: ניסוח הבקשה, קו״ח קצרים ומה ממליצים מחפשים.",
      ),
      location: L("Zoom", "Zoom", "Zoom"),
      is_online: true, online_url: "https://zoom.us/", starts_at: at(4, 20), ends_at: at(4, 21), capacity: 200, members_only: true,
    }),
    ev("ev-hightech-meetup", {
      cover_url: "/media/about/01a1a0b0-e8bf-75fa-a067-46e27261fd76.jpg", // demo cover photo (10 Nov 2026)
      title: L("لقاء نادي الهايتك، نوفمبر", "HighTech Club meetup, November", "מפגש מועדון ההייטק, נובמבר"),
      description: L(
        "محاضرتان قصيرتان عن منصّات البيانات وGenAI في الإنتاج، ثم تشبيك مفتوح.",
        "Two short talks on data platforms and GenAI in production, then open networking.",
        "שתי הרצאות קצרות על פלטפורמות דאטה ו-GenAI בפרודקשן, ואחריהן נטוורקינג.",
      ),
      location: L("الناصرة، مركز الأعمال", "Nazareth, Business Center", "נצרת, מרכז העסקים"),
      is_online: false, starts_at: at(16, 18, 30), ends_at: at(16, 21), capacity: 80, members_only: false,
    }),
    ev("ev-women-lead-circle", {
      cover_url: "/media/about/01a1a0b1-93d4-72bd-bf39-8b49047ca7ea.jpg", // demo cover photo (10 Nov 2026)
      title: L("دائرة قيادات نسائية", "Women Lead circle", "מעגל נשים מובילות"),
      description: L(
        "لقاء مغلق للعضوات حول التفاوض على الراتب والترقية.",
        "A closed session for women members on salary and promotion negotiation.",
        "מפגש סגור לחברות על משא ומתן על שכר וקידום.",
      ),
      location: L("رام الله", "Ramallah", "רמאללה"),
      is_online: false, starts_at: at(23, 18), ends_at: at(23, 20), capacity: 2, members_only: true,
    }),
    // M3 review data (docs/plans/M3.md task B3): one free seat left, and an online event whose link appears after registering.
    ev("ev-demo-small-session", {
      title: L("جلسة إرشاد مصغّرة: أول دور إداري", "Small mentoring session: your first management role", "מפגש חניכה קטן: תפקיד הניהול הראשון"),
      description: L(
        "لقاء لـ3 أعضاء وعضوات مع مدير هندسة، وأسئلة مفتوحة حول الانتقال إلى الإدارة.",
        "A session for 3 members with an engineering manager, with open questions about moving into management.",
        "מפגש ל-3 חברות וחברים עם מנהל הנדסה, עם שאלות פתוחות על המעבר לניהול.",
      ),
      location: L("حيفا", "Haifa", "חיפה"),
      is_online: false, starts_at: at(6, 18), ends_at: at(6, 20), capacity: 3, members_only: true,
    }),
    ev("ev-demo-webinar", {
      title: L("ندوة أونلاين: التحضير لمقابلات العمل", "Online webinar: preparing for job interviews", "וובינר מקוון: הכנה לראיונות עבודה"),
      description: L(
        "ساعة مع مجنّدة من المجتمع حول الأسئلة الشائعة في المقابلات وكيفية الإجابة عنها.",
        "An hour with a recruiter from the community on common interview questions and how to answer them.",
        "שעה עם מגייסת מהקהילה על שאלות נפוצות בראיונות ואיך לענות עליהן.",
      ),
      location: L("أونلاين", "Online", "אונליין"),
      is_online: true, online_url: "https://example.com/mashbak-demo-webinar", starts_at: at(2, 20), ends_at: at(2, 21), capacity: 100, members_only: true,
    }),
    ev("ev-past-summit", {
      title: L("ملتقى مشبك السنوي", "Mashbak annual summit", "כנס משבק השנתי"),
      description: L("يوم كامل من المحاضرات والتشبيك.", "A full day of talks and networking.", "יום שלם של הרצאות ונטוורקינג."),
      location: L("حيفا", "Haifa", "חיפה"),
      is_online: false, starts_at: at(-35, 9), ends_at: at(-35, 17), capacity: 250, members_only: false,
    }),
    ev("ev-past-cv", {
      title: L("عيادة السيرة الذاتية", "CV clinic", "קליניקת קורות חיים"),
      description: L("مراجعات فردية للسير الذاتية.", "One-on-one CV reviews.", "סקירות קו״ח אישיות."),
      location: L("Zoom", "Zoom", "Zoom"),
      is_online: true, starts_at: at(-12, 19), ends_at: at(-12, 21), capacity: 40, members_only: true,
    }),
  ];
}

/** 16 lower-case hex characters like the database default, so the admin check-in form accepts demo tickets. */
const demoCheckinCode = (key: string) => id(`checkin-${key}`).replace(/-/g, "").slice(0, 16);

function registrations() {
  const reg = (key: string, event: string, member: string, status = "registered") => ({
    id: id(key), event_id: id(event), member_id: id(member), status, checkin_code: demoCheckinCode(key),
    checked_in_at: status === "attended" ? ago(12) : null, created_at: ago(5),
  });
  return [
    reg("r1", "ev-referrals-webinar", "u-yousef"),
    reg("r2", "ev-leaders-dinner", "u-omar"),
    reg("r3", "ev-leaders-dinner", "u-lina"),
    reg("r4", "ev-leaders-dinner", "u-samer"),
    reg("r5", "ev-women-lead-circle", "u-lina"),
    reg("r6", "ev-women-lead-circle", "u-maya"),
    reg("r7", "ev-past-cv", "u-yousef", "attended"),
    reg("r8", "ev-hightech-meetup", "u-rana"),
    reg("r9", "ev-demo-small-session", "u-omar"),
    reg("r10", "ev-demo-small-session", "u-maya"),
  ];
}

function jobs() {
  const job = (key: string, x: Record<string, unknown>) => ({
    id: id(key), source: "member", is_open: true, expires_at: at(40, 12), requirements: null, apply_url: null, city: null,
    location: null, external_url: null, ...x,
  });
  const careers = (key: string, company: string, title: string, location: string, managerial: boolean, days: number) =>
    job(key, {
      title, company, location, job_type: "full_time", work_mode: "hybrid", is_managerial: managerial, description: "",
      apply_url: `https://example.com/careers/${key}`, external_url: `https://example.com/careers/${key}`, source: "careers",
      posted_by: null, expires_at: at(30, 12), created_at: ago(days),
    });
  return [
    job("job-em-infra", {
      title: "Engineering Manager, Infrastructure", company: "Wix", city: "تل أبيب-يافا", job_type: "full_time", work_mode: "hybrid",
      is_managerial: true, posted_by: id("u-omar"), created_at: ago(2),
      description: "Lead a team of 7 backend engineers owning our deployment and observability platform. You'll hire, coach and set technical direction together with staff engineers.",
      requirements: "5+ years backend experience, 1+ years leading people or acting as a tech lead. Kubernetes and cloud experience.",
    }),
    job("job-gpm", {
      title: "Group Product Manager", company: "monday.com", city: "تل أبيب-يافا", job_type: "full_time", work_mode: "hybrid",
      is_managerial: true, posted_by: id("u-lina"), created_at: ago(4),
      description: "Own a product area with 3 PMs reporting to you. Strong B2B SaaS background required.",
      requirements: "7+ years in product, 2+ managing PMs.",
    }),
    job("job-data-lead", {
      title: "Data Engineering Team Lead", company: "Check Point", city: "حيفا", job_type: "full_time", work_mode: "hybrid",
      is_managerial: true, posted_by: id("u-yousef"), created_at: ago(6),
      description: "New team in Haifa building our threat-intelligence data lake. First-line manager role, hands-on.",
      requirements: "Spark, Airflow, a cloud warehouse. Experience mentoring engineers.",
    }),
    job("job-cofounder", {
      title: "Founding CTO / Tech Partner", company: "Nuqta Labs", city: "شفاعمرو", job_type: "full_time", work_mode: "remote",
      is_managerial: true, posted_by: id("u-samer"), created_at: ago(9),
      description: "Looking for a technical partner with equity to lead product engineering in a funded HealthTech startup.",
    }),
    job("job-fpna", {
      title: "Senior FP&A Manager", company: "Teva", city: "بيتح تكفا", job_type: "full_time", work_mode: "onsite",
      is_managerial: true, posted_by: id("u-huda"), created_at: ago(12),
      description: "Lead planning and forecasting for the operations division.",
    }),
    careers("cj-amdocs-1", "Amdocs", "Software Development Manager", "Ra'anana, Israel", true, 1),
    careers("cj-amdocs-2", "Amdocs", "Product Owner, Billing", "Ra'anana, Israel", false, 3),
    careers("cj-amdocs-3", "Amdocs", "Data Science Team Leader", "Ra'anana, Israel", true, 5),
    careers("cj-nvidia-1", "NVIDIA", "Senior Software Engineer, Networking", "Yokneam, Israel", false, 2),
    careers("cj-nvidia-2", "NVIDIA", "Engineering Manager, DPU Software", "Tel Aviv, Israel", true, 4),
    careers("cj-intel-1", "Intel", "Validation Team Lead", "Haifa, Israel", true, 6),
  ];
}

// ref1 and ref2: the insider is the job's poster, as in the reference demo store. The rest give the Amdocs and NVIDIA
// insiders request histories that show every rotation signal (docs/plans/M3.md task B3): Nabil and Sana new (no
// requests), Ahmad busy (3 pending), Reem and Majd responsive (every decided request answered), Khaled and Tamer
// steady (withdrawn or declined requests). Yousef has one accepted request (an update in Activity).
function referrals() {
  const r = (key: string, job: string, requester: string, insider: string, status: string, days: number, x: Record<string, unknown> = {}) => ({
    id: id(key), job_id: id(job), requester_id: id(requester), insider_id: id(insider), status, created_at: ago(days),
    responded_at: status === "pending" ? null : ago(days - 1), insider_note: null, outcome: null, outcome_at: null,
    message: "مرحبًا، أعمل في مجال قريب من هذه الوظيفة وأودّ أن أعرف إن كان بإمكانك تقديم توصية لي. سيرتي الذاتية مرفقة.", ...x,
  });
  return [
    r("ref1", "job-data-lead", "u-rana", "u-yousef", "pending", 1, {
      message: "مرحبًا يوسف، أقود اليوم فريق أتمتة بيانات في Intel وأبحث عن دور قيادي في البيانات. سأكون ممتنّة لتوصيتك." }),
    r("ref2", "job-em-infra", "u-yousef", "u-omar", "pending", 1, {
      message: "Hi Omar, I lead our ingestion platform informally and I'm ready for a first EM role. Would love your referral." }),
    r("ref3", "cj-amdocs-1", "u-rana", "u-ahmad", "pending", 2),
    r("ref4", "cj-amdocs-2", "u-maya", "u-ahmad", "pending", 3),
    r("ref5", "cj-amdocs-3", "u-huda", "u-ahmad", "pending", 4),
    r("ref6", "cj-amdocs-1", "u-samer", "u-reem", "accepted", 10, { insider_note: "أرسلت سيرتك لمديرة التوظيف اليوم." }),
    r("ref7", "cj-amdocs-3", "u-dana", "u-reem", "accepted", 20, { outcome: "interview", outcome_at: ago(12) }),
    r("ref8", "cj-amdocs-2", "u-lina", "u-khaled", "withdrawn", 15),
    r("ref9", "cj-amdocs-1", "u-omar", "u-khaled", "declined", 18),
    r("ref10", "cj-nvidia-2", "u-omar", "u-majd", "accepted", 30, { outcome: "hired", outcome_at: ago(5) }),
    r("ref11", "cj-nvidia-1", "u-lina", "u-majd", "declined", 25, { insider_note: "الفريق لا يوظّف حاليًا، جرّبي مجددًا بعد شهر." }),
    r("ref12", "cj-nvidia-1", "u-rana", "u-tamer", "withdrawn", 14),
    r("ref13", "cj-amdocs-2", "u-yousef", "u-reem", "accepted", 6, {
      message: "Hi Reem, I'd love to hear more about the Product Owner role and whether you could refer me.",
      insider_note: "Happy to help. I passed your CV to the hiring manager." }),
  ];
}

function connections() {
  return [
    { id: id("c1"), requester_id: id("u-yousef"), recipient_id: id("u-lina"), status: "accepted", responded_at: ago(20), created_at: ago(21),
      message: "مرحبا لينا، أفكر بالانتقال للمنتج وأحب أسمع تجربتك." },
    { id: id("c2"), requester_id: id("u-samer"), recipient_id: id("u-yousef"), status: "pending", responded_at: null, created_at: ago(1),
      message: "مرحبا يوسف، نبني منصّة بيانات صحية ونبحث عن استشارة حول المعمارية. عندك 15 دقيقة؟" },
    { id: id("c3"), requester_id: id("u-yousef"), recipient_id: id("u-maya"), status: "pending", responded_at: null, created_at: ago(2),
      message: "Hi Maya, curious how your team runs research ops at scale." },
  ];
}

const WHEN: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false };

// Demo notifications as the hooks write them (docs/plans/M3.md decision 8): kind is the template key, title and body
// are the template's subject and body in the three languages, link is the template's CTA path.
function notifications() {
  const me = id("u-yousef");
  const t = templatesJson as Record<string, { subject: Record<string, string>; body: Record<string, string>; cta?: { path: string } }>;
  const yousef = { ar: "يوسف نصّار", en: "Yousef Nassar", he: "Yousef Nassar" };
  const n = (key: string, kind: string, vars: Record<string, Record<string, string> | string>, days: number, read: boolean) => {
    const v = (l: "ar" | "en" | "he") =>
      Object.fromEntries(Object.entries({ name: yousef, ...vars }).map(([k, x]) => [k, k === "name" ? greetingName(typeof x === "string" ? x : x[l]) : typeof x === "string" ? x : x[l]]));
    // The app shows the text without its greeting line, as notify() writes it (in-app.ts)
    const one = (field: "subject" | "body", l: "ar" | "en" | "he") => { const s = fill(t[kind][field][l], v(l)); return field === "body" ? inAppBody(s) : s; };
    const per = (field: "subject" | "body") => L(one(field, "ar"), one(field, "en"), one(field, "he"));
    return { id: id(key), member_id: me, kind, title: per("subject"), body: per("body"), link: t[kind].cta ? fill(t[kind].cta!.path, v("en")) : null,
      read_at: read ? ago(days - 0.5) : null, created_at: ago(days) };
  };
  const webinar = { event: L("كيف تطلب توصية تُقرأ؟", "How to ask for a referral that gets read", "איך לבקש המלצה שקוראים"), where: "Zoom",
    when: L(...(["ar", "en", "he"] as const).map((l) => fmtDate(at(4, 20), l, WHEN)) as [string, string, string]), eventId: id("ev-referrals-webinar") };
  return [
    n("n1", "connection_request", { from: L("سامر عودة", "Samer Odeh", "Samer Odeh"), fromId: id("u-samer"),
      message: "مرحبا يوسف، نبني منصّة بيانات صحية ونبحث عن استشارة حول المعمارية. عندك 15 دقيقة؟" }, 1, false),
    n("n2", "job_application", { from: L("رنا أبو أحمد", "Rana Abu Ahmad", "Rana Abu Ahmad"), job: "Data Engineering Team Lead · Check Point",
      jobId: id("job-data-lead"), message: "مرحبًا يوسف، أقود اليوم فريق أتمتة بيانات في Intel وأبحث عن دور قيادي في البيانات. سأكون ممتنّة لتوصيتك." }, 1, false),
    n("n3", "connection_accepted", { from: L("لينا منصور", "Lina Mansour", "Lina Mansour"), fromId: id("u-lina") }, 20, true),
    n("n4", "job_application_update", { job: "Product Owner, Billing · Amdocs", jobId: id("cj-amdocs-2"),
      status: L("تمت الموافقة على طلب التوصية، وسيتم التواصل معك قريبًا.\n\n“Happy to help. I passed your CV to the hiring manager.”",
        "Great news! They agreed to refer you and will be in touch soon.\n\n“Happy to help. I passed your CV to the hiring manager.”",
        "חדשות מעולות! הסכימו להמליץ עליך ויצרו קשר בקרוב.\n\n“Happy to help. I passed your CV to the hiring manager.”") }, 5, false),
    n("n5", "event_registered", webinar, 5, true),
    n("n6", "event_reminder", { ...webinar, soon: L("غدًا", "tomorrow", "מחר") }, 0.2, false),
  ];
}

// referral_source uses the REFERRAL_SOURCE keys (Q29 b) instead of the reference's free text ("Instagram", "Friend").
function applications() {
  const base = {
    city: null, company: null, sector: null, linkedin_url: null, referral_source: null, age_confirmed: true, review_note: null, reviewed_at: null,
    date_of_birth: "1992-04-11", gender: null, academic_title: "bachelor", is_manager: false, mentoring_participated: false, locale: "ar",
  };
  return [
    { ...base, id: id("app1"), full_name: "أحمد زيدان", email: "ahmad.z@mashbak.test", phone: "+972500000101", headline: "Senior Backend Engineer",
      company: "Nvidia", sector: "Software", city: "يافة الناصرة", years_experience: 6, status: "pending", created_at: ago(1), referral_source: "social",
      motivation: "أريد الانتقال لدور Tech Lead وأبحث عن أشخاص سبقوني. أستطيع المساعدة في التحضير لمقابلات الأنظمة الموزّعة." },
    // M2: Reem opted out of WhatsApp at step 3 (application_received then goes by email only).
    { ...base, id: id("app2"), full_name: "Reem Haj", email: "reem.h@mashbak.test", phone: "+972500000102", headline: "Marketing Manager",
      company: "Fiverr", sector: "Marketing", years_experience: 8, status: "pending", created_at: ago(3), referral_source: "member",
      whatsapp_opt_in: false, locale: "en", motivation: "Looking for a director-level move and happy to mentor junior marketers." },
    { ...base, id: id("app3"), full_name: "خالد مصاروة", email: "khaled.m@mashbak.test", phone: "+972500000103", headline: "Software Engineer",
      years_experience: 2, status: "rejected", created_at: ago(10), reviewed_at: ago(8), review_note: "أقل من 4 سنوات خبرة، شجّعناه على التقديم لاحقًا.",
      reject_reason: "نشجّعك على التقديم مجددًا بعد سنتين من الخبرة.", motivation: "أريد التعرّف على أشخاص في المجال." },
    // M2 (docs/plans/M2.md task B3): a pending application heard of Mashbak at an event, and an approved one not signed in yet.
    { ...base, id: id("app4"), full_name: "סמאח עבאס", email: "samah.a@mashbak.test", phone: "+972500000104", headline: "Product Designer",
      company: "Monday.com", sector: "Design", city: "עכו", years_experience: 5, status: "pending", created_at: ago(0.2), referral_source: "event",
      locale: "he", gender: "female", motivation: "מחפשת קהילה של מעצבות ומעצבים ערבים ואשמח לעזור בביקורת תיקי עבודות." },
    { ...base, id: id("app5"), full_name: "Majd Hamdan", email: "majd.h@mashbak.test", phone: "+972500000105", headline: "DevOps Engineer",
      company: "Cisco", sector: "Software", years_experience: 6, status: "approved", created_at: ago(6), reviewed_at: ago(5),
      referral_source: "co_impact", locale: "en", review_note: "Strong infrastructure background.",
      motivation: "I want to meet people who moved from DevOps into platform leadership." },
  ];
}

function contactMessages() {
  return [
    { id: id("msg1"), name: "Dana Levi", email: "dana.levi@mashbak.test", phone: null, subject: "Partnership", replied_at: null, created_at: ago(2),
      locale: "en", message: "We'd love to host one of your HighTech Club meetups at our Haifa office." },
    { id: id("msg2"), name: "رامي سليمان", email: "rami.s@mashbak.test", phone: "+972500000106", subject: "الانضمام إلى برنامج الإرشاد",
      replied_at: ago(3), created_at: ago(4), locale: "ar", message: "هل يمكن الانضمام إلى برنامج الإرشاد قبل قبول طلب العضوية؟" },
  ];
}

/** Delivery log rows (sent, simulated, failed) so the admin notifications page has content on staging. */
function messageLog() {
  const t = templatesJson as Record<string, { subject: Record<string, string> }>;
  const mail = (key: string, n: string, to: string, status: string, locale: string, days: number, extra: Record<string, unknown> = {}) => ({
    id: id(`log${n}`), channel: "email", provider: status === "simulated" ? "simulated" : "graph", template: key, recipient: to, member_id: null,
    status, attempts: status === "simulated" ? 0 : 1, error: null, subject: t[key].subject[locale], body: null, locale,
    created_at: ago(days), sent_at: status === "sent" ? ago(days) : null, ...extra,
  });
  return [
    mail("application_received", "1", "ahmad.z@mashbak.test", "simulated", "ar", 1),
    mail("admin_new_application", "2", "admins@mashbak.test", "simulated", "ar", 1),
    mail("application_approved", "3", "majd.h@mashbak.test", "sent", "en", 5),
    mail("contact_received", "4", "dana.levi@mashbak.test", "sent", "en", 2),
    mail("application_rejected", "5", "khaled.m@mashbak.test", "failed", "ar", 8, { attempts: 3, error: "graph sendMail 503: Service Unavailable" }),
    { id: id("log6"), channel: "whatsapp", provider: "simulated", template: "application_received", recipient: "+972500000101", member_id: null,
      status: "simulated", attempts: 0, error: null, subject: null, body: `مشبك: ${t.application_received.subject.ar}`, locale: "ar",
      created_at: ago(1), sent_at: null },
    // M5 (docs/plans/M5.md task B4): WhatsApp and SMS rows in every state the delivery log shows. Fictional numbers only.
    ...whatsappLog(t),
  ];
}

function whatsappLog(t: Record<string, { subject: Record<string, string> }>) {
  const wa = (n: string, key: string, to: string, member: string, status: string, days: number, params: string[], extra: Record<string, unknown> = {}) => ({
    id: id(`log${n}`), channel: "whatsapp", provider: status === "simulated" ? "simulated" : "meta", template: key, recipient: to, member_id: id(member),
    status, attempts: status === "simulated" ? 0 : 1, error: null, subject: null, body: `مشبك: ${t[key].subject.ar}`, locale: "ar",
    payload: { name: `mashbak_${key}`, lang: "ar", params }, created_at: ago(days), sent_at: status === "sent" ? ago(days) : null, ...extra,
  });
  return [
    wa("7", "connection_request", "+972500000005", "u-yousef", "simulated", 1, ["يوسف نصّار", "سامر عودة"]),
    wa("8", "connection_accepted", "+972500000005", "u-yousef", "sent", 3, ["يوسف نصّار", "لينا منصور"], {
      provider_message_id: "wamid.demo-log8", delivery_status: "read", delivery_at: ago(2.9),
    }),
    wa("9", "event_registered", "+972500000003", "u-lina", "sent", 4, ["لينا منصور", "Referrals webinar", "Thursday 18:00"], {
      provider_message_id: "wamid.demo-log9", delivery_status: "delivered", delivery_at: ago(3.9),
    }),
    wa("10", "event_reminder", "+972500000004", "u-maya", "sent", 6, ["مايا سالم", "CV clinic", "Tomorrow"], {
      provider_message_id: "wamid.demo-log10", delivery_status: "failed", delivery_at: ago(5.9),
      delivery_error: "131026: Message undeliverable",
    }),
    wa("11", "job_application", "+972500000001", "u-omar", "failed", 2, ["عمر خطيب", "يوسف نصّار", "Engineering Manager"], {
      attempts: 1, error: "meta 131051: Unsupported message type",
    }),
    { id: id("log12"), channel: "sms", provider: "simulated", template: "event_reminder", recipient: "+972500000003", member_id: id("u-lina"),
      status: "simulated", attempts: 0, error: null, subject: null, body: `Mashbak: ${t.event_reminder.subject.en}`, locale: "en",
      payload: null, created_at: ago(1), sent_at: null },
  ];
}

function asks() {
  const open = { status: "open", closed_at: null };
  return [
    { id: id("ask1"), member_id: id("u-rana"), kind: "ask", title: "أبحث عن شخص انتقل من QA إلى Product",
      body: "أفكر بالانتقال للمنتج بعد 9 سنوات في الجودة. أحب أسمع من شخص عمل هذه الخطوة: ماذا تعلّمت وكيف قدّمت نفسك؟",
      tags: ["Product", "تغيير مسار"], created_at: ago(1), ...open },
    { id: id("ask2"), member_id: id("u-omar"), kind: "offer", title: "مقابلات تجريبية لمدراء هندسة جدد",
      body: "أخصص ساعتين كل أسبوعين لمقابلات تجريبية لأول دور إداري في الهندسة. اكتب لي عن الدور الذي تتقدم إليه.",
      tags: ["Engineering", "Management"], created_at: ago(2), ...open },
    { id: id("ask3"), member_id: id("u-huda"), kind: "ask", title: "هل يعرف أحد شخصًا في قسم المالية في بنك لئومي؟",
      body: "أتقدّم لوظيفة Controller وأحتاج فهم ثقافة الفريق.", tags: ["Finance", "Banking"], created_at: ago(3), ...open },
    { id: id("ask4"), member_id: id("u-dana"), kind: "offer", title: "مراجعة CV وملف LinkedIn",
      body: "أنا مجنّدة في Intel. أراجع 3 سير ذاتية كل أسبوع وأعطي ملاحظات صريحة.", tags: ["CV", "LinkedIn"], created_at: ago(4), ...open },
    // M4 (docs/plans/M4.md task B4): one of Yousef's own posts with two replies, and a closed offer.
    { id: id("ask5"), member_id: id("u-yousef"), kind: "ask", title: "نصائح للتحضير لمقابلة System Design",
      body: "عندي مقابلة System Design الأسبوع القادم. ما المصادر أو التمارين التي ساعدتكم أكثر؟", tags: ["Engineering", "مقابلات"],
      created_at: ago(2), ...open },
    { id: id("ask6"), member_id: id("u-maya"), kind: "offer", title: "جلسة إرشاد حول التفاوض على الراتب",
      body: "أقدّم جلسة واحدة شهريًا حول التفاوض على العرض الأول.", tags: ["Career", "Salary"], created_at: ago(20),
      status: "closed", closed_at: ago(6) },
  ];
}

function askReplies() {
  return [
    { id: id("reply1"), ask_id: id("ask1"), member_id: id("u-yousef"),
      message: "عملت مع فريق Product لسنتين وأنا في الهندسة. يسعدني أن أشارك ما تعلّمته عن الانتقال، راسليني.", created_at: ago(0.5) },
    { id: id("reply2"), ask_id: id("ask5"), member_id: id("u-lina"),
      message: "تدرّب على تصميم خدمة كاملة بصوت مرتفع خلال 45 دقيقة، وابدأ دائمًا بالمتطلبات قبل الرسم.", created_at: ago(1.5) },
    { id: id("reply3"), ask_id: id("ask5"), member_id: id("u-omar"),
      message: "أستطيع إجراء مقابلة تجريبية معك يوم الخميس إذا كان ذلك مناسبًا.", created_at: ago(1) },
  ];
}

function broadcasts() {
  const title = "لقاء المجتمع الشهري";
  const body = "نلتقي يوم الخميس القادم في حيفا. التسجيل مفتوح الآن في صفحة الفعاليات.";
  return [
    { id: id("bc1"), title: { ar: title, en: title, he: title }, body: { ar: body, en: body, he: body }, channels: ["inapp", "email"],
      audience: "all", recipients: 17, link: "/app/events", status: "enqueued", enqueued: 17, created_by: id("u-nabil"),
      created_at: ago(9), enqueued_at: ago(9) },
  ];
}

async function insertJson(c: Db, table: string, columns: string, rows: unknown[]): Promise<number> {
  // jsonb_populate_recordset fills the listed columns from the JSON keys, with the table's own types.
  const sql = `insert into ${table} (${columns}) select ${columns} from jsonb_populate_recordset(null::${table}, $1::jsonb) on conflict do nothing`;
  return (await c.query(sql, [JSON.stringify(rows)])).rowCount ?? 0;
}

/** Inserts the missing demo rows and returns the number of rows inserted per table. */
export async function seedDemo(c: Db): Promise<Record<string, number>> {
  if (process.env.APP_ENV === "production") throw new Error("seed demo refused: APP_ENV is production");
  const counts: Record<string, number> = { users: 0, profiles: 0 };

  // People: the users row fires handle_new_user (a pending, empty profile); new users then get the demo profile.
  for (const p of PEOPLE) {
    const created = ago(p.days ?? 200);
    const user = await c.query("insert into users (id, email, created_at) values ($1, $2, $3) on conflict do nothing", [id(p.key), p.email, created]);
    if (!user.rowCount) continue;
    counts.users++;
    const profile = await c.query(
      `update profiles set role = $2, status = 'active', full_name_ar = $3, full_name_en = $4, phone = $5, avatar_url = $6,
              headline = $7, company = $8, sector = $9, city = $10, years_experience = $11, bio = $12, career_goals = $13,
              interests = $14, open_to_mentoring = $15, help_offers = $16, open_to_referrals = true, open_to_chats = true,
              created_at = $17, updated_at = $17, onboarded_at = $17, tour_done_at = $17, linkedin_url = $18
        where id = $1`,
      [id(p.key), p.role ?? "member", p.ar, p.en, p.phone ?? null, p.avatar ? `/media/members/${p.avatar}` : null, p.headline, p.company,
        p.sector, p.city, p.years, p.bio ?? null, p.goals ?? [], p.interests ?? [], p.mentor ?? false, p.helps ?? [], created, demoLinkedIn(p)],
    );
    counts.profiles += profile.rowCount ?? 0;
  }

  // Fuller demo profiles (12 Nov 2026: staging profiles looked empty, unlike real ones, where LinkedIn comes from the
  // application). Demo members created by an earlier seed get the missing parts; whatever they already hold is kept.
  for (const p of PEOPLE) {
    await c.query(
      `update profiles set linkedin_url = coalesce(nullif(linkedin_url, ''), $2),
              bio = case when coalesce(length(bio), 0) < 60 then coalesce($3, bio) else bio end,
              career_goals = case when cardinality(career_goals) = 0 then $4 else career_goals end,
              interests = case when cardinality(interests) = 0 then $5 else interests end,
              help_offers = case when cardinality(help_offers) = 0 then $6 else help_offers end
        where id = $1`,
      [id(p.key), demoLinkedIn(p), p.bio ?? null, p.goals ?? [], p.interests ?? [], p.helps ?? []]);
  }

  counts.company_follows =
    (await c.query("insert into company_follows (member_id, company_id) select $1, id from companies where slug = any($2) on conflict do nothing", [
      DEMO_MEMBER_ID,
      ["nvidia", "amdocs"],
    ])).rowCount ?? 0;

  // Demo members' gender (for the default avatars, 11 Nov 2026); set only where it is still empty.
  const women = ["u-lina", "u-rana", "u-maya", "u-huda", "u-reem", "u-sana", "u-dana"];
  await c.query(
    `update profiles set gender = case when id = any($2::uuid[]) then 'female' else 'male' end where id = any($1::uuid[]) and gender is null`,
    [PEOPLE.map((p) => id(p.key)), women.map(id)]);
  counts.events = await insertJson(c, "events",
    "id, title, description, cover_url, location, is_online, online_url, starts_at, ends_at, capacity, status, members_only, created_at", events());
  // Demo events that already exist (staging) get their cover photo too; an admin's own cover is never replaced.
  await c.query(
    `update events e set cover_url = x.cover_url from jsonb_populate_recordset(null::events, $1::jsonb) x
      where e.id = x.id and e.cover_url is null and x.cover_url is not null`, [JSON.stringify(events())]);
  counts.registrations = await insertJson(c, "registrations", "id, event_id, member_id, status, checkin_code, checked_in_at, created_at", registrations());
  // Company links come from the jobs_link_company trigger (company text), like the reference demo store.
  counts.jobs = await insertJson(c, "jobs",
    "id, title, company, city, location, job_type, work_mode, is_managerial, description, requirements, apply_url, external_url, source, posted_by, is_open, expires_at, created_at",
    jobs());

  // Requests carry no SQL notification triggers since 0003 (docs/plans/M3.md decision 8): the demo notifications below
  // stand in for what the hooks would have sent.
  counts.referral_requests = await insertJson(c, "referral_requests", "id, job_id, requester_id, insider_id, message, status, insider_note, responded_at, outcome, outcome_at, created_at", referrals());
  counts.connections = await insertJson(c, "connections", "id, requester_id, recipient_id, message, status, responded_at, created_at", connections());

  // Databases seeded before M3: demo tickets get hex codes, and demo notifications with pre-M3 kinds are replaced.
  for (const r of registrations()) {
    await c.query("update registrations set checkin_code = $2 where id = $1 and checkin_code like 'demo-%'", [r.id, r.checkin_code]);
  }
  const notes = notifications();
  await c.query("delete from notifications where id = any($1::uuid[]) and kind <> all($2::text[])", [notes.map((x) => x.id), Object.keys(templatesJson)]);
  counts.notifications = await insertJson(c, "notifications", "id, member_id, kind, title, body, link, read_at, created_at", notes);
  counts.applications = await insertJson(c, "applications",
    "id, full_name, email, phone, city, headline, company, sector, years_experience, linkedin_url, motivation, referral_source, age_confirmed, date_of_birth, gender, academic_title, is_manager, mentoring_participated, locale, whatsapp_opt_in, status, reviewed_at, review_note, reject_reason, created_at",
    applications().map((a) => ({ whatsapp_opt_in: true, reject_reason: null, ...a })));
  counts.contact_messages = await insertJson(c, "contact_messages", "id, name, email, phone, subject, message, locale, replied_at, created_at", contactMessages());
  counts.message_log = await insertJson(c, "message_log",
    "id, channel, provider, template, recipient, member_id, status, attempts, error, subject, body, locale, created_at, sent_at, " +
      "payload, provider_message_id, delivery_status, delivery_at, delivery_error", messageLog());
  // M5 (task B4): Lina's phone verified by simulation (Yousef keeps an unverified phone with WhatsApp on). Only while
  // her demo phone is unchanged and unverified, so a rerun changes nothing.
  counts.phone_verified =
    (await c.query(
      `update profiles set phone_verified_at = $2, phone_verified_via = 'simulated'
        where id = $1 and phone = '+972500000003' and phone_verified_at is null and phone_verified_via is null`,
      [id("u-lina"), ago(30)],
    )).rowCount ?? 0;
  counts.asks = await insertJson(c, "asks", "id, member_id, kind, title, body, tags, status, closed_at, created_at", asks());
  counts.ask_replies = await insertJson(c, "ask_replies", "id, ask_id, member_id, message, created_at", askReplies());
  counts.broadcasts = await insertJson(c, "broadcasts",
    "id, title, body, channels, audience, recipients, link, status, enqueued, created_by, created_at, enqueued_at", broadcasts());
  return counts;
}
