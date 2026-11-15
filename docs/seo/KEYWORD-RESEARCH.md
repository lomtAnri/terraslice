# TOPOLUMA — keyword research and keyword map

Date: 16 November 2026.

## How this was done, and what it does not include

- Keywords come from what TOPOLUMA actually does (contours, 3D terrain, CAD/BIM export, sections, site analysis, sun and shadow), from the wording people use in the forums and tools that rank for these tasks, and from Google's own results.
- **Competition** is what we saw on google.com (English, United States) on 15–16 November 2026: who is in the top 10. It is a description of the results page, not a score.
- **No search volumes are given.** We have no access to a keyword volume tool, and inventing volumes would be worse than none. Two free ways to add them later, both needing the owner's sign-in: the Performance report in Google Search Console (real impressions for queries TOPOLUMA already appears for) and Google Keyword Planner (needs a Google Ads account; no campaign or payment is needed to see ranges — but creating the account is the owner's decision).
- **Priority** combines how well the page answers the intent, how beatable the current results look, and how close the searcher is to using the studio.

Intent: **T** transactional/tool (wants to do it now) · **C** commercial (comparing tools) · **I** informational (wants to understand or learn how) · **N** navigational (brand).

---

## 1. Keyword map

### Contour lines and topographic maps

| Keyword | Intent | Target URL | Who ranks now (16 Nov) | Priority | Content requirements |
|---|---|---|---|---|---|
| contour line generator | T | /solutions/contour-line-generator | contourmapcreator, contourmap.app, topolines.app, TopoExport, contourmapgenerator, a Figma plugin, Equator, USGS, axismaps | High | Interval range, index lines, labels, DXF at elevation, screenshot, accuracy limits, FAQ ✔ |
| contour map generator / create contour map online | T | /solutions/contour-line-generator | similar to above | High | Same page; "online", "any area" in intro ✔ |
| topographic map generator | T | /solutions/topographic-map-generator | contourmapcreator, contourmap.app, TopoExport, USGS topoBuilder, freetopomaps, contourmapgenerator, axismaps | Medium | Scales, paper sizes, vector PDF/SVG, not an official map ✔ |
| export contour lines to dxf / contours to autocad | T/I | /guides/export-contour-lines-to-dxf | (not checked individually) | High | Step-by-step workflow, layers, units, coordinates ✔ |
| contour interval for site plan / choosing contour interval | I | /guides/choosing-contour-interval | (not checked) | Medium | Scale table, spacing rule ✔ |
| contours civil 3d surface | I | /guides/export-contour-lines-to-dxf | (not checked) | Medium | Civil 3D section; could be expanded |

### 3D terrain

| Keyword | Intent | Target URL | Who ranks now (16 Nov) | Priority | Content requirements |
|---|---|---|---|---|---|
| 3d terrain generator | T | /solutions/3d-terrain-generator | 3d-map-generator.com, maps3d.io, TouchTerrain, TopoExport, TerraPrinter, PrintPal, Reddit, World Machine | High | Real-data (not procedural) framing, 3D screenshot, formats, FAQ ✔ |
| online terrain generator | T | /solutions/3d-terrain-generator | TopoExport, 3d-map-generator, mapgen4 (procedural), TouchTerrain, YouTube, elasticterrain, PrintPal, Azgaar (procedural), Reddit | Medium | Mixed intent: many want *procedural* game terrain. Do not chase that intent |
| 3d terrain export / 3d terrain model export | T | /solutions/3d-terrain-model-export | TopoExport, maps3d, Reddit (QGIS), TouchTerrain, ArcGIS, GIS SE | High | STL vs OBJ vs IFC, exaggeration rules ✔ |
| terrain model for blender / sketchup terrain from real data | T/I | /solutions/3d-terrain-generator (OBJ FAQ) | (not checked) | Medium | Candidate for a dedicated guide when GSC shows impressions |
| terrain stl 3d printing / 3d print topographic map | T/I | /guides/3d-print-terrain-model-stl | TerraPrinter, TouchTerrain, txarlifactory, Printables, Reddit, MyMiniFactory, printablescenery, MSU library guide | High | Scale maths, base, exaggeration, slicer settings ✔ |

### CAD and BIM

