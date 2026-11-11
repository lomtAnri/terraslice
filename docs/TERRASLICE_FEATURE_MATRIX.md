# Terraslice — feature matrix

Status as of 11 November 2026. Each feature is in exactly one class:

- **VERIFIED** — VERIFIED AND WORKING: implemented, and covered by automated tests that were run and passed (unit and/or end-to-end), and where stated checked by hand on real data.
- **PARTIAL** — IMPLEMENTED BUT NOT FULLY VERIFIED: the code exists and works in the paths tested, but some part has no automated test or real-world check.
- **EXTERNAL** — REQUIRES EXTERNAL CONFIGURATION: built, but needs the owner to supply an account, key, legal detail, price or licence.
- **NO** — NOT IMPLEMENTED.
- **BLOCKED** — cannot proceed without an outside action that is not available to the developer.

"New" marks work done in this round.

## Phase 1 — verification and security

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Clean install, typecheck, lint, build | VERIFIED | `TERRASLICE_FINAL_AUDIT.md` §1 |
| Unit test suite | VERIFIED | 219 passed (19 files) |
| End-to-end suite (Chromium, desktop + mobile) | VERIFIED | final run in the launch report |
| Firefox / Safari | NO | browsers could not be installed in the sandbox |
| Security headers, CSP, HSTS | VERIFIED | `next.config.ts`; served headers checked in e2e |
| Same-origin check on mutations | VERIFIED | `route()` wrapper; unit tests |
| Rate limits (auth in database, proxies in memory) | VERIFIED | `server.test.ts`, auth e2e |
| Secrets scan | VERIFIED | audit §2; nothing exposed, nothing to rotate |
| Shared rate-limit store across server instances | NO | in-memory per instance; fine for launch |

## Phase 2 — GIS, imports, layers, coordinate systems

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| DXF import (lines, polylines, splines, text, MTEXT, blocks, AcadNusx Georgian) | VERIFIED | `import.test.ts`, plan import e2e |
| DXF `\U+XXXX` text escapes | VERIFIED (new) | bug fix; round-trip test in `plan-sheet.test.ts` |
| GeoJSON, KML, KMZ, Shapefile (+ .prj) | VERIFIED | `import.test.ts`, studio e2e |
| CRS guess from numbers and file name (UTM zone, EPSG) | VERIFIED | `import.test.ts`, `plan-geo-import.test.ts` |
| Drawing placed on the map by its coordinates; area moved to it; parcel layer used | VERIFIED | `plan-geo-import.spec.ts`; checked by hand with a NAPR UTM38 DXF |
| Built-in EPSG list: WGS 84/ETRS89/NAD83 UTM, GDA MGA, Pulkovo 1942 GK zones, DHDN GK, CGCS2000, national grids (UK, FR, CH, NL, BE, PL, FI, SE, GR, NZ, KR), LAEA Europe | VERIFIED (new) | `epsg.test.ts`: grid origins and zone meridians; datum shifts within 0.003° |
| `.prj` naming a built-in EPSG code uses that code's definition (with datum shift) | VERIFIED (new) | `epsg.test.ts` |
| EPSG code / proj4 fields in the plan import dialog | PARTIAL (new) | conversion is unit-tested; the dialog fields are not covered by e2e |
| Any EPSG code via proj4 or WKT pasted by the user | VERIFIED | proj4 path in `import.test.ts` |
| Online EPSG lookup | NO | deliberately offline; the app points to epsg.io |
| DWG import | NO / EXTERNAL | needs a licensed converter (ODA or similar); never advertised |
| GeoTIFF / raster DEM import, GeoPackage, CSV points | NO | |
| OSM layers (buildings, roads, rail, water, vegetation, trees, land use, bridges) | VERIFIED | studio e2e, unit tests |
| Building colours on the map (type, height, floors, area, age, figure ground) with a legend that hides classes | VERIFIED (new) | `building-style.test.ts`, `buildings.spec.ts` |
| Pick a building and correct its category, floors, floor height, height, year; saved with the project and used by all views and exports | VERIFIED (new) | `geo.test.ts` (scene edits), `buildings.spec.ts` |
| Population density and street-use colours | NO | no reliable open data; not estimated |

## Phase 3 — terrain

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Elevation from Mapterhorn, AWS Terrain Tiles fallback, gap repair | VERIFIED | `dem-source.test.ts`, `dem-repair.test.ts`, `terrain-gaps.spec.ts`; real data checked in Guria |
| Contours with index lines and labels | VERIFIED | unit + e2e |
| Elevation, slope and aspect diagrams | VERIFIED | `analysis.test.ts`, studio e2e |
| Sections (profiles) with buildings and trees | VERIFIED | unit + e2e |
| Parcel height difference and average slope | VERIFIED | `parcel.test.ts`, studio e2e |
| Cut and fill to a balanced platform (parcel and buildable area) | VERIFIED (new) | `parcel.test.ts` (10 % slope wedge), studio e2e; labelled as an estimate |
| Cut and fill to a chosen level in the interface | PARTIAL (new) | function supports a level; the panel shows the balanced level only |
| Watersheds, flow accumulation, drainage lines | NO | |
| Survey-grade elevation | NO | global data; never described as survey grade |

