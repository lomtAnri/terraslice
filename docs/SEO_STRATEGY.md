# SEO strategy

Goal: be found by architects, surveyors, engineers and GIS users who search for topographic and terrain
export tools, including people comparing TopoExport and its alternatives. No ranking is guaranteed;
the plan is to deserve it with accurate, useful pages and a clean technical base.

Rules we keep: no invented competitor features, prices or numbers; competitor facts only from their own
pages, with the date checked and a link; no keyword stuffing, hidden text or copied content; competitor
names only for factual comparison, with a clear "not affiliated" line.

## Keywords and the page that answers each

| Search | Intent | Page |
|---|---|---|
| TopoExport alternative, TopoExport competitors, TOPOLUMA vs TopoExport | comparing tools | `/compare/topoluma-vs-topoexport` (one strong page; no separate thin "alternatives" page that would compete with it) |
| TopoExport | navigational (they want TopoExport) | not targeted directly; the comparison page can rank for it honestly |
| topographic map generator | do it now | `/solutions/topographic-map-generator` |
| topographic map export, terrain data export | do it now | `/solutions/dxf-site-plan-export`, `/solutions/3d-terrain-model-export`, `/guides/export-contour-lines-to-dxf` |
| contour line generator | do it now | `/guides/export-contour-lines-to-dxf`, `/guides/choosing-contour-interval` |
| DEM to DXF | learn / do | `/guides/dem-to-dxf-contours` |
| CAD terrain export | do it now | `/guides/export-contour-lines-to-dxf`, `/solutions/cad-site-plan-generator` |
| terrain modeling software | evaluate | `/solutions/terrain-analysis-software`, `/guides/terrain-ifc-revit-archicad` |

## Planned pages (next, in this order)

1. `/compare/topoluma-vs-cadmapper` — same method as the TopoExport page (facts from cadmapper.com, dated).
2. `/guides/contours-in-sketchup-and-rhino` — OBJ and 3D DXF workflows, sandbox/site modelling.
3. `/guides/site-model-3d-printing` — STL settings, exaggeration, base thickness, slicers.
4. `/guides/slope-analysis-for-site-design` — slope and aspect diagrams, accessible paths, building on slopes.
5. `/solutions/terrain-data-export-software` and `/solutions/cad-terrain-generator` only if search data
   shows demand the existing pages do not cover (avoid near-duplicates).

Each new page: one search intent, a real workflow, TOPOLUMA's limits stated, links to features, pricing and
two related pages, Article/TechArticle structured data with real dates, breadcrumbs.

## Technical base (implemented)

- Unique titles and descriptions on every page in the sitemap (checked by an e2e test).
- Canonical URLs on `https://topoluma.com` from `NEXT_PUBLIC_SITE_URL`.
- `sitemap.xml` with indexable pages only, `lastmod` only where a page has a real date.
- `robots.txt`: app, account, API and one-time link pages disallowed; sitemap listed.
- Open Graph and Twitter cards (large image) on every page; generated OG image.
- Structured data: Organization + WebSite + SoftwareApplication on the home page; BreadcrumbList on
  solutions, guides and comparisons; TechArticle on guides and comparisons; HowTo on solution pages.
- Visible breadcrumbs on the same pages; footer links to guides and the comparison.
- Images: every `<img>` has alt text (checked by an e2e test); decorative SVG is `aria-hidden`.
- Mobile: responsive layouts; the comparison table scrolls sideways on small screens.
- `GOOGLE_SITE_VERIFICATION` environment variable adds the Search Console meta tag (URL-prefix property).

## Google Search Console

1. In Search Console, add a **Domain** property for `topoluma.com`.
2. Google shows a TXT record (`google-site-verification=…`). Add it in Spaceship → Advanced DNS as
   TXT, host `@`, with that value (owner approval needed; it does not affect the site).
3. Verify, then submit `https://topoluma.com/sitemap.xml` under *Sitemaps*.
4. Use *URL inspection* on the home page, the comparison page and one guide; request indexing.
5. Watch *Pages* (indexing problems), *Core Web Vitals* and *Performance* (queries, clicks, positions)
   monthly. Indexing usually takes days to weeks and is never guaranteed.

## Core Web Vitals

Marketing pages are static (prerendered) and ship no map code; fonts are self-hosted with `next/font`.
Field data appears in Search Console once there is enough traffic; check it there rather than relying on
lab scores alone.

## Google Search Console (set up 15 November 2026)

- **Property:** Domain property `topoluma.com`, verified through the DNS TXT record at Spaceship
  (`@` TXT `google-site-verification=…`). Keep that record: removing it ends the verification.
- **Sitemap:** `https://topoluma.com/sitemap.xml` was submitted and read with status "Success", 28 URLs
  discovered. It now lists 31 URLs, including the three new solution pages once they are deployed.
- **Indexing requested and confirmed indexed** (URL Inspection: "URL is on Google · Page is indexed"):
  `/`, `/features`, `/solutions/topographic-map-generator`, `/solutions/terrain-analysis-software`,
  `/solutions/architectural-site-analysis-software`, `/compare/topoluma-vs-topoexport`,
  `/solutions/3d-terrain-model-export`, `/solutions/dxf-site-plan-export`.
- **Still to request** (the daily request quota was used up): `/guides/export-contour-lines-to-dxf`, and after
  the next deploy `/solutions/contour-line-generator`, `/solutions/3d-terrain-generator` and
  `/solutions/cad-terrain-export`.

## Target searches → pages

| Search | Page |
|---|---|
| topographic map generator | `/solutions/topographic-map-generator` |
| contour line generator, contours to DXF | `/solutions/contour-line-generator`, `/guides/export-contour-lines-to-dxf` |
| 3D terrain generator | `/solutions/3d-terrain-generator` (3D view, mesh, STL/OBJ/IFC) |
| 3D terrain model export, terrain STL | `/solutions/3d-terrain-model-export` |
| terrain analysis software | `/solutions/terrain-analysis-software` |
| CAD terrain export, terrain into Revit/ArchiCAD/Civil 3D | `/solutions/cad-terrain-export`, `/guides/terrain-ifc-revit-archicad` |
| site analysis software (architecture) | `/solutions/architectural-site-analysis-software` |
| TopoExport alternative | `/compare/topoluma-vs-topoexport` |

Each solution page has hand-picked related links, and the footer links the six main ones. Competitors seen in
results for these searches: Equator (US LiDAR contours), TopoExport, Cadmapper, TouchTerrain and Terrain2STL
(3D printing), OpenTopography (contour tool). Write about what TOPOLUMA does differently (worldwide, in the
browser, analysis plus CAD/BIM formats) without claims that cannot be checked.
