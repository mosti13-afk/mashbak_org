import "server-only";
import type { Locale } from "@/i18n/config";
import type { AiUsage } from "./budget";
import { ABOUT_LEAD } from "@/lib/drafts";
import type { AssistantContext } from "./prompt";

// Fake AI driver (AI_FAKE=1 in test and local only; docs/plans/M5.md decision 10). A deterministic reply in the request
// locale that links one allowed member (the first in the directory) and one made-up member id, streamed in 5 chunks 40 ms
// apart, so the link filter and the streaming UI are exercised without a model (e2e flow 10, CL-13). It also carries a
// drafted message in « », so the "Send to <name>" button under an answer is exercised too.

/** A member id that never exists: its link must reach the member as plain text. */
export const FAKE_UNKNOWN_ID = "00000000-0000-4000-8000-000000000000";

const REPLY: Record<Locale, (known: string, unknown: string) => string> = {
  ar: (k, u) => `هذا رد تجريبي من مشبكني (وضع الاختبار).\n\n- [عضو مقترح](${k})\n- [عضو غير موجود](${u})\n\nرسالة مقترحة:\n\n«مرحبًا، أودّ التعرّف على مسارك المهني وسماع نصيحتك. هل يناسبك حديث قصير من 20 دقيقة؟»\n\nيمكنك متابعة المحادثة بسؤال آخر.`,
  en: (k, u) => `This is a test reply from Mashbakni (fake mode).\n\n- [Suggested member](${k})\n- [Unknown member](${u})\n\nA suggested message:\n\n«Hello, I would like to hear about your career path and your advice. Would a short 20-minute chat suit you?»\n\nYou can continue with another question.`,
  he: (k, u) => `זו תשובת בדיקה ממשבקני (מצב בדיקה).\n\n- [פרופיל מוצע](${k})\n- [פרופיל שלא קיים](${u})\n\nהודעה מוצעת:\n\n«שלום, אשמח לשמוע על המסלול המקצועי שלך ולקבל עצה. האם מתאימה לך שיחה קצרה של 20 דקות?»\n\nאפשר להמשיך בשאלה נוספת.`,
};

/** A fake suggested About me (PLAN D95), introduced as the prompt asks, so "Save to my profile" is exercised too. */
const ABOUT: Record<Locale, string> = {
  ar: `${ABOUT_LEAD.ar}:\n\n«أعمل في تحليل البيانات وأساعد الفرق على اتخاذ قرارات أوضح. يسعدني الحديث مع من يبدأ طريقه في المجال.»`,
  en: `${ABOUT_LEAD.en}:\n\n«I work in data analysis and help teams make clearer decisions. Happy to talk with people starting out in the field.»`,
  he: `${ABOUT_LEAD.he}:\n\n«העבודה שלי היא ניתוח נתונים וסיוע לצוותים בקבלת החלטות ברורות יותר. אשמח לדבר עם מי שמתחילים בתחום.»`,
};

/** The full fake reply (before the link filter). `about`: the member asked for an About me. */
export function fakeReply(ctx: AssistantContext, locale: Locale, o: { about?: boolean } = {}): string {
  if (o.about) return ABOUT[locale];
  const known = [...ctx.allowedLinks].find((l) => l.includes("/members/")) ?? `/${locale}/app/asks`;
  return REPLY[locale](known, `/${locale}/app/members/${FAKE_UNKNOWN_ID}`);
}

export async function* fakeChatStream(ctx: AssistantContext, locale: Locale, o: { about?: boolean } = {}): AsyncIterable<string> {
  const text = [...fakeReply(ctx, locale, o)];
  const size = Math.ceil(text.length / 5);
  for (let i = 0; i < 5; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 40));
    const part = text.slice(i * size, (i + 1) * size).join("");
    if (part) yield part;
  }
}

export const FAKE_USAGE: AiUsage = { input_tokens: 1200, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