## Phase 4 — solar

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Sun position, sunrise/sunset, sun paths (NOAA) | VERIFIED | `sun.test.ts` |
| 3D sun study with shadows on terrain, buildings, trees, bridges | VERIFIED | studio e2e |
| Insolation sheets (one panel per date) | VERIFIED | studio e2e |
| Shadow diagram (plan, level ground, ±3 h) | VERIFIED | `analysis.test.ts`, studio e2e |
| **Sun hours**: hours of direct sun per day on the ground, for a date or averaged over the year / Oct–Mar / Apr–Sep, shadows from terrain, buildings and tree crowns, share of open ground over a threshold | VERIFIED (new) | `sunlight.test.ts` (day length, shadow lengths, diagonal sun, self-shading slopes, crowns, north vs south of a block), `analysis.test.ts`, studio e2e |
| Sun hours including buildings drawn in the plan editor | NO | the plan's buildings are not yet in the analysis scene |
| Sun hours on façades and roofs | NO | ground only |
| Solar radiation (kWh/m²) with cloud climate | NO | sun hours are clear-sky |

## Phase 5 — urban analysis and accessibility

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Walking distance bands along the street network | VERIFIED | unit + e2e |
| Road noise (modelled estimate, labelled as such) | VERIFIED | unit + e2e |
| Land use, building use, building age, building heights | VERIFIED | unit + e2e |
| Wind rose from ERA5 hourly records (Open-Meteo) | VERIFIED | unit + e2e (mocked service) |
| Site figures (coverage, FAR, green share) | VERIFIED | unit + e2e |
| Distance to amenities (schools, shops, transit stops) | NO | |
| Public transport analysis | NO | |
| CFD wind simulation | NO | not claimed anywhere |

## Phase 6 — parcels and feasibility

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Draw, pick, edit a parcel; parcel from an imported layer | VERIFIED | unit + e2e |
| Street sides found automatically; setbacks; buildable area | VERIFIED | `parcel.test.ts`, studio e2e |
| Rules entered by the user (coverage, FAR, green, height, floors) with country naming presets | VERIFIED | unit + e2e; no official values are filled in |
| Capacity: largest footprint, floor area, floors needed | VERIFIED | unit + e2e |
| Earthworks estimate | VERIFIED (new) | see Phase 3 |
| Official zoning data for a parcel | NO | never fabricated |
| Cost estimates | NO | |

## Phase 7 — 3D and massing

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| 3D view of terrain, buildings, trees, bridges | VERIFIED | e2e |
| STL, OBJ, IFC, DXF 3D exports | VERIFIED | `export.test.ts`, e2e |
| Buildings from the plan editor with heights in the presentation view | VERIFIED | plan e2e |
| Generative massing options | NO | |

## Phase 8 — site plan editor

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Phase 1 editor (raster/PDF/DXF import, calibration, measure, autosave, fullscreen) | VERIFIED | `docs/SITE-PLAN-EDITOR.md` §3, plan e2e |
| Phase 2 drawing (dimensions, hatches, snaps, roads, parking incl. accessible bays, symbols, groups) | VERIFIED | §4, `plan-phase2` tests |
| Drawings in map coordinates | VERIFIED | §5 |
| **DXF export of the plan** in UTM metres, one CAD layer per plan layer | VERIFIED (new) | `plan-sheet.test.ts` (read back by the importer), `plan-phase2.spec.ts` |
| Offset command, parallel snap, distribute, select by type | NO | |
| Stairs and gate symbols, graphic presets, multiple layouts | NO | |
| DWG export | NO | |

## Phase 9 — export centre and reports

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Scene exports (DXF 2D/3D, SVG, PDF, STL, OBJ, IFC, GeoJSON) with README and CRS note | VERIFIED | unit + e2e |
| Section, insolation, analysis and plan sheets | VERIFIED | e2e |
| Export history (projects marked as exported, dashboard filter) | VERIFIED | studio e2e |
| Combined site report (one PDF with all chapters) | NO | |

## Phase 10 — AI

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Any AI feature | NO / EXTERNAL | needs a provider and a server-side key from the owner; nothing is simulated |

## Phase 11 — SaaS and billing

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Accounts: signup, login, email verification, password reset, sessions, account deletion | VERIFIED | auth, account and recovery e2e |
| Saved projects with files, duplicate, search, sort | VERIFIED | e2e |
| Email delivery | EXTERNAL | Resend key needed; locally mail goes to an outbox folder |
| Billing (Paddle checkout, webhook, plan limits) | EXTERNAL | code and unit tests exist; disabled until provider, prices, webhook secret and sandbox tests are set up by the owner |
| Prices | EXTERNAL | values in `plans.ts` are proposals awaiting the owner |
| Teams | NO | marked "planned" on the pricing page |

## Phase 12 — UI, SEO, production

| Feature | Status | Evidence / notes |
| --- | --- | --- |
| Responsive layout, no horizontal overflow on phones | VERIFIED | mobile e2e |
| Light/dark theme | VERIFIED | site e2e |
| Sitemap, robots, icons, social image, solution landing pages | VERIFIED | site e2e |
| Legal pages with the owner's company details | EXTERNAL | placeholders until `NEXT_PUBLIC_LEGAL_*` are set |
| PC deployment (Windows launcher) | VERIFIED | health check after each deploy |
| Vercel auto-deploy from GitHub | BLOCKED | GitHub must be linked in claude.ai Connectors by the owner |
| Custom domain, DNS | EXTERNAL | owner decision |
