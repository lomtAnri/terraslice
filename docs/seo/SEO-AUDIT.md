# TOPOLUMA — SEO audit

Audit date: 16 November 2026. Site: https://topoluma.com (Next.js 16 on Vercel).
Method: a crawl of every URL in the live sitemap from a browser, Google PageSpeed Insights (lab data), Google Search Console (domain property `sc-domain:topoluma.com`), live DNS and redirect checks, and a read of the source code.

Status key: **PASS** works as it should · **WARN** works but could be better · **FAIL** broken or missing · **FIXED** was a problem, now fixed (see the implementation report for whether the fix is live).

No ranking figures in this document are estimates. Where a position is given it was observed on google.com (English, United States) on the date shown, and positions differ by location, language and person.

---

## 1. Crawling and indexing

| Check | Result | Status |
|---|---|---|
| robots.txt | Allows the site; blocks `/api/`, account and project pages; links the sitemap | PASS |
| sitemap.xml | 31 URLs before this work, 33 after (2 new guides). Only public, indexable pages. `lastModified` only where a page carries a real date | PASS |
| Sitemap in Search Console | `https://topoluma.com/sitemap.xml`: status Success, 31 pages discovered, read 15 Nov. A second entry, `https://topoluma.com/` (the home page submitted as if it were a sitemap), shows "1 error"; it does no harm but should be removed by the owner (steps in section 7) | PASS / WARN |
| HTTP status of sitemap URLs | All 31 return 200 | PASS |
| Canonical tags | One per page, self-referencing, absolute | PASS |
| `noindex` | Only on sign-in, password, verification and 404 pages; none of them canonicalise to the home page | PASS |
| www → apex | 308 permanent redirect | PASS |
| Old address terraslice.vercel.app | 308 to topoluma.com with path and query kept; `/api/*` left alone so nothing breaks | FIXED (live since commit 6440212) |
| 404 page | Returns HTTP 404 with `noindex`; title was the generic site tagline | FIXED (title now "Page not found · TOPOLUMA"; not yet deployed) |
| Indexing in Google | Verified with Search Console URL Inspection on 16 Nov (01:30–01:45): **indexed** — `/`, `/compare/topoluma-vs-topoexport`, `/solutions/contour-line-generator`, `/solutions/cad-terrain-export`; **not indexed ("Discovered – currently not indexed")** — `/solutions/3d-terrain-generator`, `/guides/export-contour-lines-to-dxf`. The other pages were not inspected; the Page indexing report still says "Processing data". Only pages Search Console reports as indexed are called indexed | WARN |

## 2. Titles, descriptions and headings

| Check | Result | Status |
|---|---|---|
| Unique `<title>` per page | Yes, on all 31 pages; templated as "Page · TOPOLUMA", absolute where the keyword leads | PASS |
| Meta description per page | Yes, unique on every page, 63–214 characters. A few longer ones (guides index, comparison page) will be shortened in results — cosmetic, not a ranking issue | PASS |
| One H1 per page | Yes on all marketing pages. The studio had none | FIXED (screen-reader H1, live) |
| Heading order in the studio | H1 followed by H3 panel titles (PageSpeed: "headings not in sequentially-descending order") | FIXED (panel titles are H2; not yet deployed) |
| Main landmark in the studio | Missing (PageSpeed accessibility audit) | FIXED (`role="main"` on the map area; not yet deployed) |

## 3. Social and structured data

| Check | Result | Status |
|---|---|---|
| Open Graph and Twitter tags | Every page has its own og:title, og:description, og:url and the 1200×630 image | FIXED (live) |
| Organization, WebSite, SoftwareApplication | On the home page; Organization lists the four real social profiles in `sameAs` and a PNG logo | PASS |
| BreadcrumbList | On every inner page, matching the visible breadcrumbs | PASS |
| TechArticle | On guides and the comparison page, with real published and modified dates | PASS |
| FAQPage | **Not on the home page** (it has a visible FAQ section but no FAQPage markup). On the comparison page, and after this release on 8 solution pages, word for word the visible questions. **Google no longer shows FAQ rich results** (stopped on 7 May 2026), so this markup brings no search feature and no ranking advantage. It is kept because it is valid and describes the visible content accurately | PASS (accurate, no rich result) |
| HowTo | On solution pages. Google stopped showing HowTo rich results in September 2023; the markup is accurate and harmless, with no search feature | PASS (accurate, no rich result) |

## 4. Content depth

Word counts are of the main article text only, measured the same way on the live page (before) and the new build (after).

| Page | Before | After | Note |
|---|---|---|---|
| /solutions/contour-line-generator | 302 | 672 | screenshot, use cases, 5 FAQs, guides |
| /solutions/3d-terrain-generator | 285 | 624 | 3D screenshot, use cases, 5 FAQs |
| /solutions/cad-terrain-export | 274 | 584 | screenshot, use cases, 4 FAQs |
| /solutions/terrain-analysis-software | 217 | 493 | section screenshot, 4 FAQs |
| /solutions/architectural-site-analysis-software | 255 | 492 | analysis screenshot, 4 FAQs |
| /solutions/3d-terrain-model-export | 196 | 468 | 4 FAQs |
| /solutions/topographic-map-generator | 202 | 467 | 4 FAQs |
| /solutions/dxf-site-plan-export | 208 | 453 | 4 FAQs |
| /compare | 68 | 179 | method and task links added |
| Other 4 solution pages | 198–244 | 227–289 | screenshot on 2 of them; still short — see roadmap |

