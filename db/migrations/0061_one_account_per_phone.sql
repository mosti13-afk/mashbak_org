-- PLAN D129 (Mustafa, 29 Dec 2026: "people registering with the same phone number or email, not allow it"). The email was
-- already checked (application_duplicate, 0002 and 0048); the phone was not, so one person could apply twice with two
-- addresses and be accepted twice. Idempotent.

-- One spelling per number, for comparing only: preapproved_phone (0054), plus an Israeli mobile stored without its
-- first 0 ("501234567"), which the join form accepts.
create or replace function public.phone_key(p text) returns text
language sql immutable set search_path = public as $$
  select case when k ~ '^\+5[0-9]{8}$' then '+972' || substr(k, 2) else k end from (select preapproved_phone(p) as k) x
$$;

-- Whether a number already belongs to a member or to an application under review or accepted. Rejected applications do
-- not count, as for the email. Called by the join form in the transaction that stores the application: the lock is held
-- to its end, so two forms sent at once with one number cannot both pass. Says yes or no only, never whose it is.
create or replace function public.application_phone_taken(p_phone text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare k text := phone_key(p_phone);
begin
  if k is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('application_phone:' || k, 0));
  return exists (select 1 from applications where status in ('pending', 'approved') and phone_key(phone) = k)
      or exists (select 1 from profiles where phone_key(phone) = k);
end $$;
revoke execute on function public.application_phone_taken(text) from public;
grant execute on function public.application_phone_taken(text) to mashbak_app;
