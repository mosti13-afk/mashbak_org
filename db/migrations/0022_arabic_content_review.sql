-- Arabic content review (Mostafa, 15 Nov 2026: "do all the recommendations"; PLAN D68). The screen texts and the emails
-- are in the code. This file brings the texts that live in the database in line with them: the FAQ answers, one
-- program text and the About sections that came from the content seed (the seed only inserts what is missing), and
-- two onboarding answers that members' profiles store as text.
-- Every statement replaces one seeded fragment where it still stands, so a text an admin rewrote is left as it is,
-- and running the file twice changes nothing.

-- 1. FAQ answers
update public.faqs set answer = jsonb_set(answer, '{ar}', to_jsonb(replace(answer ->> 'ar', 'بهدف بناء علاقات ذات قيمة، التعلّم، والوصول إلى فرص مهنية ومواقع قيادية.', 'ليبنوا علاقات مهنية حقيقية، ويتعلّموا، ويصلوا إلى فرص مهنية ومواقع قيادية.')))
 where position('بهدف بناء علاقات ذات قيمة، التعلّم، والوصول إلى فرص مهنية ومواقع قيادية.' in answer ->> 'ar') > 0;
update public.faqs set answer = jsonb_set(answer, '{ar}', to_jsonb(replace(answer ->> 'ar', 'من مستويات متوسطة إلى متقدمة، من تخصصات وصناعات مختلفة.', 'من أصحاب الخبرة المتوسطة والمتقدمة، من مختلف التخصصات والمجالات.')))
 where position('من مستويات متوسطة إلى متقدمة، من تخصصات وصناعات مختلفة.' in answer ->> 'ar') > 0;
update public.faqs set answer = jsonb_set(answer, '{ar}', to_jsonb(replace(answer ->> 'ar', 'من خلال زر «قدّم طلب انضمام».', 'بالزر «تقديم طلب انضمام».')))
 where position('من خلال زر «قدّم طلب انضمام».' in answer ->> 'ar') > 0;
update public.faqs set answer = jsonb_set(answer, '{ar}', to_jsonb(replace(answer ->> 'ar', 'لا. تتم مراجعة الطلبات لضمان الملاءمة مع طبيعة المجتمع وأهدافه.', 'لا. يراجع فريق مشبك كل طلب قبل القبول، حفاظًا على طبيعة المجتمع وأهدافه.')))
 where position('لا. تتم مراجعة الطلبات لضمان الملاءمة مع طبيعة المجتمع وأهدافه.' in answer ->> 'ar') > 0;
update public.faqs set answer = jsonb_set(answer, '{ar}', to_jsonb(replace(answer ->> 'ar', 'القبول في مشبك يتم بناءً على الملاءمة المهنية', 'القبول بحسب الملاءمة المهنية')))
 where position('القبول في مشبك يتم بناءً على الملاءمة المهنية' in answer ->> 'ar') > 0;
-- "How will I know the result?": the answer now says when and how, in the three languages, as the home page does
update public.faqs set answer = jsonb_set(answer, '{ar}', to_jsonb('نبلغك بالنتيجة خلال 5 إلى 7 أيام عمل عبر البريد الإلكتروني وواتساب، وعند القبول يصلك رابط الدخول إلى مشبك.'::text))
 where answer ->> 'ar' = 'سنتواصل معك بعد مراجعة الطلب، وفي حال القبول يصلك رابط الدخول إلى التطبيق.';
update public.faqs set answer = jsonb_set(answer, '{en}', to_jsonb('We tell you the result within 5 to 7 working days, by email and WhatsApp. If accepted, you receive a link to sign in to Mashbak.'::text))
 where answer ->> 'en' = 'We will contact you after reviewing your application. If accepted, you will receive a link to sign in to the app.';
update public.faqs set answer = jsonb_set(answer, '{he}', to_jsonb('נעדכן אותך בתוצאה בתוך 5 עד 7 ימי עבודה, במייל ובוואטסאפ. אם הבקשה תתקבל, יישלח אליך קישור לכניסה למשבק.'::text))
 where answer ->> 'he' = 'ניצור איתך קשר לאחר בדיקת הבקשה. אם תתקבל/י, יישלח אליך קישור לכניסה לאפליקציה.';

-- 2. The mentoring program text
update public.programs set body = jsonb_set(body, '{ar}', to_jsonb(replace(body ->> 'ar', 'للمرافقة الشخصية على مستوى العين', 'للمرافقة الشخصية من موقع الندّ للندّ')))
 where position('للمرافقة الشخصية على مستوى العين' in body ->> 'ar') > 0;

-- 3. The About sections (site settings)
update public.site_settings set value = replace(value::text, 'أكثر من 500 مهنيًا ومهنية عربًا', 'أكثر من 500 مهني ومهنية عرب')::jsonb
 where position('أكثر من 500 مهنيًا ومهنية عربًا' in value::text) > 0;
update public.site_settings set value = replace(value::text, 'من مجالات وصناعات مختلفة', 'من مجالات مختلفة')::jsonb
 where position('من مجالات وصناعات مختلفة' in value::text) > 0;
update public.site_settings set value = replace(value::text, 'مختلفاً', 'مختلفًا')::jsonb
 where position('مختلفاً' in value::text) > 0;
update public.site_settings set value = replace(value::text, 'مجتمع حصري', 'مجتمع مختار')::jsonb
 where position('مجتمع حصري' in value::text) > 0;
update public.site_settings set value = replace(value::text, 'قدّم طلب انضمام', 'تقديم طلب انضمام')::jsonb
 where position('قدّم طلب انضمام' in value::text) > 0;
update public.site_settings set value = replace(value::text, 'عضوًا وعضوة', 'عضو وعضوة')::jsonb
 where position('عضوًا وعضوة' in value::text) > 0;

-- 4. Onboarding answers kept as text on the profile: the answer is found again by its text, so the stored text
--    follows the new wording ("دردشة" for the talk between two members; "الشركات التي تهمّني").
update public.profiles set help_offers = array_replace(help_offers, 'محادثة قصيرة عن مجالي', 'دردشة قصيرة عن مجالي')
 where 'محادثة قصيرة عن مجالي' = any(help_offers);
update public.profiles set current_interests = array_replace(current_interests, 'لا أعرف أحدًا في الشركات التي أستهدفها', 'لا أعرف أحدًا في الشركات التي تهمّني')
 where 'لا أعرف أحدًا في الشركات التي أستهدفها' = any(current_interests);
