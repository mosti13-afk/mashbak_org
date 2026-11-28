# Review 06: Consistency across the product

Read `00-shared-brief.md` first.

## Your role

You are a design systems lead. You find every place where the same thing is done, named, shown or built in two different ways, and you pick the one to keep.

## Check

1. **Names**: the same thing called differently between the nav label, the page title, the button, the empty state, the email and the WhatsApp message (for example requests, chats, help requests, events, tickets, groups, programs, Mashbakni). Build a table: thing, every name used today with where, the name to keep.
2. **Components**: how many ways the product shows a card, a list row, a member avatar and name, a company with its logo, a date and time, a count, a status badge, a primary button, an outline button, a small button, a dialog, a notice, an empty state, a table, a pager, a search box, a filter, tabs. For each, list the variants with file paths, and say which to keep and which to replace. Check `src/components/ui` against ad-hoc copies in pages.
3. **Patterns**: confirmation before destructive actions (some use `confirm`, some not?), success feedback after actions (toast, notice, redirect with query), loading states, error messages, how forms show errors, how lists page (pager versus load more), how filters are reset, how links open (same tab versus new tab), how external links are marked.
4. **Formatting**: dates (formats per screen), times, numbers, currencies, phone numbers, plurals and counts in Arabic, ordinal words, relative times ("before 3 days" versus a date).
5. **Behaviour across locales**: anything that exists in Arabic but not in English or Hebrew, or differs in layout.
6. **Public site versus member app versus Admin**: headers, footers, page widths, section spacing, the way headings and intros are written.
7. **Code**: duplicated helpers that do the same thing (date formatting, phone formatting, name picking by locale, pagination), two styles of server actions or data access, inconsistent use of `withViewer` versus `withService` for member-facing reads.

## Deliver

`findings/06-consistency.md` in the shared format, with the names table and a components table before the findings table. Each recommendation names the one to keep and the exact places to change.
