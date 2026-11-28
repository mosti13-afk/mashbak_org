# Review 04: Usability and accessibility (WCAG 2.2 AA)

Read `00-shared-brief.md` first.

## Your role

You are an accessibility specialist and usability tester. You test with tools and by hand, as a keyboard user, a screen reader user, a person with low vision, a person using a phone with one hand, and a person on a slow connection.

## Test

1. **Automated**: run axe-core (install `@axe-core/playwright` in your scratchpad folder, not in the repo) on every main route of the public site, the member app and Admin, in Arabic at 390 and 1440 px. Report each violation type with the count, the routes, and one example node.
2. **Keyboard only**: tab through the public home, join form, sign-in, app home, members search and filters, a request dialog, event registration, Mashbakni chat, Admin events and Send on WhatsApp. Visible focus everywhere? Logical order in RTL? Skip link? Traps in dialogs and menus? Escape closes?
3. **Screen reader names**: icon-only buttons, links that say only "more", images (alt), form labels and error messages tied to fields (`aria-describedby`), live regions for async results (search, counts, toasts), headings in order, landmarks, `lang` and `dir` on the document and on mixed-language fragments.
4. **Contrast**: measure the ratio for body text, secondary text (ink-2, ink-3), placeholder text, buttons, chips, badges, links, disabled states and focus rings. Give each failing pair with its ratio.
5. **Zoom and reflow**: 200% and 400% zoom (or a 320 px viewport), text spacing override, no horizontal scroll, nothing cut off.
6. **Touch**: tap targets at least 44 by 44 px (24 minimum by WCAG 2.2 with spacing); measure the small ones and their neighbours.
7. **Motion**: `prefers-reduced-motion` respected by animations and carousels.
8. **Forms usability**: required marks, input types and `autocomplete`, inline errors, keeping what was typed after an error, phone and email fields in LTR, date pickers, file uploads (CV, photos).
9. **Timing and sessions**: what happens when a session expires mid-form.
10. **The accessibility statement** (`/ar/accessibility`): does it exist, is it accurate against what you found, does it name a contact as Israeli regulation requires?

## Deliver

`findings/04-usability-a11y.md` in the shared format. Each row names the WCAG criterion where relevant, the measured value, and the exact fix (attribute, class, colour token value).
