-- Corrections to seeded About page content (UI review, 11 Nov 2026).
-- The content seed only inserts a settings key that is missing, so databases seeded earlier need the same fix here.
-- Each update applies only while the value is still the seeded one: an admin's own edit is never overwritten.

-- "Our values": the Arabic word قيمنا was stored in two parts for the old two-colour title ("قيم" + "نا") and the page
-- showed it as "قيم نا". V2 titles have one colour, so the whole word goes in the first part.
update public.site_settings
   set value = jsonb_set(jsonb_set(value, '{primaryColorTitle,ar}', to_jsonb('قيمنا'::text)), '{secondaryColorTitle,ar}', to_jsonb(''::text)),
       updated_at = now()
 where key = 'OUR_VALUES_SECTION'
   and value #>> '{primaryColorTitle,ar}' = 'قيم'
   and value #>> '{secondaryColorTitle,ar}' = 'نا';

-- "What makes Mashbak stand out?": the Hebrew title ended with the Arabic question mark.
update public.site_settings
   set value = jsonb_set(value, '{primaryColorTitle2,he}', to_jsonb('?'::text)),
       updated_at = now()
 where key = 'WHY_MASHBEK_SECTION'
   and value #>> '{primaryColorTitle2,he}' = '؟';
