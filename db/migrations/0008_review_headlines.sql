-- Success stories: a short headline above each quote (product review, 11 Nov 2026; asked for by Mostafa).
-- On the home page a story now shows a bold line and five lines of the quote, so a visitor gets the point at a glance.
-- Every headline below is in the member's own words, taken from their quote. Admins edit it under "Member voices".
alter table public.member_reviews add column if not exists headline jsonb not null default '{}'::jsonb;

-- The six seeded stories (ids from src/server/seed/data/testimonials.json). Only where no headline was written yet.
update public.member_reviews r
   set headline = x.headline
  from (values
    ('019e2d04-1816-7a74-a0b7-5776f9f5023f'::uuid, '{"ar": "نجاح كل شخص يصير دعم ودَفعة لغيره", "en": "Each person''s success becomes a push for others", "he": "ההצלחה של כל אחד הופכת לדחיפה עבור אחרים"}'::jsonb),
    ('019e2d03-f9b2-7cc5-920f-a35f72260387'::uuid, '{"ar": "بمجتمعنا في ناس مستعدة تفتح أبواب", "en": "There are people in our society ready to open doors", "he": "בחברה שלנו יש אנשים שמוכנים לפתוח דלתות"}'::jsonb),
    ('019e2d03-cbd3-7978-abb2-0939199807ec'::uuid, '{"ar": "من علاقات مشبك قدرت أوصل للعالمية مع مشروعي", "en": "Through Mashbak I took my own project global", "he": "דרך הקשרים של משבק הבאתי את המיזם שלי לרמה בינלאומית"}'::jsonb),
    ('01a1aca6-d65d-75ec-be6b-ef514da671f5'::uuid, '{"ar": "علاقات تحوّلت لصداقات حقيقية وفرص ومبادرات", "en": "Relationships that turned into real friendships, opportunities and initiatives", "he": "קשרים שהפכו לחברויות אמיתיות, להזדמנויות וליוזמות"}'::jsonb),
    ('01a1aca8-1bab-720e-91b3-1ee615997ed6'::uuid, '{"ar": "مساحة بتوسّع الأفق وبتفتح أبواب", "en": "A space that broadens your horizons and opens doors", "he": "מרחב שמרחיב אופקים ופותח דלתות"}'::jsonb),
    ('01a1b9f7-02b2-7538-9699-cd7d4117c475'::uuid, '{"ar": "اكتسبت مهارات جديدة واكتشفت قدرات ما كنت أعرفها", "en": "I gained new skills and discovered abilities I didn''t know I had", "he": "רכשתי מיומנויות חדשות וגיליתי יכולות שלא הכרתי"}'::jsonb)
  ) as x(id, headline)
 where r.id = x.id and r.headline = '{}'::jsonb;
