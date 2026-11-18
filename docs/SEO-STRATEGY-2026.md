# TOPOLUMA organic search strategy — November 2026

Companion documents: `SEO-AUDIT-2026.md` (what was wrong), `KEYWORD-MAP-2026.md` + `keyword-map-2026.csv` (which page owns which query), `SEO-IMPLEMENTATION-LOG.md` (what changed and how it was tested).

## Where TOPOLUMA stands

- A three-week-old domain with 24 clicks and 82 impressions in Search Console for 13–16 November, an average position of 21, and most impressions on page 5–9 for generic terms ("site analysis tool" 75, "contour map generator" 74, "digital terrain model software" 89). One guide already sits at position 3 for its query and the 3D terrain page at 5.5.
- Strengths competitors lack: a product that works anywhere on Earth without an account, a breadth no single competitor covers (contours + 3D + site analysis + sun + site plan + massing + CAD/BIM/GIS export), and honest, detailed content (data limits on every page, dated comparisons).
- Weaknesses: no backlinks to speak of, no real-user data yet, a few missing export formats people search for (KMZ, DWG, shapefile out), and — until this round — a split home page (http/https) and no hub for the task pages.

## Positioning in search

**"The site base for architects, anywhere: contours, terrain, analysis and massing in one browser tool, ready for CAD."**

- Against data portals (OpenTopography, national lidar portals): not more data, but data turned into drawings.
- Against single-purpose tools (contour map apps, print map editors): one place from the first look to the base drawings.
- Against large platforms (Autodesk Forma, TestFit, Equator): free in beta, worldwide, no install, no account to start. Never claim parity on features they have and TOPOLUMA lacks.

## The three LeadOS keywords, read critically

The LeadOS figures are third-party estimates. They were used as a hint about demand, not as targets.

| Keyword | LeadOS est. | What the results page wants | Our page | Realistic view |
|---|---|---|---|---|
| contour lines generator online | 831 | a working tool | `/solutions/contour-line-generator` (title now names it) | Winnable over months: tool intent, TOPOLUMA has a real tool and the page has depth. Competes with Equator, OpenTopography and small tools. |
| site analysis tool for architects | 1,200 | listicles and big tools | `/solutions/architectural-site-analysis-software` (H1 now names it) | Hard to rank the product page directly against listicles. The faster route is being *included* in those lists (outreach) and a separate informational guide later. |
| how to get topographic data for a site | 632 | an answer that does not exist yet | `/guides/topographic-data-for-a-site` (new) | Best gap: no strong answer page. Still a new domain, so expect months, not weeks. |

## Internal linking model

- **Hub and spokes.** `/solutions` (header, footer, features, every solution breadcrumb and CTA) → 14 task pages, grouped in 5 clusters. `/guides` → 7 guides.
- **Task page → guides** through the "Guide:" links (`guides` field); **guide → task page** in the body text where the task is mentioned (for example the topographic-data guide → elevation profile page).
- **Related links are curated**, not filled: each page names its 4 closest neighbours (`related`), checked by a unit test to exist.
- **Money pages get links from the strongest pages**: home links to features, studio, comparison, guides; the footer links the contour, topographic map, elevation profile, 3D terrain, site analysis, massing and CAD terrain pages.
- Rule for new content: every new page links to its hub, its 2–4 closest pages and one guide, and receives a link from at least two existing pages before it is published.

## Editorial roadmap

Covered by what exists (no new page needed): contours from DEM (`dem-to-dxf-contours`), AutoCAD export (`export-contour-lines-to-dxf`), free DEM sources, 3D printing, DEM vs DSM (section of the DEM guide), contour intervals, elevation profiles (new solution page).

