-- PLAN D115 (Mostafa, 3 Dec 2026: "Build them"): a second application for an email that is already accepted is refused.
-- Before, application_duplicate counted a pending application or an existing profile only, so between the acceptance
-- and the first sign-in anyone could apply again with that email and another phone. If the team accepted it, the
-- account was later built from the newer application (handle_new_user takes the latest approved one by email), and
-- that phone became a way into the member's account (security review of D114). The visitor reads the same answer as
-- for a member: this email is already with us, sign in.
create or replace function public.application_duplicate(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from applications where lower(email) = lower(p_email) and status in ('pending', 'approved'))
      or exists (select 1 from profiles where lower(email) = lower(p_email));
$$;
grant execute on function public.application_duplicate(text) to mashbak_app;
