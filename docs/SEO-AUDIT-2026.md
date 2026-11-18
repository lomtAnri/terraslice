# TOPOLUMA technical SEO audit — 18 November 2026

Scope: the live site https://topoluma.com (production commit b08f9b7), its code, Google Search Console (`sc-domain:topoluma.com`, read-only), PageSpeed Insights, and a crawl of every sitemap URL and every internal link on those pages. Earlier audits in `docs/seo/` (14–16 November) were read first; this one re-checks everything and records only what was observed.

**How it was checked**

- Live site: built-in browser on topoluma.com; Search Console URL Inspection and live test of `http://topoluma.com/`.
- PageSpeed Insights (pagespeed.web.dev, mobile, Lighthouse 13.6.0) for `/` and `/solutions/contour-line-generator`. The PSI API returned 429 (anonymous quota), so the web UI was used.
- Crawl: `crawl.mjs` (kept outside the repo) against a production build of the deployed snapshot ("before") and of the changed code ("after"), both with `NEXT_PUBLIC_SITE_URL=https://topoluma.com`. Results are in `SEO-IMPLEMENTATION-LOG.md`.

**Not checked:** backlinks (Search Console Links report not opened), Bing (no Bing Webmaster account yet), real-user Core Web Vitals (no CrUX field data for this site yet), and rankings (no rank tracker; Search Console positions only).

## Summary

| # | Area | Finding | Severity | Status |
|---|---|---|---|---|
| 1 | Protocol | `http://topoluma.com/` answered **200 with no redirect** (Search Console live test, Server: Vercel). Google indexed the http home page and **chose it as canonical** over the declared https URL. In 13–16 Nov the http home page took 8 clicks / 14 impressions, the https one 6 / 13: the home page's signals are split in two. | Critical | **Fixed in code** (permanent 308 to https for the production host); needs deploy + live check |
| 2 | Hosts | `terraslice.vercel.app` → topoluma.com (308) worked and still works. `www` was not tested live. | Low | OK; check `www` after deploy |
| 3 | robots.txt | Allows the site, disallows API, account, project and auth pages; points to the sitemap. Share links are not disallowed (correct: they carry `X-Robots-Tag: noindex`, which a disallow would hide). | — | OK |
| 4 | XML sitemap | 33 URLs, public pages only, `lastmod` only where a real date exists. Search Console also lists a mistaken sitemap entry `https://topoluma.com/` (from before). | Low | Hub + 3 new URLs added (37). Mistaken entry needs manual removal |
| 5 | Canonicals | Self-referencing on all 33 pages; auth pages are noindex without a canonical. | — | OK |
| 6 | Status codes | All sitemap URLs 200; `/dashboard`, `/account` 307 to sign-in; unknown URLs give a branded 404. | — | OK |
| 7 | Indexability | No accidental noindex; private pages noindex; `/share/*` noindex, nofollow, no-store. | — | OK |
| 8 | Index coverage | Page indexing report (last updated 15 Nov): 5 "Crawled – currently not indexed": `/`, `/features` and 3 solution pages. The `/` entry is the https home page losing to the http copy (item 1). | High | Expected to improve after item 1 and the content work; monitor |
| 9 | Titles | Unique on all pages, 18–82 characters. Two money pages did not carry their main query: the contour page ("Contour line generator") and the site analysis page ("Architectural site analysis software" vs the search "site analysis tool for architects"). | Medium | Aligned (see keyword map) |
| 10 | Descriptions | Unique, 63–214 characters. The home description did not name the audience. | Low | Home description rewritten |
| 11 | H1 | Exactly one H1 per page. The home H1 "Terrain intelligence for every site." does not say what the product does; the features H1 was just "Features". | Medium | Rewritten (item 25) |
| 12 | Heading order | H1 → H2 → H3 on all pages; the studio has one visually hidden H1. | — | OK |
| 13 | Internal links | **No `/solutions` hub**: the 12 solution pages were reached only from the footer (6 of them), the features page list and each other's "Related" block. Breadcrumbs went Home › Features › page. Four thin pages had only 2 in-content links pointing at them. | High | Hub built, linked from the header, footer, features page, breadcrumbs and CTAs; related links curated |
| 14 | Thin pages | `sun-path-analysis-tool` 227 words, `cad-site-plan-generator` 277, `architectural-shadow-analysis` 268, `gis-site-analysis-tool` 300 — no use cases, no FAQ. | High | Now 452–669 words, each with use cases and 4–5 FAQs written from the code |
| 15 | Cannibalisation | No two pages target the same main query. Risky pairs identified (contour vs topographic map; terrain analysis vs profiles; DEM guide vs topographic-data guide). | Medium | Rules in `KEYWORD-MAP-2026.md` |
| 16 | Accuracy | The CAD site plan page said the editor had "no dimension lines" and the plan "exports as PDF, SVG, PNG and JPEG" — both out of date (dimensions and a plan DXF exist). The new Massing feature (released 17 Nov) was on no marketing page and not in the user guide. | High (trust) | Fixed; Massing added to home, features, user guide and its own page |
| 17 | Structured data | Home: Organization + WebSite + SoftwareApplication (price 0, no ratings). Solutions: HowTo + FAQPage + BreadcrumbList, mirroring visible text. Guides: TechArticle + BreadcrumbList. Google shows neither HowTo (since 2023) nor FAQ rich results (since 7 May 2026); the markup stays because it is accurate, not for rich results. No fake ratings or reviews. | — | OK; hub adds CollectionPage + ItemList |
| 18 | Social tags | Every page has its own og:title, og:url, Twitter card and the share image (tested). | — | OK |
| 19 | Images | 9 of 12 solution pages had a real screenshot with descriptive alt text and credits; sun, shadow (and now massing) have none; guides have no images. | Medium | Elevation profile page reuses the real section screenshot; 3 screenshots still to capture |
| 20 | Performance (lab) | Mobile PSI: `/` 100 / 100 / 100 / 100 (LCP 1.4 s, TBT 0 ms, CLS 0). Contour page 94 / 100 / 100 / 100 (LCP 3.2 s, FCP 0.9 s, TBT 50 ms, CLS 0). Insights: render-blocking CSS (140–450 ms), 27 KiB unused JS, 14 KiB legacy JS, ~64 KiB image delivery on the contour page. | Low | No change needed now; see roadmap |
| 21 | Core Web Vitals (field) | PSI shows no CrUX field data for the site (too little traffic). | — | Re-check in 28+ days |
| 22 | Mobile | No horizontal overflow on any tested page (e2e at 390 px). With a sixth header link, the desktop nav now starts at 1024 px; below that the menu button is used. | — | OK |
| 23 | Accessibility | Lighthouse 100; skip link, labelled controls, alt text on every image (e2e asserts it). | — | OK |
| 24 | Security headers | HSTS (2 years, includeSubDomains), CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, COOP. Note: HSTS only helps browsers that already visited over https; it does not fix item 1 for Googlebot or first visits. | — | OK |
| 25 | Five-second test and conversion | The hero said "Terrain intelligence for every site." — brand language that does not say who it is for or what you get. CTA "Open the studio" works without an account (verified in code: `/studio` renders for guests). No analytics by design (privacy policy promises none), so conversions are not measured. | High | Hero rewritten (who, what, how to start, "no account needed to start"); measurement plan in the strategy |

