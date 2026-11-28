-- Landing page hero faces (Mohammad, 13 Nov 2026): his photo opens the first round of rotating faces.
-- Prepends once, so a re-run or an admin who later moves it keeps their order; the admin settings editor can still remove it.
update public.site_settings
   set value = jsonb_set(value, '{statsAvatars}',
                 '["/media/members/mohammad-sleiman.jpg"]'::jsonb || coalesce(value -> 'statsAvatars', '[]'::jsonb)),
       updated_at = now()
 where key = 'HERO_SECTION'
   and not coalesce(value -> 'statsAvatars', '[]'::jsonb) ? '/media/members/mohammad-sleiman.jpg';
