-- PLAN D114 (Mostafa, 2 Dec 2026: "They should be able to sign in through their phone"): an approved applicant who has
-- no account yet may ask for the sign-in code with the number from the join form. Their account is opened only when
-- the code is right, so until then the verification cannot belong to a profile: it belongs to the application's
-- email. Exactly one owner per row; one open verification per applicant, as per member. The rows are removed one day
-- after expiry by the outbox housekeeping, like the others.
alter table public.phone_verifications alter column member_id drop not null;
alter table public.phone_verifications add column if not exists applicant_email citext;
alter table public.phone_verifications drop constraint if exists phone_verifications_owner_check;
alter table public.phone_verifications add constraint phone_verifications_owner_check check ((member_id is null) <> (applicant_email is null));
create unique index if not exists phone_verifications_open_applicant_idx on public.phone_verifications (applicant_email) where closed_at is null and applicant_email is not null;