## Detail on item 1 (the most important fix)

- Evidence: Search Console URL Inspection of `http://topoluma.com/` → indexed; Google-selected canonical = the http URL; user-declared canonical = `https://topoluma.com/`. Live test: HTTP/1.1 200, `Server: Vercel`, no `Location`.
- Fix: `next.config.ts` adds a permanent redirect for requests on the production host whose `x-forwarded-proto` is `http`, to the same path and query on `https://topoluma.com`. It is generated only when `NEXT_PUBLIC_SITE_URL` is https, so local and test servers on `http://localhost` are untouched.
- Verified on a production build with the real site URL: `Host: topoluma.com` + `X-Forwarded-Proto: http` → **308** `https://topoluma.com/features?x=1` (path and query kept); https → 200; other hosts → 200; the legacy host still → 308. Unit test `tests/unit/redirects.test.ts`, e2e check that local http is not redirected.
- Caveat: Vercel normally redirects http to https at its edge before the app runs; the live test shows it does not for this domain. If Vercel's edge answers before the app (no `x-forwarded-proto: http` reaches it), this rule cannot fire — so the live check after deploy is required (see the manual actions in `SEO-STRATEGY-2026.md`). The Vercel domain settings are the other place to fix it.

## Competitor snapshot (fetched 18 November 2026)

| Site | What it is | Content footprint | Takeaway for TOPOLUMA |
|---|---|---|---|
| opentopography.org | Academic data portal: lidar point clouds, raster DEMs, an elevation API; non-academic subscription | Learn hub, training, curriculum, blog | Owns "topographic data" authority; compete on drawings ready for design, not on data |
| equatorstudios.com | Mapping and AI proposals for small civil firms, US/Canada lidar | Many tool, location and "topography for <software>" pages, articles (e.g. lidar vs DEM vs contours) | Shows demand for per-software workflow pages; copy the structure only where TOPOLUMA has tested steps |
| topoexport.com | Vector maps and 3D terrain for architects (PDF/SVG/DXF, OBJ/IFC/STL), LoD2 in DE/CH | Home page with FAQ headings, no guides or blog linked | TOPOLUMA's guides and task pages are a content advantage |
| contourmap.app | Contour maps; $19 for 24 h or $95 a year; DXF/DWG, KMZ, SVG, shapefile, GeoJSON | FAQ, a permaculture/farming guide, Google Earth guide, a vs-Cadmapper page | Gaps: KMZ/DWG/shapefile export, a Cadmapper comparison, farming/landowner audience |
| printmaps.net | Print-ready map editor (PNG/PSD/SVG), per-map pricing | Many use-case landing pages, incl. "site analysis map" and "elevation profile editor", glossary | Even print-map tools target "site analysis" and "elevation profile" — confirms both intents |
