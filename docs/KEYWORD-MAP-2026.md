# TOPOLUMA keyword map — November 2026

The full map, one row per keyword, is in [`keyword-map-2026.csv`](./keyword-map-2026.csv) (41 rows: intent, target URL, role, volume note, Search Console figures, title, H1, supporting content, internal links, conversion objective, status).

## Data honesty

- **Search volumes.** The only volumes in this map are the three third-party estimates from the LeadOS report (contour lines generator online 831, site analysis tool for architects 1,200, how to get topographic data for a site 632). They are estimates, not measured, and are marked as such. Every other row says "not measured". No volume was invented.
- **Search Console.** Impressions and positions are from the `sc-domain:topoluma.com` Performance report for 13–16 November 2026 (24 clicks, 82 impressions in total). Four days of data for a new site is too little to rank keywords by; it is used only to see which queries already reach which page.
- **SERP checks** (18 November 2026, web search): "contour lines generator online" returns tools (Equator pages, OpenTopography's contour tool, a QGIS plugin, small web tools); "site analysis tool for architects" returns listicles and large tools (Autodesk Forma, TestFit); "how to get topographic data for a site" returns scattered documentation and data portals, with no clear answer page — the best gap of the three.

## One page per intent

| Cluster | Main page | Its job | Pages that support it |
|---|---|---|---|
| A Contours | `/solutions/contour-line-generator` | the tool: contour lines online, to DXF/PDF/SVG/GeoJSON | topographic-map-generator (printable maps), guides on DXF export, DEM to DXF, contour interval |
| B Site analysis | `/solutions/architectural-site-analysis-software` (H1 now "Site analysis tool for architects") | the diagrams of a site analysis board | gis-site-analysis-tool, sun-path-analysis-tool, architectural-shadow-analysis, **massing-feasibility-study-tool (new)**, cad-site-plan-generator |
| C Topographic data | **`/guides/topographic-data-for-a-site` (new)** | which data at which project stage, and how to get it | free-dem-elevation-data-sources (which dataset), /data-sources (what TOPOLUMA uses) |
| D 3D terrain | `/solutions/3d-terrain-generator` and `/solutions/terrain-analysis-software` | 3D model of the ground; reading the slope | **elevation-profile-tool (new)**, 3d-terrain-model-export, 3D printing guide |
| E GIS/CAD | `/solutions/cad-terrain-export`, `/solutions/dxf-site-plan-export` | getting the site into a given program | Revit/ArchiCAD guide, TopoExport comparison |

## Cannibalisation rules

1. **contour-line-generator vs topographic-map-generator.** Contour = the lines and their CAD/GIS use. Topographic map = a printable, to-scale map with all layers. Titles, H1s and FAQs already differ; keep "contour map generator" on the contour page and "printable topographic map" on the map page.
2. **terrain-analysis-software vs elevation-profile-tool.** Terrain analysis = slope, aspect, contours and the whole plot. Elevation profile = a line, its profile and its section drawing/CSV. The terrain page now links to the profile page first.
3. **free-dem guide vs topographic-data guide.** The DEM guide compares datasets. The new guide decides between a survey, lidar, municipal data and global models by project stage, and links to the DEM guide for the dataset choice. "DEM vs DSM vs DTM" stays a section of the DEM guide (no separate page).
4. **architectural-site-analysis vs massing-feasibility.** Analysis = the existing site. Feasibility = what can be built on it. "development site analysis software" is mapped to the feasibility page because the searcher wants yield, not diagrams.
5. **No location pages, no per-program pages yet.** Equator publishes many of both. TOPOLUMA's data is the same everywhere, so location pages would be near-duplicates. A per-program guide is added only when its import steps are tested (Rhino/SketchUp/Blender is next).

## Titles and H1s changed in this round

| URL (unchanged) | Before | After |
|---|---|---|
| `/` H1 | Terrain intelligence for every site. | Site analysis, contours and 3D terrain for any site. |
| `/features` H1 | Features | Features: terrain, site analysis, site plans and massing in one browser tool |
| `/solutions/architectural-site-analysis-software` H1 / title | Architectural site analysis software | Site analysis tool for architects / "Site analysis tool for architects: diagrams from open data" |
| `/solutions/contour-line-generator` title | Contour line generator | Contour line generator online: contours to DXF, PDF and SVG (H1 unchanged) |

No URL was changed or removed.
