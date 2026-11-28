-- "Are you open to job offers?" is yes or no (Mostafa, 15 Nov 2026: "without exceptional jobs option"; PLAN D69).
-- Members who had answered "only something exceptional" are open to offers: their answer becomes "yes". The check on
-- the column keeps accepting the old value, so nothing fails if an old page still sends it.
update public.profiles set job_search = 'yes' where job_search = 'maybe';
