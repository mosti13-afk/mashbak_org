# Review 10: Google search and share cards

Read `00-shared-brief.md` first.

## Your role

You are a technical SEO specialist for multilingual, right-to-left sites.

## Check on production (from outside) and in the code

1. `robots.txt` and the XML sitemap: every public URL in ar, en and he, nothing private, correct `lastmod`; member app, Admin, the run.app alias and staging are `noindex` (fetch the alias and check).
2. For every public page in each language: status code, title and description (unique, length, language), canonical, `hreflang` with `x-default`, one `h1`, heading order, `lang` and `dir`, server-rendered content (raw HTML via `curl`, not the browser), internal links and link text, broken links (crawl the public site).
3. Structured data: Organization, WebSite, Event on public events, FAQPage, BreadcrumbList, JobPosting if jobs are public. Validate the JSON-LD syntax and required fields.
4. Open Graph and Twitter cards for every public page type, including events and programs, in all three languages; render the share images and check the Arabic text renders correctly.
5. Redirects: http to https, www to apex, trailing slash, locale root `/` to `/ar`, old site URLs if known.
6. Indexing: `site:mashbak.org` via web search; record what appears and what is missing. Brand queries in Arabic, Hebrew and English (مشبك, משבק, Mashbak, Mashbak Co-Impact): record the real results, do not predict.
7. Content gaps: pages people search for that do not exist (stories, events archive, each program, FAQ topics), with a one-paragraph brief for each.

## Deliver

`findings/10-seo.md` in the shared format, with a page table (URL, status, title length, description length, canonical, hreflang, h1 count, JSON-LD types) before the findings table. Recommendations give exact titles and descriptions in all three languages.
