-- Contact messages: spam (Mostafa, 14 Nov 2026: "many message requests in the admin panel, the same name all the
-- time, different emails. Mark them all as spam"). PLAN D63.
--   spam_at:   set when an admin marks the message, or when it is filed on arrival. A spam message is out of the
--              inbox and out of the unanswered count; it stays in the Spam list until an admin deletes it.
--   spam_auto: true when the form filed it on arrival, because the sender's name was already marked as spam three
--              times in the last 180 days. No automatic reply and no alert to the admins go out for such a message.
alter table public.contact_messages
  add column spam_at timestamptz,
  add column spam_auto boolean not null default false;
-- The name as it is compared: trimmed, one space between words, lower case.
create index contact_messages_spam_name_idx on public.contact_messages (lower(regexp_replace(btrim(name), '\s+', ' ', 'g'))) where spam_at is not null;
