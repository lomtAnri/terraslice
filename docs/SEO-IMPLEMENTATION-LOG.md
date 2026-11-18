# SEO implementation log — 18 November 2026

Work done for the brief "TOPOLUMA — Dominate organic search". Nothing has been committed, pushed or deployed: everything below is in the working copy, waiting for approval.

## Stage 0 — baseline

- Search Console (`sc-domain:topoluma.com`, 13–16 Nov): 24 clicks, 82 impressions, CTR 29.3 %, average position 21.3. Page indexing report (15 Nov): 5 pages "Crawled – currently not indexed".
- URL Inspection, live test of `http://topoluma.com/`: HTTP 200, no redirect; Google-selected canonical is the http URL.
- PageSpeed Insights (mobile): `/` 100/100/100/100, LCP 1.4 s; `/solutions/contour-line-generator` 94/100/100/100, LCP 3.2 s. No field data.
- Crawl of a production build of the deployed snapshot: 33 sitemap URLs, all 200, one H1 each, no duplicate titles or descriptions.

## Stage 1 — HTTP → HTTPS (critical)

- `next.config.ts`: permanent redirect for `x-forwarded-proto: http` on the production host to `https://topoluma.com/:path*`; only generated when the site URL is https.
- `tests/unit/redirects.test.ts` (new, 4 tests): the rule, the kept legacy-host rule, no rule for an http site URL, no rule without a site URL.
- Verified on a production build with `NEXT_PUBLIC_SITE_URL=https://topoluma.com`:

| Request | Before (deployed snapshot) | After |
|---|---|---|
| `Host: topoluma.com`, `X-Forwarded-Proto: http`, `/` | 200 | 308 → `https://topoluma.com/` |
| same, `/features?x=1` | 200 | 308 → `https://topoluma.com/features?x=1` |
| same over https | 200 | 200 |
| `Host: localhost:3100` over http | 200 | 200 (untouched) |
| `Host: terraslice.vercel.app`, `/pricing` | 308 → topoluma.com | 308 → topoluma.com |

## Stage 2 — hub and internal links

- New `/solutions` hub (`src/app/(site)/solutions/page.tsx`): 5 groups, one card per task page, guides list, CTA; CollectionPage + ItemList + BreadcrumbList.
- `src/lib/solutions.ts`: `cluster` per page and `CLUSTERS`; curated `related` lists for the pages that had none.
- Solution breadcrumbs now Home › Solutions › page (were Home › Features › page); CTA "All solutions".
- Header: "Solutions" link (desktop nav now from 1024 px; the menu button below). Footer: hub, elevation profiles, massing; "All comparisons".
- Sitemap: `/solutions`.

## Stage 3 — content and accuracy

- Home: H1 "Site analysis, contours and 3D terrain for any site.", subhead naming the audience, outputs and how to start; badge "no account needed to start"; description names the audience; the site-plan card now covers massing.
- Features: descriptive H1, a Massing and feasibility group, .3dm in exports, link to the hub.
- User guide: new "Massing and feasibility" section (six steps of the Massing tab).
- Strengthened: `gis-site-analysis-tool`, `cad-site-plan-generator`, `sun-path-analysis-tool`, `architectural-shadow-analysis` — use cases and 4–5 FAQs each, written from the code. The CAD site plan page's stale limits (no dimensions, no plan DXF) corrected.
- New pages, each describing only features verified in the code:
  - `/solutions/elevation-profile-tool` — sections: hover readout of distance/elevation/slope (`profile-chart.tsx`), 12 sections (`MAX_SECTIONS`), depth to 500 m, 1–10× exaggeration, CSV columns (`sectionCsv`).
  - `/solutions/massing-feasibility-study-tool` — typologies, figures, rules, scenarios (12), presentation, XLSX/PDF/.3dm/GeoJSON, share links (sign-in required) — from `src/lib/massing/*` and the 17 Nov test report.
  - `/guides/topographic-data-for-a-site` — survey, lidar, municipal data, global models, checks; cross-linked with the DEM guide and the data-sources page.
- Keyword alignment: contour page title, site analysis page H1/title (URLs unchanged).
- Four FAQ answers were corrected while writing because the first draft did not match the code (shadow diagram does not count mapped heights — the heights diagram does; FAR excludes structured parking when set; massing presentation does cast sun shadows; the README lists sources and licences, not the source per area).

## Stage 4 — verification

| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `eslint .` | clean |
| Unit tests | 33 files, 328 passed, 3 skipped (pre-existing skips); new: redirects (4), solution clusters/links/titles, every solution with ≥3 use cases and ≥4 FAQs |
| Production build | passes (62 static pages) |
| E2E (Chromium, production build): `site.spec`, `mobile.spec`, `brand-and-anonymous.spec` | 54 passed: every page 200 with one H1, own title/description/canonical/og tags, no console errors; every internal link resolves; sitemap pages indexable and unique; hub links every solution in the sitemap; breadcrumbs; FAQ markup equals visible FAQ; no horizontal overflow on phones |
| Visual check | home at 1024 and 390 px, hub at 1280 and 390 px, massing page at 390 px: no overflow |

### Before / after crawl (production builds, in-body links only)

Only rows that changed are listed. "Inbound" counts links from other pages' main content, not header or footer.

