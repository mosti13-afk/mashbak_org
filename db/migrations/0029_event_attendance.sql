-- Event attendance (Mostafa, 16 Nov 2026, PLAN D84: "100 people register, but only 50 or 60 come"). WhatsApp templates
-- with buttons ask each registered member to confirm; the button answer lands on the registration: rsvp confirmed or
-- declined (a decline also cancels and offers the seat to the waitlist), the feedback after the event, and the reason
-- for missing it. auto_flow: the confirmation request three days before, the reminder the day before and the messages
-- after the event go out by themselves (off by default, per event).
alter table public.registrations add column if not exists rsvp text check (rsvp in ('confirmed', 'declined'));
alter table public.registrations add column if not exists rsvp_at timestamptz;
alter table public.registrations add column if not exists rsvp_via text check (rsvp_via in ('whatsapp', 'app', 'admin'));
alter table public.registrations add column if not exists feedback text check (feedback in ('great', 'ok', 'improve'));
alter table public.registrations add column if not exists absence_reason text check (absence_reason in ('emergency', 'timing', 'forgot'));
alter table public.events add column if not exists auto_flow boolean not null default false;
