-- Hide the test organisation imported from the old site; applicants saw it in the form.
-- Deactivated, not deleted, so any application that referenced it keeps its value.
update public.dropdown_options
set is_active = false
where type = 'ORGANIZATION' and key = 'zz_test_org';
