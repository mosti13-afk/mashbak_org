-- WhatsApp opt-outs of any number (review 16 Nov 2026, SEC-01 / BUG-03, PLAN D87). An opt-out word turned WhatsApp off
-- only for a member whose phone matched; a number on a pasted list (no member) was never recorded, so the next
-- campaign reached it again, and a member who opted out still got pasted-list sends. Every opt-out is now kept here by
-- number; the outbox skips pasted-list rows for these numbers. A member who turns WhatsApp back on in their account
-- removes their own number. Only the server reads and writes it.
create table if not exists public.wa_optouts (
  phone text primary key check (phone ~ '^\+[0-9]{8,15}$'),
  created_at timestamptz not null default now()
);
alter table public.wa_optouts enable row level security;
revoke all on public.wa_optouts from mashbak_app;