| Order | Piece | Intent it serves | Why it is distinct | Prerequisite |
|---|---|---|---|---|
| 1 | Site analysis for architects: a step-by-step checklist (guide) | "site analysis tool for architects", "how to do a site analysis" | Informational; the product page stays transactional | Use TOPOLUMA's own diagrams as figures (real exports) |
| 2 | Terrain in Rhino, SketchUp and Blender (guide) | "topography for rhino/sketchup", "terrain obj import" | Per-program steps, like the Revit/ArchiCAD guide | Test each import with real exports and note versions |
| 3 | Terrain models for architecture: physical, digital and BIM (guide) | "site model architecture", "terrain model for architecture" | Chooses between STL print, OBJ and IFC; links to both export pages | Photos or renders of a real print would help (only real ones) |
| 4 | Reading slope and aspect for a building site (guide) | "architectural terrain analysis", "slope analysis for building site" | How to interpret, not which tool | Real slope/aspect diagram exports |
| 5 | Drawing a site topography plan: contours, spot levels and sections (guide) | "site topography plan", "site plan with contours" | Drawing practice, after the data guide | Real plan export with contours |
| 6 | TOPOLUMA vs Cadmapper (comparison) | "cadmapper alternative" | Same format as the TopoExport comparison, facts dated | Check Cadmapper's own site; say where it is better |

Publish at most one or two pieces a month, each fact-checked against the code and sources, each with a real image.

## 30 / 60 / 90 days

**Days 0–30 — make the fixes count**
1. Deploy this round (after approval). Confirm `http://topoluma.com/` → 308 → https with a live URL Inspection test.
2. Manual Search Console actions (below). Do not request indexing for every URL.
3. Capture three real screenshots (massing on the site in 3D with the figures panel; the Sun tab with an insolation sheet; the shadow or sun-hours diagram) and add them to the massing, sun and shadow pages.
4. Set up Bing Webmaster Tools (import from Search Console, submit the sitemap).
5. Outreach: write to the authors of the two "site analysis tools for architects" lists found on 18 Nov with a short, factual description and a link to the data-sources page. No paid placements.

**Days 31–60 — content and gaps**
1. Publish roadmap items 1 and 2.
2. Product backlog candidates with search demand seen in competitors: KMZ export, shapefile export.
3. First Search Console review with ~45 days of data: pages with impressions but CTR under ~1 % get a title/description rewrite; queries ranking 8–20 get a section or FAQ added on the page that ranks.

**Days 61–90 — compound**
1. Roadmap items 3–6 as data supports them.
2. Internal-link refresh from pages that gained impressions to pages that did not.
3. Performance: the 27 KiB unused JS and render-blocking CSS insights, if field data (CrUX) shows LCP above 2.5 s.
4. Decide on a privacy-friendly conversion count (see Measurement).

## Manual actions for the owner (Search Console and Bing)

After the deploy, in this order:

1. **URL Inspection → `http://topoluma.com/` → Test live URL.** Expect a 308 redirect to https. If it still answers 200, the fix did not reach Vercel's edge: check the domain's settings in Vercel (or send me the result).
2. **URL Inspection → `https://topoluma.com/` → Request indexing.** One request.
3. **Request indexing only for the new or substantially changed pages**, one at a time: `/solutions`, `/solutions/elevation-profile-tool`, `/solutions/massing-feasibility-study-tool`, `/guides/topographic-data-for-a-site`. Everything else is picked up from the sitemap.
4. **Sitemaps:** remove the mistaken entry `https://topoluma.com/`; keep `https://topoluma.com/sitemap.xml` and resubmit it.
5. **Page indexing report:** when Google has recrawled, "Validate fix" on "Duplicate, Google chose different canonical than user" if the http URL appears there.
6. **Bing Webmaster Tools:** sign in, import the site from Search Console, submit the sitemap.
7. Do not use the removal tool for the http URL; the redirect handles it.

## Measurement

- **Search Console** (weekly): clicks, impressions, CTR and position per page and per query cluster; export monthly to keep more than 16 months.
- **Product**: the site promises no third-party analytics. Conversion can be counted first-party from the database without any new service: new accounts, saved projects and exports per day. A small owner-only report would do; it is not built yet.
- **Not used**: rank trackers, paid tools, invented baselines.

## What to expect

- Nothing here guarantees rankings or traffic. A new domain usually needs months, and links from other sites, before it ranks well for competitive terms.
- The http/https fix should consolidate the home page within a few recrawls; it removes a handicap rather than adding a boost.
- The new and deeper pages give Google more reasons to index the site's task pages; whether they rank depends on links and on how searchers respond.
- Expect the first measurable movement in long-tail queries (specific formats and workflows) before head terms such as "site analysis tool".
