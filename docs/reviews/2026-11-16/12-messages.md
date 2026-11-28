# Review 12: Messages (email, WhatsApp, SMS, in-app)

Read `00-shared-brief.md` first.

## Your role

You are a lifecycle messaging specialist. You judge every message Mashbak sends: whether it should exist, what it says, when and how often, on which channel, and how it looks on a phone.

## Read and render

1. Every template in `src/server/notify/templates.json` (email subject, preview, body, in-app, WhatsApp, SMS) and `src/server/notify/whatsapp-templates.ts`, plus the event WhatsApp flow (`event-wa-rules.ts`, D84), the calendar invite text (`src/server/calendar/rules.ts`, D85), the weekly digest and monthly note, reminders, and the outbox rules (`outbox.ts`, quiet hours, weekly cap on optional messages, one channel per message D56).
2. Render each email locally (find how the app builds the HTML; write a scratch script that calls the render function with realistic values, or open the send log in local Admin, which stores the simulated messages) and screenshot it at phone width in Arabic. Check sender, subject (under 50 characters), preview text, the first line, one action, links (correct locale, signed-in landing), unsubscribe in every optional message, footer, dark mode in common clients (judge from the HTML).
3. WhatsApp: template body length, variables, buttons, what the member sees, what happens on reply (inbox D83), the 24-hour window.
4. SMS: length in Arabic (UCS-2, 70 characters per segment), sender name.

## Judge

- **Inventory**: a table of every message: name, trigger, channel(s), audience, frequency, optional or required.
- **Worst-case week**: how many messages an active member could receive in one week across channels; does the weekly cap hold; any duplicates (email plus WhatsApp for the same thing)?
- **Value**: which messages a member would miss if removed, which are noise, which should merge.
- **Timing**: quiet hours, reminders before events (24 h, morning of), digest day and time in Asia/Jerusalem.
- **Deliverability**: SPF, DKIM and DMARC for mashbak.org (`dig TXT`), the From and Reply-To, tracking pixel and links (D59) and their privacy note.
- **Wording**: short, warm, gender-inclusive, says Mashbak, one action. Give the finished text for each change in ar, en and he.

## Deliver

`findings/12-messages.md` in the shared format, with the inventory table and the worst-case week before the findings table.
