# 06 Design system, i18n, RTL, SEO, accessibility

Status: draft 2026-11-08. Spec references: 5, 11. Visual truth: `handoff/.../01-screens`. Reference: `src/app/globals.css`, `src/app/mashbakni.css`, `src/components/ui/{index,client}.tsx`, `src/components/{v2,cards}.tsx`, `02-brand/mashbakni/mashbakni.css`.

## Tokens (Tailwind v4 `@theme`, names as in the spec)
Colours: navy #0A476D, navy-deep #062A40, ink #13222E, ink-2 #4A5A66, mist #74858F, mint #78BF98, mint-soft #EAF6EF, green-deep #2D7A55, sand #FBF1D9, sand-ink #7A5600, line #E3E9EE, haze #E9EFF3, sky #F4F7F9, white #FFFFFF. Never orange #F0AB5D.
Radius: input and button 14 px, list group 20, card 24 to 28, panel 32, chips and badges full. Spacing base 4 px. Gutters 16 px mobile, 24 px tablet. Max width 1152 px (public), 1080 px (member area). Elevation: 1 px `line` border or soft ring, no heavy shadows. Focus: visible navy ring.
Text colour rule: mint is never used for text on light backgrounds; use green-deep (AA).

## Typography
- `next/font/local` from `02-brand/fonts`:
  - Ooredoo Arabic: two faces, Regular declared for weights 100 to 550 and Heavy for 551 to 1000, Arabic unicode ranges only.
  - Quicksand 400 to 700 (Latin; replaced Fredoka on 15 Nov 2026, PLAN D67), Varela Round (Hebrew + Latin), Noto Kufi Arabic 400 to 700 as fallback.
- One family per script; no italics in Arabic; `font-display: swap`.
- Scale: display 38/52/60 px (mobile/tablet/desktop) heavy, line-height 1.18; H2 28/40 heavy, 1.3; H3 18 to 20; body 15 to 17, Arabic line-height 1.75 to 1.9; small 13.

## Components (port from reference, check against screenshots)
Button (primary navy, secondary mint-soft, outline, ghost, light, danger; 44 px, lg 52 px), Input and Textarea (48 px, labels above), Select and Combobox with "add new" (`forms/Combobox.tsx`), grouped List panel with 64 px rows (icon or avatar, title, subtitle, chevron), Segmented control, Chip, Badge (mint, navy, sand, grey, red), Card, Avatar with initials fallback, Speech bubble (20 px radius with a small rotated-square tail), Dialog and Sheet, Toast (navy-deep), Progress steps, Date tile (navy), Accordion, Empty state, Stat tile.

## Mashbakni character
- Port `02-brand/mashbakni/mashbakni.css` and `components/app/MashbakniButton.tsx`, `Mashbakni.tsx`; check against `mashbakni-states.html` and `01-screens/states/mashbakni-states.png`.
- Always alive: float 3.8 s, blink every 5.2 s, glance 7 s, wave every 9 s.
- States: idle, listening (member typing), thinking (waiting), answered (reply arrived), notify (new suggestion).
- Placement: mobile, raised centre button of the bottom bar (60 px, lifted 24 px, 4 px white ring); desktop, navy card in the sidebar; also on the assistant page and the landing page. Nowhere else.
- `prefers-reduced-motion`: all motion stops.

## Hero animation (landing)
One orchestrated animation, 12.5 s loop, only while visible (IntersectionObserver), final frame under reduced motion: 0.5 s question bubble rises (listening); 1.7 s typing dots, "Searching members" (thinking); 3.5 s answer bubble with 3 members, 160 ms stagger (answered); 6.2 s button turns to "Request sent" (mint); 7.6 s navy toast "Majd accepted your referral request, you were notified on WhatsApp and by email". Frames: `01-screens/states/hero-demo-*.png`; reference `components/site/HeroDemo.tsx`. No other scroll effects on the page.

## Icons
lucide-react, 1.75 to 2 px stroke, 18 to 24 px. Mapping from spec 5 (Home Home, Opportunities Briefcase, Community Users, Activity Bell, Account UserRound, Companies Building2, Referral Send, Asks HandHelping or MessageSquareText, Events CalendarDays, Email Mail, WhatsApp MessageCircle, SMS Smartphone, AI Sparkles, Rotation RefreshCw, Principles ShieldCheck). Mirror directional icons (chevrons, arrows, back) in RTL.

## i18n
- Locales `ar` (default), `en`, `he`; `dir="rtl"` for ar and he.
- Messages: the JSON files from `03-content` (landing-page, public-site, member-area, app-dictionary, app-shell-navigation) copied verbatim into `src/i18n/messages/`; typed from the Arabic file. Admin-editable content lives in the DB (seeded from programs, faqs, testimonials, site-settings, notification-templates, form-dropdown-options, companies-seed).
- Interpolation `{name}`; plurals with `Intl.PluralRules` where a count is shown (Arabic has six plural forms).
- Detection: `mb_locale` cookie, then Accept-Language (he, en), then ar. Switcher only in footer, mobile menu and account page; it keeps the current path.
- Tests: identical key sets in all locales; no U+2013 or U+2014 in any copy or template; no "משבכ"; no orange hex in CSS.

## RTL and bidi
- Logical properties only (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`).
- Numbers, phones, emails, URLs, codes: `<span dir="ltr">` (or `<bdi>`); user-generated text (names, titles, messages) gets `dir="auto"`.
- Digits: Western digits (0 to 9) in all locales (`ar-u-nu-latn`), decided in Q29 c; the screenshots mix both styles, ignore the Arabic-Indic ones.
- Dates and times: `Intl.DateTimeFormat` with `timeZone: "Asia/Jerusalem"` and the page locale.

## SEO
- Per-locale `title` and `description` for every public page (copy from `public-site.json`; write new ones where missing, never reuse the old site's broken Hebrew metadata), canonical URLs, `hreflang` alternates (ar, en, he, x-default to ar), Open Graph image per locale.
- `sitemap.xml` (public pages, programs, public events) and `robots.txt` (disallow `/*/app`, `/*/admin`, `/api`); member and admin pages `noindex`.
- Old URLs keep working (same paths); redirects for any that change (`08-cutover-migration.md`).

## Accessibility (target WCAG 2.1 AA, which also covers the Israeli standard IS 5568 level AA)
Contrast checked on all token pairs; visible keyboard focus; labels on all inputs; touch targets at least 44 px; skip link and landmarks; `aria-live="polite"` on streamed Mashbakni replies; meaningful alt text; reduced motion respected; accessibility statement page (Q30).