| URL | Title (before → after) | Words in main | FAQ | Screenshot | Inbound links in page bodies |
|---|---|---|---|---|---|
| / | 67 → 67 | 1184 → 1221 | no → no | 0 → 0 | 22 → 26 |
| /compare/topoluma-vs-topoexport | 56 → 56 | 1365 → 1365 | yes → yes | 0 → 0 | 8 → 9 |
| /data-sources | 36 → 36 | 826 → 847 | no → no | 0 → 0 | 19 → 21 |
| /features | 71 → 80 | 629 → 833 | no → no | 0 → 0 | 20 → 10 |
| /guides | 63 → 63 | 318 → 384 | no → no | 0 → 0 | 19 → 22 |
| /guides/choosing-contour-interval | 54 → 54 | 532 → 532 | no → no | 0 → 0 | 9 → 11 |
| /guides/dem-to-dxf-contours | 62 → 62 | 721 → 721 | no → no | 0 → 0 | 8 → 11 |
| /guides/export-contour-lines-to-dxf | 80 → 80 | 766 → 766 | no → no | 0 → 0 | 9 → 12 |
| /guides/free-dem-elevation-data-sources | 82 → 82 | 1069 → 1072 | no → no | 0 → 0 | 5 → 9 |
| /guides/terrain-ifc-revit-archicad | 73 → 73 | 593 → 593 | no → no | 0 → 0 | 8 → 9 |
| /guides/topographic-data-for-a-site | — → 77 ¹ | new → 1308 | — → no | — → 0 | — → 12 |
| /help | 55 → 55 | 2739 → 3108 | no → no | 0 → 0 | 11 → 13 |
| /solutions | — → 71 | new → 769 | — → no | — → 0 | — → 15 |
| /solutions/3d-terrain-generator | 31 → 31 | 627 → 627 | yes → yes | 1 → 1 | 6 → 7 |
| /solutions/3d-terrain-model-export | 34 → 34 | 471 → 471 | yes → yes | 1 → 1 | 5 → 7 |
| /solutions/architectural-shadow-analysis | 40 → 40 | 268 → 545 | no → yes | 0 → 0 | 2 → 6 |
| /solutions/architectural-site-analysis-software | 47 → 69 | 495 → 512 | yes → yes | 1 → 1 | 6 → 9 |
| /solutions/cad-site-plan-generator | 34 → 34 | 277 → 669 | no → yes | 1 → 1 | 2 → 5 |
| /solutions/cad-terrain-export | 29 → 29 | 588 → 588 | yes → yes | 1 → 1 | 7 → 8 |
| /solutions/contour-line-generator | 33 → 70 | 677 → 677 | yes → yes | 1 → 1 | 8 → 9 |
| /solutions/dxf-site-plan-export | 31 → 31 | 456 → 456 | yes → yes | 1 → 1 | 7 → 9 |
| /solutions/elevation-profile-tool | — → 71 | new → 701 | — → yes | — → 1 | — → 5 |
| /solutions/gis-site-analysis-tool | 47 → 47 | 300 → 557 | no → yes | 1 → 1 | 5 → 3 |
| /solutions/massing-feasibility-study-tool | — → 72 | new → 786 | — → yes | — → 0 | — → 6 |
| /solutions/sun-path-analysis-tool | 33 → 33 | 227 → 452 | no → yes | 0 → 0 | 2 → 4 |
| /solutions/terrain-analysis-software | 55 → 55 | 497 → 501 | yes → yes | 1 → 1 | 11 → 10 |
| /solutions/topographic-map-generator | 36 → 36 | 465 → 465 | yes → yes | 1 → 1 | 6 → 4 |
| /studio | 55 → 55 | 152 → 152 | no → no | 0 → 0 | 22 → 26 |
before: 37 after: 41

¹ After the crawl the guide title was shortened to "How to get topographic data for a site: survey, lidar or open data" (77 characters with the suffix); the e2e run used the final title.

Notes: `/features` lost inbound in-body links because solution breadcrumbs now point to the hub; `gis-site-analysis-tool` and `topographic-map-generator` lost two automatic "Related" fill-ins and were given curated links back afterwards (DXF site plan page, topographic-data guide).

## Files changed

New: `src/app/(site)/solutions/page.tsx`, `tests/unit/redirects.test.ts`, `docs/SEO-AUDIT-2026.md`, `docs/SEO-STRATEGY-2026.md`, `docs/KEYWORD-MAP-2026.md`, `docs/keyword-map-2026.csv`, this log.

Changed: `next.config.ts`, `src/lib/solutions.ts`, `src/lib/guides.tsx`, `src/app/(site)/page.tsx`, `src/app/(site)/features/page.tsx`, `src/app/(site)/help/page.tsx`, `src/app/(site)/data-sources/page.tsx`, `src/app/(site)/solutions/[slug]/page.tsx`, `src/app/sitemap.ts`, `src/components/site/header.tsx`, `src/components/site/mobile-nav.tsx`, `src/components/site/footer.tsx`, `tests/unit/solutions-content.test.ts`, `tests/e2e/site.spec.ts`.

Also waiting in the working copy from 17 Nov (not SEO): the Rhino 7 `.3dm` fix in `src/lib/massing/rhino.ts` and its test. A push of this work would include it unless it is separated.

## Not done, and why

- **Screenshots for the massing, sun and shadow pages.** The sandbox cannot reach the tile and elevation servers, so real screenshots must be taken on a machine that can (the live site). Not substituted with mock-ups.
- **Indexing requests and sitemap clean-up in Search Console.** Left to the owner after deploy (list in `SEO-STRATEGY-2026.md`); none were sent.
- **Bing Webmaster Tools.** Needs the owner's sign-in.
- **Image delivery and JS trimming.** Lab scores are already 94–100; no field data yet to justify the work.
