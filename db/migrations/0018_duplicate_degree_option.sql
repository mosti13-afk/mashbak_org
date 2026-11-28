-- Bug report (Mostafa, 14 Nov 2026): the join form listed the master's degree twice. The list had the same option under
-- two keys that differ only by a vowel mark, "لقب ثانٍ (ماجستير)" and "لقب ثان (ماجستير)", both active.
-- Keep the first, move the few answers stored under the second to it, and hide the second (the row stays, inactive,
-- so nothing that still points to it loses its label). The content seed only inserts missing rows, so seeded
-- databases need the fix here.
update public.applications set academic_title = 'لقب ثانٍ (ماجستير)' where academic_title = 'لقب ثان (ماجستير)';
update public.profiles set academic_title = 'لقب ثانٍ (ماجستير)' where academic_title = 'لقب ثان (ماجستير)';
update public.dropdown_options set is_active = false where type = 'ACADEMIC_TITLE' and key = 'لقب ثان (ماجستير)' and is_active;
