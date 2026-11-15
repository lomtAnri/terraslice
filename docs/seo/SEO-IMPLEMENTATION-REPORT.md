# TOPOLUMA — SEO implementation report

Date: 16 November 2026. Related documents in this folder: SEO-AUDIT.md, COMPETITOR-SEO-ANALYSIS.md, KEYWORD-RESEARCH.md, CONTENT-STRATEGY.md, SEO-ROADMAP-90-DAYS.md.

No ranking has been promised or claimed. No page is described as indexed unless Google Search Console showed it.

**Backup:** the last deployed state is commit `6440212` on `main` (github.com/lomtAnri/terraslice). Every change below can be reverted with git from that commit.

---

## A. Implemented and verified (live on topoluma.com)

Deployed in commit `6440212`, Vercel status Ready, checked on the live site on 15–16 November 2026.

| Change | How it was verified |
|---|---|
| Favicon (`favicon.ico`, 192 px PNG icon, manifest entry) | Served on topoluma.com; e2e test |
| Each page has its own Open Graph and Twitter title, description, URL and the 1200×630 image | Live HTML of all 31 sitemap pages; e2e test over the sitemap |
| Clearer titles (home, features, pricing, help, studio and others) | Live HTML |
| Screen-reader H1 on the studio | Live HTML; e2e test |
| Colour contrast fixes on the home page and footer | PageSpeed accessibility audit |
| Organization logo as PNG; four real social profiles in the footer, on the home page and in Organization `sameAs` | Live HTML; e2e test |
| terraslice.vercel.app → topoluma.com (308, path and query kept, API left alone) | Live request: `terraslice.vercel.app/features?ref=check` → `topoluma.com/features?ref=check`; `/api/health` still 200 on the old host |
| TopoExport comparison page: visible FAQ section (also marked up as FAQPage — no rich result, see note in section B), absolute title | Live HTML; e2e test |
| Sitemap read by Google Search Console (31 pages) | Search Console Sitemaps report, 15 Nov |
| Indexed in Google: `/`, `/compare/topoluma-vs-topoexport`, `/solutions/contour-line-generator`, `/solutions/cad-terrain-export` | Search Console URL Inspection, 16 Nov ("URL is on Google") |
| PageSpeed (lab): home mobile 100 performance / 100 SEO; /solutions/3d-terrain-generator 100 in all four categories on mobile and desktop | PageSpeed Insights, 15–16 Nov |

## B. Implemented, tested locally, not yet verified in production

Built and tested in the project, **not deployed yet** — deployment waits for the owner's explicit approval. After deploying, each item gets checked on topoluma.com and moves to section A.

### Content

| Change | Files |
|---|---|
| 8 main solution pages deepened: real studio screenshot (WebP, explicit size, descriptive file name, alt text, caption with data credit), "Who uses it, and for what", 4–5 FAQs, links to the guides that go deeper, a closing call to action to the studio. Word count of the main text went from 196–302 to 453–672 | `src/lib/solutions.ts`, `src/app/(site)/solutions/[slug]/page.tsx`, `public/images/solutions/*.webp` |
| Screenshot added to /solutions/cad-site-plan-generator and /solutions/gis-site-analysis-tool | same |
| The visible FAQs are also marked up as FAQPage, word for word; HowTo markup carries the screenshot. **Note:** Google stopped showing FAQ rich results on 7 May 2026 and HowTo rich results in 2023, so neither markup gives a search feature or a ranking advantage. They are kept because they are valid and match the visible content; the value of the FAQs is the answers on the page | same |
| New guide: **How to 3D print a terrain model from real elevation data (STL)** — scale maths, base thickness, exaggeration, mesh vs printer detail, slicer settings, limits (about 1,060 words) | `src/lib/guides.tsx` |
| New guide: **Free DEM and elevation data: where to download it, and which one to use** — Copernicus GLO-30/90, FABDEM, AW3D30, NASADEM, USGS 3DEP, national lidar; resolution, coverage, licence, DSM vs DTM, with links to each provider's documentation (about 1,080 words) | `src/lib/guides.tsx` |
| /compare hub: how comparisons are made, links to the main task pages (68 → 179 words) | `src/app/(site)/compare/page.tsx` |
| Data sources page links to the new DEM guide | `src/app/(site)/data-sources/page.tsx` |

Every product statement in the new content was checked against the code (export settings and limits in `src/lib/settings.ts`, `src/lib/export/index.ts`, `src/lib/export/model.ts`, the studio panels). Every data statement was checked against the provider's own documentation (Copernicus Data Space, ESA, JAXA EORC, NASA LP DAAC/Earthdata, USGS 3DEP, Fathom/University of Bristol, Mapterhorn) on 16 November 2026.

