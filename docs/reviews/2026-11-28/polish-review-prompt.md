# Polish review prompt (28 Nov 2026, evening)

Asked by Mostafa before the deploy: "a full UI UX review on the app, outside and inside ... premium, well polished ... every
corner, every inch ... no overlapping text ... the onboarding is interactive ... the homepage feels human made".

Review mashbak.org as a designer who signs their name under it. Arabic first, at 390 px and 1440 px, as a visitor and as a
member. For every screen answer the six questions below, write each failure as one line (screen, what, where, fix), then fix
it and show before and after.

1. **Nothing collides.** No text over text, no text under a fixed bar, no element cut by the edge, no sideways scroll, no
   line of text clipped without an ellipsis. Measure with the checker (`audit.cjs`: overflow, clipped text, overlapping
   text boxes, broken images), then confirm by eye.
2. **One thing leads.** Each screen has one clearly strongest element and one next step. Two primary buttons, or a page
   where every block has the same weight, is a failure.
3. **It looks drawn by a person.** None of the tells: a decoration that imitates the logo badly, gradients and glows as
   filler, three equal stat boxes, cards inside cards, an icon beside every line, centred text everywhere, a different
   layout idea in every section. The brand device is used well or not at all.
4. **It moves on purpose.** Motion only where it explains something (a step forward, a thing arriving), under 400 ms, never
   looping except the Mashbakni button, and still correct with reduced motion.
5. **The words fit the member.** Each program says who it is for in its first lines, with the real entry bar. No brochure
   sentences, no line that could describe any community.
6. **Inside feels like the outside.** Same type scale, same edges, same card and button shapes on Home, Members, a member's
   page, My profile, Events, Jobs, the Mashbakni button and the Mashbakni chat, and the welcome questions.

Screens: public home, about, programs list, AccountNet, LeadTek, events, FAQ, contact, join form, sign-in. Member: welcome
(onboarding), home, members, a member's page, my profile and its parts, events and an event, jobs and a job, questions,
activity, account, notification settings, Mashbakni.
