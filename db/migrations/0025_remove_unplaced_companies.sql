-- Companies nobody could place are removed from the directory (Mostafa, 15 Nov 2026: "if you cannot find the name or a
-- company website and career page about those companies, maybe better to remove them than have like some spam
-- companies ... if a member is working currently in that company, keep it"; PLAN D73). The list of 14 Nov (D65) added
-- 343 companies from the old member list; 171 had no website. Mostafa read the proposal on 15 Nov: 126 are removed
-- (small firms, sole practices, new startups, names shared by several companies, and 18 community initiatives he
-- chose), 44 stay, and "כאן ערב" becomes another name of KAN.
--
-- A company on the list stays when it has gained a website, is a Co-Impact partner, has a member whose profile names
-- it (by link or by the text the member typed), or has a job. Followers of a removed company lose that follow
-- (company_follows cascades). Running the file twice changes nothing.

-- 1. "כאן ערב" is KAN: its names become aliases of KAN, its members and jobs move to KAN, the row goes.
update public.companies k set aliases = (select array_agg(distinct a) from unnest(k.aliases || array['כאן ערב', 'kan arab', 'makan', 'مكان']) a)
 where k.slug = 'kan';
update public.profiles p set company_id = k.id from public.companies k, public.companies o
 where k.slug = 'kan' and o.slug = 'kan-erev' and p.company_id = o.id;
update public.jobs j set company_id = k.id from public.companies k, public.companies o
 where k.slug = 'kan' and o.slug = 'kan-erev' and j.company_id = o.id;
delete from public.companies o where o.slug = 'kan-erev' and exists (select 1 from public.companies k where k.slug = 'kan');

-- 2. The 126 companies
delete from public.companies c
 where c.slug in (
  'aburumi-architects', 'act-conflict-resolution', 'actionai', 'agenticraft', 'agio', 'aida',
  'aladdin-clinics', 'alpa-cosmetics', 'amaken-placemaking', 'ami-metom', 'appscom', 'arab-ai-collective',
  'arbex', 'barcode-engineering', 'bellboy-robotics', 'ben-maimon-health', 'bma-cpa', 'bonei-america',
  'bst-construction', 'btslm', 'buzzztech', 'carbonade', 'career-spark', 'civix',
  'coordinate', 'cybergain', 'dakwar-law', 'delhom-motors', 'dor-pharmaceutica', 'dr-saif-law',
  'dropx-delivery', 'ebn-alard', 'ehab-eliemi-cpa', 'el-sayed-house', 'elgarissy', 'elixie',
  'elrazi-rehabilitation-center', 'emtz-shemesh', 'fever', 'finjan', 'forbit', 'format-line',
  'forsatech', 'ftn-design-studio', 'fursa', 'hakawati-of-jaffa', 'iargento', 'ibtikar-basecamp',
  'israel-industry-4-0', 'isus-ip', 'it-lab', 'itellu', 'jard', 'jerusalem-hi-tech-forum',
  'jerusalem-high-tech-foundry', 'jinnovate', 'kanaan-agency', 'kwikcar', 'land-management', 'ldm',
  'leader-engineering', 'lighthouse', 'loop', 'lotem', 'm-dbooks', 'm-group',
  'magellan', 'malak-hakroush-atelier', 'manbat', 'mary-medical', 'mawj-education', 'maximize',
  'mazzawi-advertising', 'md9', 'medcourt', 'meetup-stars', 'mns-consulting', 'ms-aluminium',
  'nas-law', 'nas-radio', 'newtech-academy', 'nextage', 'nivin-agbaria-law', 'nmo-legal',
  'no-camp', 'north-high-tech-park', 'openvalley', 'panda-advertising', 'pascario', 'perspectiva',
  'prima-react4med', 'pushub', 'r-metal', 'recruitx', 'rmrkblty', 'rys',
  'sala-delivery', 'samana', 'sami-najami-engineering', 'sarhan-maor', 'schneorson-diab', 'science-club',
  'seert', 'sewar-kharman', 'shekel-and-co', 'shift-ahl', 'shilian-engineering', 'smd-engineers',
  'somou', 'speak-up', 'stylek', 'supertravelai', 'switch', 'talmizi',
  'techind', 'techlinic', 'techub', 'tindo', 'tripledeep', 'urbanics',
  'vitameals', 'voltix-global', 'wojood-studio', 'xtra', 'yara-digital-strategy', 'zaffic')
   and c.website is null and c.careers_url is null and not c.is_partner
   and not exists (select 1 from public.profiles p
                    where p.company_id = c.id or lower(btrim(p.company)) = lower(c.name) or lower(btrim(p.company)) = any (c.aliases))
   and not exists (select 1 from public.jobs j where j.company_id = c.id);
