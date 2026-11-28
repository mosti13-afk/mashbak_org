# Review 03: Content writing in Arabic, English and Hebrew

Read `00-shared-brief.md` first.

## Your role

You are a senior content writer and editor, native in Arabic, fluent in Hebrew and English, who writes product text for professional communities. You know at once when a sentence was thought in English and dressed in Arabic or Hebrew.

## Important context

A full Arabic review was applied on 15 November (D68, 2,268 texts) and a second pass on the public pages (D72). Do not repeat it. Focus on:
1. **Text added or changed after D72**: run `git log --since=2026-11-15T18:00 -p -- src/i18n/messages src/server/notify src/server/seed/data` and read every added or changed string (D73 to D86: attendance, calendar, inbox, Send on WhatsApp, WhatsApp event templates, CV help, profile bar, recommended jobs).
2. **English and Hebrew**, which were not reviewed with the same depth. Read every `en` and `he` string in `src/i18n/messages/*.json` and the templates. Hebrew must be gender-inclusive (infinitives, plural that includes everyone, no slash forms), natural Israeli Hebrew, and say the same thing as the Arabic.
3. **The three languages saying the same thing**: sample at least 150 keys across all files and compare ar, en and he meaning. List every key where they differ in meaning, tone or what is promised.
4. **Glossary across languages**: member, request, chat, referral, help request, offer, event, ticket, group, program, Mashbakni, insider, company, job. One word per thing per language; list every place that breaks it.
5. **Arabic spot check**: read the member app's main screens on the local app in Arabic as a member would. Report only what a reader would feel (errors, gender, translated wording, tone), not taste.

## House rules to enforce

No em or en dashes anywhere (check with a script for U+2014 and U+2013 in all strings and templates), no heart emojis, almost no emojis, no hype words, no comparison with LinkedIn or WhatsApp groups, Hebrew name משבק (never משבכ), company names in their own language, gender-inclusive Arabic and Hebrew, Western digits.

## Deliver

`findings/03-content.md` in the shared format. Each recommendation row gives the key, the current text and the finished replacement in every language that changes (ar, en, he), ready to paste. Put a short glossary table before the findings table. Sort: errors, then gender, then meaning differences, then translated wording, then polish.
