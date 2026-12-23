-- FAQ reply time (Mustafa, 23 Dec 2026): the live FAQ promised an answer "within one working day" in one place and
-- "5-7 business days" in the next. The application form says 5 to 7 working days, so both answers now say the same.
-- Each statement replaces one fragment where it still stands, so any other admin edit is kept, and running the file
-- twice changes nothing. The content seed already has the right wording.

-- "Is joining automatic after applying?"
update public.faqs set answer = jsonb_set(answer, '{ar}', to_jsonb(replace(answer ->> 'ar', 'يصل الرد عادةً خلال يوم عمل.', 'يصل الرد خلال 5 إلى 7 أيام عمل.')))
 where answer ->> 'ar' like '%يصل الرد عادةً خلال يوم عمل.%';
update public.faqs set answer = jsonb_set(answer, '{en}', to_jsonb(replace(answer ->> 'en', 'You will usually hear back within one working day.', 'You will hear back within 5 to 7 working days.')))
 where answer ->> 'en' like '%You will usually hear back within one working day.%';
update public.faqs set answer = jsonb_set(answer, '{he}', to_jsonb(replace(answer ->> 'he', 'בדרך כלל תתקבל תשובה בתוך יום עבודה.', 'תשובה תתקבל בתוך 5 עד 7 ימי עבודה.')))
 where answer ->> 'he' like '%בדרך כלל תתקבל תשובה בתוך יום עבודה.%';

-- "How will I know the result of my application?"
update public.faqs set answer = jsonb_set(answer, '{ar}', to_jsonb(replace(answer ->> 'ar', 'خلال 5-7 أيام عمل عادةً', 'خلال 5 إلى 7 أيام عمل')))
 where answer ->> 'ar' like '%خلال 5-7 أيام عمل عادةً%';
update public.faqs set answer = jsonb_set(answer, '{en}', to_jsonb(replace(answer ->> 'en', 'usually within 5-7 business days', 'within 5 to 7 working days')))
 where answer ->> 'en' like '%usually within 5-7 business days%';
update public.faqs set answer = jsonb_set(answer, '{he}', to_jsonb(replace(answer ->> 'he', 'בדרך כלל בתוך 5-7 ימים עסקים', 'בתוך 5 עד 7 ימי עבודה')))
 where answer ->> 'he' like '%בדרך כלל בתוך 5-7 ימים עסקים%';
