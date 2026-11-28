-- 0010: product changes of 12 Nov 2026 (Mostafa).
-- (0009 is the WhatsApp inbox, on its own branch; the ledger goes by file name, so the order between the two is free.)

-- 1. Companies associated with weapons are not listed (src/lib/blocked-companies.ts keeps them from coming back).
--    Their jobs and follows go with them (on delete cascade); a member's own profile keeps the employer name as text.
delete from public.companies c
 where c.slug in ('elbit', 'elbit-systems', 'rafael', 'iai', 'israel-aerospace-industries', 'imi-systems', 'iwi',
                  'lockheed-martin', 'raytheon', 'northrop-grumman', 'general-dynamics', 'bae-systems')
    or c.name ~* '\melbit\M|\mrafael advanced\M|\misrael aerospace industries\M|\mimi systems\M|\misrael military industries\M|\misrael weapon industries\M|\mlockheed martin\M|\mraytheon\M|\mnorthrop grumman\M|\mgeneral dynamics\M|\mbae systems\M'
    or coalesce(c.name_he, '') ~ 'אלביט|רפאל מערכות לחימה|התעשייה האווירית|תעש מערכות|התעשייה הצבאית'
    or coalesce(c.name_ar, '') ~ 'إلبيت|الصناعات الجوية الإسرائيلية'
    or coalesce(c.website, '') ~* '(elbitsystems\.com|rafael\.co\.il|iai\.co\.il|imisystems\.com|iwi\.net|lockheedmartin\.com|rtx\.com|raytheon\.com|northropgrumman\.com|baesystems\.com)';
-- Jobs members shared for those companies without a company page
update public.jobs set is_open = false
 where is_open and company_id is null
   and company ~* '\melbit\M|\mrafael advanced\M|\misrael aerospace industries\M|\mimi systems\M|\misrael weapon industries\M|\mlockheed martin\M|\mraytheon\M|\mnorthrop grumman\M|\mgeneral dynamics\M|\mbae systems\M';

-- 2. Career pages import jobs in Israel only: the "all locations" setting is gone.
update public.companies set location_filter = 'israel' where location_filter <> 'israel';

-- 3. Onboarding is a pop-up that is answered, not skipped: members who pressed "Later" without answering anything
--    see it once more.
update public.profiles set onboarded_at = null
 where onboarded_at is not null and status = 'active'
   and cardinality(career_goals) = 0 and cardinality(help_offers) = 0 and cardinality(coalesce(current_interests, '{}')) = 0;
