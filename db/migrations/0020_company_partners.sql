-- Co-Impact partner companies and the companies list (Mostafa, 14 Nov 2026: "a list which has two columns, all the companies
-- that Co-Impact are in partnership with, and all the companies that Mashbak members are part of"). PLAN D65.
--   is_partner: a Co-Impact partner company. Shown as a badge on the company and on its jobs; set by admins only.
-- New companies come from the content seed (insert if missing, with their is_partner). This file brings the rows that
-- already exist in line with the list: the partner mark, the spellings of the list as aliases, and a website for the
-- six companies that had none (the website is what the company's icon is fetched from).
alter table public.companies add column is_partner boolean not null default false;

-- Members add companies (0004): never as a partner.
drop policy "companies add" on public.companies;
create policy "companies add" on public.companies for insert with check (
  public.is_active_member() and created_by = auth.uid()
  and last_synced_at is null and last_sync_status is null and last_sync_count is null and is_partner = false);

update public.companies set is_partner = true where slug in (
  'agmon-tulchinsky', 'amdocs', 'applied-materials', 'bank-hapoalim', 'clal-insurance', 'clalit', 'coca-cola-israel', 'cyberark', 'deloitte', 'discount-bank', 'google', 'herzog-fox-neeman', 'hp', 'icl', 'israel-electric', 'keter', 'kimberly-clark', 'medtronic', 'microsoft', 'migdal', 'netafim', 'osem-nestle', 'salesforce', 'strauss', 'tel-aviv-university', 'teva', 'tnuva', 'union-motors', 'university-of-haifa');

update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['mellanox technologies (nvidia)']) as a)) where slug = 'nvidia';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['intel corporation']) as a)) where slug = 'intel';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['check point software']) as a)) where slug = 'check-point';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['hp scitex']) as a)) where slug = 'hp';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['strauss israel', 'strauss water']) as a)) where slug = 'strauss';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['bank discount']) as a)) where slug = 'discount-bank';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['maccabi health care services']) as a)) where slug = 'maccabi';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['pwc israel']) as a)) where slug = 'pwc';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['kpmg israel']) as a)) where slug = 'kpmg';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['cbc - coca-cola israel']) as a)) where slug = 'coca-cola-israel';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['johnson & johnson medtech']) as a)) where slug = 'johnson-and-johnson';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['harel insurance & finance']) as a)) where slug = 'harel';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['gornitzky gny']) as a)) where slug = 'gornitzky';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['fischer (fbc & co.); formerly fischer behar chen well orion & co']) as a)) where slug = 'fischer-fbc';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['bazan group oil refineries ltd']) as a)) where slug = 'bazan';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['enlight renewable energy ltd (enlt)']) as a)) where slug = 'enlight';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['zim integrated shipping services']) as a)) where slug = 'zim';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['union automotive group']) as a)) where slug = 'union-motors';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['the hebrew university of jerusalem']) as a)) where slug = 'hebrew-university';
update public.companies set aliases = (select array(select distinct a from unnest(aliases || array['רשות המסים בישראל israel tax authority']) as a)) where slug = 'israel-tax-authority';

update public.companies set website = 'https://cocacola.co.il' where slug = 'coca-cola-israel' and website is null;
update public.companies set website = 'https://www.gov.il/he/departments/israel_tax_authority' where slug = 'israel-tax-authority' and website is null;
update public.companies set website = 'https://maoz-il.org' where slug = 'maoz' and website is null;
update public.companies set website = 'https://alfanar.org.il' where slug = 'alfanar' and website is null;
update public.companies set website = 'https://ajeec-nisped.org.il' where slug = 'ajeec-nisped' and website is null;
update public.companies set website = 'https://thejoint.org.il' where slug = 'jdc-tevet' and website is null;