### Technical

| Change | Files |
|---|---|
| 404 page title "Page not found · TOPOLUMA" (was the generic tagline); still HTTP 404 and noindex | `src/app/not-found.tsx` |
| Studio: panel headings are H2 under the page H1 (PageSpeed: heading order), map area is the main landmark (PageSpeed: no main landmark). Visual appearance unchanged | `src/components/studio/ui.tsx`, `src/components/studio/studio.tsx` |
| Sitemap now lists 33 URLs (the two guides are added automatically) | `src/app/sitemap.ts` (unchanged code) |

### Tests

| Suite | Result |
|---|---|
| TypeScript (`tsc --noEmit`) and ESLint on changed files | Clean |
| Production build (`next build`) | Succeeds; all 12 solution pages and 6 guides prerendered |
| Unit tests (`vitest run tests/unit`) | 286 passed, 3 skipped (4 new: guide links exist, screenshots exist and are described, FAQs present and not duplicated across pages, guide slugs unique and dated) |
| End-to-end, full suite (`playwright test`) | 90 passed, 4 skipped (new: screenshot, use cases and FAQ markup matching the page on two solution pages; the two new guides with sources; 404 title; studio main landmark and heading order) |

### To verify after deployment

1. https://topoluma.com/guides/free-dem-elevation-data-sources and /guides/3d-print-terrain-model-stl return 200.
2. https://topoluma.com/sitemap.xml lists 33 URLs.
3. A solution page shows the screenshot; the Rich Results Test reports valid Breadcrumbs (it no longer reports FAQ), and the FAQPage JSON-LD parses and matches the visible questions.
4. https://topoluma.com/no-such-page returns 404 with the new title.
5. PageSpeed for /solutions/contour-line-generator stays at or near 100 with the screenshot, and /studio accessibility no longer flags heading order or the main landmark.

## C. Requires external authorization

| Action | Why it needs the owner |
|---|---|
| Deploying this release (git push → Vercel) | Standing rule: no production deploy without the owner's explicit "ვადასტურებ push-ს" |
| Google Search Console: resubmit the sitemap and request indexing for the new and improved pages | Uses the owner's Google account; the daily request quota is limited |
| Bing Webmaster Tools (import from Search Console) | Needs the owner's sign-in; steps in SEO-ROADMAP-90-DAYS.md |
| Directory listings (SaaSHub in progress, AlternativeTo, Product Hunt and others) | Accounts and final submission are the owner's |
| Outreach emails (drafts A–C in CONTENT-STRATEGY.md) | Must be sent personally by the owner |
| Keyword volumes (Google Keyword Planner) | Needs a Google Ads account; optional; no campaigns or payment |
| Optional CAA DNS record | DNS changes are not made without the owner |
| Remove the mistaken sitemap entry `https://topoluma.com/` ("1 error") in Search Console → Sitemaps → click the row → ⋮ → Remove sitemap | Search Console settings are changed only by the owner; Claude has not touched it |

## Search Console status (verified 16 Nov 2026, 01:30–02:15)

| Item | Value |
|---|---|
| Performance | 0 clicks, 0 impressions (data from 13 Nov only) |
| Indexed (URL Inspection) | `/`, `/compare/topoluma-vs-topoexport`, `/solutions/contour-line-generator`, `/solutions/cad-terrain-export` |
| Not indexed: "Discovered – currently not indexed" | `/solutions/3d-terrain-generator`, `/guides/export-contour-lines-to-dxf` |
| Page indexing and Links reports | "Processing data" |
| Sitemaps | `sitemap.xml` Success, 31 discovered; mistaken entry `https://topoluma.com/` with "1 error" (owner to remove) |
| Backlinks | No verified referring domain yet |

## D. Requires future work

- Screenshot and FAQ for the four shorter solution pages (sun path, shadow, GIS, CAD site plan) — they are 227–289 words.
- New guides from the content calendar, each only if its intent is distinct.
- Studio performance: load the 3D, sun and analysis code on demand to reduce Total Blocking Time (lab: about 2.2–2.7 s).
- Monthly monitoring report from Search Console (template in SEO-ROADMAP-90-DAYS.md).
- Field Core Web Vitals will appear only once the site has enough real visits; there is no field data yet.
- Non-brand rankings: none of the 12 primary keywords had topoluma.com in the top 10 on 16 November. Progress will be measured from Search Console averages, not single searches.