Before this work **no public page had an image**. Eight solution pages now carry a real studio screenshot (WebP, explicit width and height, descriptive file name, alt text and caption with the data credit).

Guides were 529–764 words; two new guides of about 1,060 and 1,080 words were added (3D printing terrain, free DEM data sources).

## 5. Performance (PageSpeed Insights, lab data)

| URL | Mobile Perf / A11y / BP / SEO | Desktop Perf / A11y / BP / SEO | Mobile LCP / TBT / CLS |
|---|---|---|---|
| / | 100 / 96 → contrast fixed / 100 / 100 | — | 0.9 s / — / 0 |
| /solutions/3d-terrain-generator | 100 / 100 / 100 / 100 | 100 / 100 / 100 / 100 | 0.9 s / 0 ms / 0 |
| /studio | 69 / 97 / 96 / 100 | 65 / 97 / 96 / 100 | 0.9 s / 2,650 ms / 0.013 |

- Field data (Chrome UX Report): **no data yet** for any URL — the site does not have enough real visits. Core Web Vitals in Search Console will stay empty until it does.
- The marketing pages are as fast as they can usefully be. The studio is a map and 3D application (MapLibre, three.js); its Total Blocking Time is the cost of loading those libraries. Search impact is small because the studio is not the page that ranks for informational queries, but splitting the 3D and analysis code so it loads on demand is the next performance step (roadmap).
- Studio accessibility findings (heading order, main landmark) are fixed in this build.

## 6. Domain, DNS and security

| Check | Result | Status |
|---|---|---|
| A record | 216.198.79.1 (Vercel) | PASS |
| HTTPS | Valid certificate, HSTS | PASS |
| Security headers | CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy (covered by an automated test) | PASS |
| CAA / AAAA | None. Not required; optional hardening only | WARN (no action taken — DNS changes need owner approval) |
| Search Console verification | TXT record on the domain | PASS |

## 7. Search Console data (verified) and visibility on Google (observed)

### Verified in Google Search Console (16 Nov 2026, 01:30–02:15)

| Report | Value |
|---|---|
| Performance (web search) | 0 clicks, 0 impressions. Data exists only from 13 Nov, when the property was added |
| Page indexing | "Processing data, please check again in a day or so" |
| Links (backlinks) | "Processing data" — no backlink data yet |
| Sitemaps | `sitemap.xml`: Success, 31 discovered; `https://topoluma.com/` listed as a sitemap with "1 error" |
| Enhancements | Breadcrumbs: 6 valid, 0 invalid. No FAQ report, because Google no longer shows FAQ rich results |
| Core Web Vitals | No data (not enough real visits yet) |
| URL Inspection | 4 indexed, 2 "Discovered – currently not indexed" (list in section 1) |

**The mistaken sitemap entry — what the owner should do** (Claude has not changed it):
1. Open Search Console → topoluma.com → **Sitemaps**.
2. In "Submitted sitemaps", click the row `https://topoluma.com/` (type "Unknown", status "1 error").
3. Open the menu (⋮) at the top right of the details page and choose **Remove sitemap**, then confirm.
4. Leave `https://topoluma.com/sitemap.xml` as it is. Removing the wrong entry does not remove any page from Google.

### Observed by hand (one browser session, not Search Console data)

- **Brand:** "topoluma" shows topoluma.com first on google.com (en-US, 15 Nov). In Georgian-language Google (gl=ge, hl=ka) the query is treated as a misspelling of "tolma"; this fades as the brand gets more mentions and searches.
- **Non-brand:** for 12 primary keywords checked on 16 Nov (see KEYWORD-RESEARCH.md), topoluma.com was **not in the top 10 for any of them**. This is expected for a domain a few weeks old with almost no links.
- "TopoExport alternative": topoluma.com was not in the first 9 results on 15 Nov; the comparison page exists and has been submitted for indexing.

## 8. Main findings, by impact

1. **Authority is the bottleneck, not technical SEO.** The technical base is clean. What is missing is time, links and mentions from relevant sites.
2. **Solution pages were thin and had no images** → fixed for the 8 pages behind the main keywords.
3. **Informational queries are owned by forums and how-to pages** (e.g. "dem to dxf", "terrain stl 3d printing"). Guides that answer them properly are the realistic way in → two added, more planned.
4. **Studio performance** is acceptable for an application but not for a landing page; keep landing pages separate from the studio (they are).
5. **Indexing is partial.** Search Console confirms 4 of the 6 key pages inspected as indexed; `/solutions/3d-terrain-generator` and `/guides/export-contour-lines-to-dxf` are "Discovered – currently not indexed". After the deploy, request indexing for those and the new guides, and confirm each in Search Console; nothing here assumes that a submitted page is indexed.
6. **FAQ and HowTo markup give no rich results any more** (FAQ ended 7 May 2026, HowTo in 2023). The FAQs are worth having for readers; the markup is kept only because it is accurate.
