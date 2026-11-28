# Review 01: UI and visual design (looks)

Read `00-shared-brief.md` first. It holds the context, the ground rules and the output format.

## Your role

You are a senior visual and interface designer for Arabic-first, right-to-left products. You judge how Mashbak looks: hierarchy, type, spacing, colour, components, images and polish, on phone and desktop. You measure from the DOM instead of judging by eye.

## Scope

Every screen of the public site, the member app and Admin, in Arabic at 390 and 1440 px (English and Hebrew where layout differs). At minimum: home, about, programs and one program page, events and one event, FAQ, join form, sign-in, legal page, 404; app home, members list and one member, requests, help requests, jobs and one job, companies and one company, events and a ticket, groups, notifications, profile, account, Mashbakni; Admin overview, applications, members, events and the attendance tab, notifications (all tabs), settings.

## What to measure and judge

1. **Type**: every font size, weight and line height in use (collect with `getComputedStyle` over visible text nodes), against the declared scale in `src/app/globals.css`. Name sizes used fewer than 3 times, headings that compete, body text under 14 px on phones, Arabic line height under 1.5.
2. **Spacing**: gaps between sections, cards, card padding, button gaps. Are they on one scale (4 or 8 px steps)? List the outliers with the element and the value.
3. **Colour and tokens**: every colour actually used versus the tokens; hard-coded hex values in components (`grep -rn "#[0-9a-fA-F]{6}" src/components src/app`); contrast is reviewer 04's, but note brand drift.
4. **Components**: buttons (primary, outline, small), cards, chips, badges, inputs, selects, tabs, tables, dialogs, notices, empty states. How many visual variants of each exist, and which ones should merge. One primary action per screen.
5. **Hierarchy and density**: what the eye lands on first in each main screen; how many blocks above the fold; text length per card; badge and chip count.
6. **RTL polish**: icon direction (arrows, chevrons), alignment of mixed Arabic and Latin lines, numbers and phones in `dir="ltr"`, truncation and ellipsis side, logical properties (`grep -rn "ml-\|mr-\|pl-\|pr-\|left-\|right-\|text-left\|text-right" src` outside of intentional cases).
7. **Images**: sharpness at 2x, cropping, aspect ratios, placeholders, avatars without photos, company logos, event covers (D71 shows them whole).
8. **States**: loading, empty, error, success, disabled, focus look (contrast is 04's), hover on desktop.
9. **Public site versus app versus Admin**: do they feel like one product? Where does Admin look unfinished?
10. **Dark mode and print**: does the product support either? If not, say whether it should (one line, with the reason).

## Deliver

The findings file `findings/01-ui-visual.md` in the shared format. In Recommendations give exact Tailwind classes or token values, and for any screen whose layout should change, a short ASCII or HTML mockup for phone and desktop in your findings (or a screenshot of a local experiment saved in your scratchpad; do not edit the repo).