| Keyword | Intent | Target URL | Who ranks now (16 Nov) | Priority | Content requirements |
|---|---|---|---|---|---|
| terrain to cad | T | /solutions/cad-terrain-export | CADMapper, TopoExport, Autodesk tutorial, SketchUp forum, PLEXEARTH, Reddit, Equator | High | One section per program, coordinates, README ✔ |
| export terrain to autocad | T/I | /solutions/cad-terrain-export, /guides/export-contour-lines-to-dxf | Autodesk Marketplace, SCALGO, TopoExport, Autodesk forums, YouTube, cad-earth, Esri | High | AutoCAD/Civil 3D steps ✔ |
| topographic cad software | C | /solutions/cad-terrain-export | TopoExport, Autodesk, CADMapper, USGS, Reddit, Trimble, Equator | Medium | Hard: vendor authority. Keep as secondary |
| dxf site plan / site plan dxf download | T | /solutions/dxf-site-plan-export | (not checked) | High | Layer list, units, programs ✔ |
| revit toposolid from contours / topography revit import | I | /guides/terrain-ifc-revit-archicad | (not checked) | High | Revit 2024+ Toposolid, older Toposurface ✔ |
| archicad terrain mesh from dxf | I | /guides/terrain-ifc-revit-archicad | (not checked) | Medium | ✔ |
| ifc terrain / georeferenced ifc site | I | /guides/terrain-ifc-revit-archicad | (not checked) | Low | IFC map conversion ✔ |

### Elevation data (DEM)

| Keyword | Intent | Target URL | Who ranks now (16 Nov) | Priority | Content requirements |
|---|---|---|---|---|---|
| dem to dxf | I/T | /guides/dem-to-dxf-contours | aicadgis, GIS SE, reaconverter, Reddit r/gis, Propeller, freegeographytools, basemappr, Esri Community | High | QGIS method + TOPOLUMA method ✔ |
| dem to obj | I/T | (future guide or section) | GIS SE, reaconverter, aicadgis, GitHub dem2obj, PhotoModeler, QGIS DEMto3D, OpenDroneMap | Medium | Add an OBJ section to the DEM guide or a short guide, only if distinct |
| free dem data / where to download elevation data | I | /guides/free-dem-elevation-data-sources | (not checked) | High | Dataset table, licences, DSM vs DTM ✔ |
| copernicus dem vs srtm / fabdem vs copernicus | I | /guides/free-dem-elevation-data-sources | (not checked) | Medium | ✔ |
| dsm vs dtm | I | /guides/free-dem-elevation-data-sources#dsm-dtm | (not checked) | Low | Section, not a separate page (avoids thin duplication) |

### Site analysis

| Keyword | Intent | Target URL | Who ranks now | Priority | Content requirements |
|---|---|---|---|---|---|
| architectural site analysis software / site analysis tool architecture | C/T | /solutions/architectural-site-analysis-software | (not checked) | High | Diagram list, data sources, FAQ ✔ |
| site analysis diagrams | I | same | (not checked) | Medium | Could gain a gallery of real diagram outputs |
| sun path diagram for a site / sun path analysis | T | /solutions/sun-path-analysis-tool | (not checked) | Medium | Page still short — needs a screenshot and FAQ |
| shadow analysis architecture online | T | /solutions/architectural-shadow-analysis | (not checked) | Medium | Page still short — needs a screenshot and FAQ |
| terrain analysis / slope analysis site | T | /solutions/terrain-analysis-software | (not checked) | Medium | ✔ |
| gis site analysis without gis | T | /solutions/gis-site-analysis-tool | (not checked) | Low | Short page; add FAQ later |

### Brand and comparison

| Keyword | Intent | Target URL | Status | Priority |
|---|---|---|---|---|
| topoluma | N | / | #1 on google.com en-US (15 Nov) | Keep |
| topoluma studio | N | /studio | (not checked) | Keep |
| topoexport alternative | C | /compare/topoluma-vs-topoexport | Not in top 9 (15 Nov); page submitted | High |
| topoexport vs … / sites like topoexport | C | /compare/topoluma-vs-topoexport | (not checked) | Medium |
| cadmapper alternative | C | (no page) | — | Only if a genuine, fair comparison can be written from public facts |

✔ = the target page now covers the content requirements.

## 2. Keywords deliberately not targeted

- **Procedural/fantasy terrain** ("fantasy map generator", "terrain generator for games"): different intent; TOPOLUMA uses real data.
- **Surveying services** ("topographic survey near me"): TOPOLUMA is not a survey and must not suggest it is.
- **One page per city or country** ("contour map of Tbilisi", "Paris DXF"): would be hundreds of near-identical pages — exactly the thin, automatically generated content the project rules forbid.

## 3. Long-tail questions worth answering on existing pages

These are phrased the way people ask in forums. They belong inside existing pages (as FAQ answers or guide sections) rather than as new pages.

- Why are my contours wavy in forests? → DSM vs DTM (free DEM guide, contour FAQ)
- How do I scale a DXF from metres to millimetres? → DXF FAQ
- What base thickness for a terrain print? → 3D printing guide
- Can I get terrain in UTM coordinates? → CAD terrain FAQ
- Does Revit keep the IFC position? → Revit/ArchiCAD guide
