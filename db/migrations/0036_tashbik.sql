-- PLAN D91 (17 Nov 2026, Mostafa): the 20-minute talk between two members is called «تشبيك» in Arabic instead of
-- «دردشة» (which sounded like chit-chat). The onboarding help option "دردشة قصيرة عن مجالي" became "لقاء تشبيك عن
-- مجالي"; answers saved under the old label are renamed so profiles show the new word. Idempotent.
update public.profiles
   set help_offers = array_replace(help_offers, 'دردشة قصيرة عن مجالي', 'لقاء تشبيك عن مجالي')
 where 'دردشة قصيرة عن مجالي' = any(help_offers);
