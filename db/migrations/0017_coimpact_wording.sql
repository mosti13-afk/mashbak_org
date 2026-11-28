-- Wording (Mostafa, 14 Nov 2026): Mashbak is "مجتمع كو-إمباكت" (the Co-Impact community), not "من كو-إمباكت".
-- The FAQ "How is Mashbak related to Co-Impact?" was seeded with the old Arabic wording; the content seed only inserts
-- rows that are missing, so seeded databases get the fix here. Applied only while the answer is still the seeded one:
-- an admin's own edit is never overwritten.
update public.faqs
   set answer = jsonb_set(answer, '{ar}', to_jsonb('مشبك هو مجتمع كو-إمباكت المهني. كو-إمباكت هي الشراكة لتعزيز العمل في المجتمع العربي، وتعمل منذ 2013 مع شركات القطاع الخاص.'::text))
 where id = '01a19c9f-ae5b-701b-ab46-07d32d8afd0b'::uuid
   and answer ->> 'ar' = 'مشبك هو المجتمع المهني من كو-إمباكت، الشراكة لتعزيز العمل في المجتمع العربي، والتي تعمل منذ 2013 مع شركات القطاع الخاص.';
