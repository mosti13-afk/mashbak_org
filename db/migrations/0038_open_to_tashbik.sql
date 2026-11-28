-- PLAN D91 (17 Nov 2026, Mostafa): every member can receive تشبيك requests, "that's the whole purpose of the
-- community". The profile no longer has the switch; a member still declines any single request. Idempotent.
alter table public.profiles alter column open_to_chats set default true;
update public.profiles set open_to_chats = true where open_to_chats is distinct from true;
