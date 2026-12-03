-- PLAN D116 (UI-34): four Egyptian cities came with the reference database of the handoff (cairo, alexandria, giza,
-- mansoura), switched off, and still showed in the admin Dropdowns list. Nobody in Israel picks them; the content seed
-- no longer has them, and this removes them where they were seeded. Only the switched-off rows go: a city an admin
-- turned on stays.
delete from dropdown_options where type = 'CITY' and key in ('cairo', 'alexandria', 'giza', 'mansoura') and not is_active;
