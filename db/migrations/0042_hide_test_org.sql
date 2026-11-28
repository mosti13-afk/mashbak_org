-- Bug 28 Nov 2026 (Mustafa): the join form showed the test organisation "zz_test_org", imported from the old site.
-- Deleting it in Admin did not last, because every deploy reseeds missing default content and the seed carried it.
-- The seed no longer has it; this switches off the copy already in a database. Switched off, not deleted, so any
-- application that chose it keeps its value and the reseed (on conflict do nothing) cannot bring it back. Idempotent.
update public.dropdown_options
set is_active = false
where type = 'ORGANIZATION' and key = 'zz_test_org';
