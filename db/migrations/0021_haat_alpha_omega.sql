-- Two companies Mostafa asked for on 15 Nov 2026 (PLAN D67): HAAT with its careers page, and Alpha Omega.
-- Alpha Omega is new and comes from the content seed. HAAT Delivery is already in the list (0020, without a website):
-- this file gives the existing row its website (the company's icon is fetched from it), its careers page and the
-- short names members search by. Values an admin already set are kept.
update public.companies
   set website = coalesce(website, 'https://haat.delivery'),
       careers_url = coalesce(careers_url, 'https://careers.haat.delivery/'),
       aliases = (select array(select distinct a from unnest(aliases || array['haat', 'haat.delivery']) as a))
 where slug = 'haat-delivery';
