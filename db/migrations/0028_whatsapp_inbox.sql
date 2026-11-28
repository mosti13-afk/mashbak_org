-- WhatsApp inbox (Mostafa, 16 Nov 2026, PLAN D83: "if someone replies to me or reacts to a message, can I see that and
-- reply ... let's build it in the website, and we keep these conversations"). The number +972 50 441 1004 is on the
-- Cloud API, so no phone app shows its replies; the webhook now keeps every incoming message and reaction here, and
-- the admin's replies too. Template sends stay in message_log; the inbox shows both. Admins only read it, only the
-- server writes it. Kept until an admin deletes them (no automatic expiry yet).
create table if not exists public.wa_messages (
  id uuid primary key default gen_random_uuid(),
  wamid text unique check (char_length(wamid) <= 256),
  phone text not null check (phone ~ '^\+[0-9]{8,15}$'),
  direction text not null check (direction in ('in', 'out')),
  kind text not null default 'text' check (kind in ('text', 'reaction', 'image', 'audio', 'video', 'document', 'sticker', 'location', 'contacts', 'button', 'interactive', 'other')),
  body text check (char_length(body) <= 4096),
  reaction_to text check (char_length(reaction_to) <= 256),
  contact_name text check (char_length(contact_name) <= 120),
  member_id uuid references public.profiles (id) on delete set null,
  sent_by uuid references public.profiles (id) on delete set null,
  status text check (status in ('sent', 'delivered', 'read', 'failed', 'simulated')),
  error text check (char_length(error) <= 300),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists wa_messages_phone_idx on public.wa_messages (phone, created_at desc);
create index if not exists wa_messages_unread_idx on public.wa_messages (phone) where direction = 'in' and read_at is null;
alter table public.wa_messages enable row level security;
drop policy if exists "wa messages admin" on public.wa_messages;
create policy "wa messages admin" on public.wa_messages for select using (public.is_admin());
revoke insert, update, delete, truncate on public.wa_messages from mashbak_app;
