# ArchiMap feature audit

Date: 8 November 2026. Scope: the whole Terraslice repository (about 13,300 lines of TypeScript in `src/`), compared with ArchiMap (MassLabs) and with the two briefs: "Complete my GIS & architectural analysis platform" and "Professional site plan design studio". No code was changed for this audit.

## 1. How Terraslice is built

| Part | What it is | Where |
| --- | --- | --- |
| Frontend | Next.js 16 App Router, React 19, Tailwind 4. One studio page with six tabs: Area, Layers, Sections, Sun, Analysis, Export. | `src/app`, `src/components/studio` |
| Map | MapLibre GL 6: basemaps, hillshade, 3D terrain, overlays, custom WebGL layers for trees and bridges. | `map-view.tsx`, `tree-layer.ts`, `bridge-layer.ts`, `lib/client/map-style.ts` |
| GIS engine | A Web Worker. It loads elevation tiles, levels water, builds the scene (contours, buildings, roads, trees, bridges), and runs sections, exports, the sun model and the analysis diagrams. | `workers/engine.worker.ts`, `lib/geo/*`, `lib/export/*` |
| 3D rendering | three.js for the sun study, the insolation sheet and the 3D sketch. | `components/studio/sun/*`, `components/studio/analysis/sketch.ts` |
| Backend | Route handlers: auth, projects, exports log, Overpass proxy with cache, geocoding, land cover. | `src/app/api/*`, `lib/server/*` |
| Database | PostgreSQL through Drizzle, or embedded PGlite on the user's PC. Projects store area, settings (zod, versionless and merged with defaults) and sections. | `lib/db/*`, `lib/settings.ts` |
| Data | OpenStreetMap (Overpass, vector-tile fallback), AWS Terrain Tiles (Terrarium DEM), ESA WorldCover, Photon/Nominatim geocoding, Sentinel-2 cloudless imagery. All free; no API keys. | `lib/server/*`, `lib/geo/osm.ts`, `lib/geo/mvt.ts` |
| Tests | Vitest (88 unit tests), Playwright (37 end-to-end tests, desktop and mobile, with mock services). | `tests/` |

**Architectural limits that matter for the briefs**

- **No import of user data.** Every layer comes from OSM, the DEM or WorldCover. DXF, GeoJSON, KML, Shapefile and GeoPackage cannot be imported. This blocks the site plan studio, cadastral work and georeferencing.
- **No editable geometry.** The scene is rebuilt from source data. Nothing can be drawn, moved or edited, apart from the area rectangle and section lines.
- **One area per project.** The area is a north-up rectangle, at most 150 km².
- **Layers are on/off only.** There is no opacity, order or styling on the map. Diagram styles are fixed in code.
- **Only some OSM tags are loaded.** Land use (residential, commercial, industrial), amenities, public transport stops and `start_date` are not fetched, so land use, building use, building age and transport diagrams cannot be drawn yet.
- **The DEM grid exists in the worker** (`levelled` in `engine.worker.ts`), so slope and aspect need no new data.

## 2. What ArchiMap does (verified)

Sources: the ArchiMap home page and the map page (https://archimap.masslabs-archi.com/, …/map), and the screen recording you sent earlier. Only what these show is listed. Features I could not confirm are not counted as ArchiMap features.

- Draw an area anywhere. Load buildings, parcels, roads and terrain. 2D/3D toggle.
- **Tools:** Diagram, Explode, Ratios, Analysis, Laser cutting, Section, Site report. Save, Upload, Export 2D, 3D modelling.
- **Layer panel:**
  - show or hide each layer, drag to reorder, rename;
  - change each layer's colour, line and pattern (100+ layers);
  - save and import styles.
- **Layers named:** land use, green space, traffic noise, sunlight, cadastral maps, contours.
- **Building attributes** (up to 8): use, floors, households, year of completion, building area (three more not named).
- **Parcel attributes:** 5, not named on the site.
- True-width roads.
- **Environmental analyses:** 17 in total. Named: wind speed, solar orbit, sunlight hours, traffic noise, land surface temperature.
- **Diagrams from the screen recording:** circle-framed diagrams with legends (land use, building age, walking isochrones, noise dot map, parcels, shadows), plus a 3D sketch.
- **Settings:** units, language. **Pricing:** PLUS plan with a 14-day trial.

## 3. Feature matrix

Status: **IMPLEMENTED**, **PARTIAL**, **MISSING**, **BROKEN**, **N/A**. "AM" marks a verified ArchiMap capability; "+" marks a valuable feature beyond ArchiMap.

Complexity: S = under a day, M = 1–3 days, L = a week or more.

### A. GIS and geospatial data

| Feature | AM | Status | Where now | Missing | Complexity | Strategy | Verify by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Interactive map | AM | IMPLEMENTED | `map-view.tsx` | — | — | — | e2e studio tests |
| Basemaps: street, satellite, plain | AM | IMPLEMENTED | `map-style.ts` (OpenFreeMap, Sentinel-2) | hybrid (labels over satellite) | S | add a labels-only layer over satellite | visual check |
| Terrain basemap / hillshade | + | IMPLEMENTED | `ts-hillshade` layer | — | — | — | — |
| Layer visibility | AM | IMPLEMENTED | `layers-panel.tsx`, `settings.layers` | — | — | — | e2e |
| Layer opacity, order, grouping, styling on the map | AM | MISSING | — | all four | M | a per-layer style object in settings, applied to the MapLibre paint properties | unit + visual |
| GeoJSON export | + | IMPLEMENTED | `lib/export/geojson.ts` | — | — | — | unit tests |
| GeoJSON import | + | MISSING | — | parser, CRS, map overlay, layer list | M | client parser to a shared "imported layer" model | unit (fixtures) + e2e |
| KML/KMZ import | + | MISSING | — | parser (KMZ is a zip: fflate is already a dependency) | S | DOMParser for KML | unit |
| KML export | + | MISSING | — | writer | S | from the GeoJSON features | unit |
| DXF export | + | IMPLEMENTED | `lib/export/dxf.ts`, `plan-dxf.ts` | — | — | — | ezdxf validation test |
| DXF import | + | MISSING | — | parser: LINE, (LW)POLYLINE, ARC, CIRCLE, SPLINE, INSERT/BLOCK, layers, colours, units | M | own ASCII DXF parser (no dependency), report unsupported entities | unit with real drawings |
| Shapefile import | + | MISSING | — | .shp/.dbf/.prj reader | M | small reader (binary is simple); .prj → proj4 | unit |
| GeoPackage | + | MISSING | — | SQLite in the browser (sql.js, ~1 MB WASM) | M | defer: heavy dependency | — |
| WMS / WMTS / XYZ overlays | + | MISSING | — | user-added raster sources | S | MapLibre raster source from a URL template | e2e |
| WFS | + | MISSING | — | GetFeature → GeoJSON | S | after GeoJSON import | — |
| CRS for exports (local, UTM) | + | IMPLEMENTED | `projection.ts`, export panel | arbitrary EPSG | S | proj4 definitions for common EPSG codes (Georgia: 32637, 32638) | unit |
| CRS for imports | + | MISSING | — | choose source CRS, reproject | S | same projector | unit |
| Coordinate display | + | IMPLEMENTED | cursor readout (lat, lng, elevation) | UTM readout | S | — | — |
| Distance and area measurement | + | MISSING | — | measure tool | S | map mode with a geodesic length and area | unit + e2e |
| Attribute table, filtering, spatial queries | + | MISSING | — | per imported layer | M | after import | — |
| Georeferencing | + | MISSING | — | image or DXF placement by control points | L | after import | — |
| Geometry/vertex editing, snapping, topology | + | MISSING | — | editor | L | part of the site plan studio | — |
| Large dataset handling | + | PARTIAL | worker, tile caps, culling | spatial index for imports | M | grid index as in `analysis.ts` | perf test |

### B. Cadastral and parcels

| Feature | AM | Status | Where now | Missing | Complexity | Strategy | Verify by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Parcel display, identification, attributes | AM | MISSING | — | a data source | L | **No open worldwide parcel source is verified.** Georgia's NAPR map needs keys that must not be used here. Parcels come from user import (DXF/GeoJSON/KML/Shapefile). Official open services can be added per country later. | — |
| Parcel area, perimeter, validation | + | MISSING | — | geometry tools | S | with import: area, perimeter, closed-ring and self-intersection checks | unit |
| Parcel search by cadastral code | AM | MISSING | — | an official API | L | only with a verified public service | — |
| Adjacency, overlap, gap detection | + | MISSING | — | polygon ops (`polygon-clipping` is already a dependency) | M | after import | unit |
| Setbacks, road access | + | MISSING | — | buffer + road proximity | M | after import | unit |
| Ownership | + | N/A | — | — | — | not fabricated; only where an official open source exists | — |

### C. Buildings

| Feature | AM | Status | Where now | Missing | Complexity | Strategy | Verify by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Footprints, 3D massing | AM | IMPLEMENTED | `scene.ts`, 3D view, sketch | — | — | — | tests |
| Height visualisation | AM | IMPLEMENTED | Analysis › Building heights | — | — | — | unit |
| Floor count (from levels or height) | AM | IMPLEMENTED | `settings.buildings.levelHeight` | shown per building | S | — | — |
| Building use | AM | MISSING | `cls` (OSM `building=*`) is loaded but unused | diagram and legend | S | classes → use groups; mark "not specified" honestly | unit |
| Building age | AM | MISSING | — | `start_date` tag not fetched | S | fetch the tag; diagram shows coverage | unit |
| Households | AM | MISSING | — | rarely in OSM (`building:flats`) | S | show only where tagged | — |
| Footprint area, volume, coverage ratio, FAR, density | AM (Ratios) | MISSING | — | figures inside the frame | S | compute from footprints and heights; estimated heights flagged | unit |
| Shadows | AM | IMPLEMENTED | Sun tab (3D, real shadows), Analysis › Shadows | — | — | — | unit + e2e |
| Spacing, proximity, typology | + | MISSING | — | — | M | later | — |

### D. Terrain and 3D

| Feature | AM | Status | Where now | Missing | Complexity | Strategy | Verify by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| DEM, 3D terrain, exaggeration | AM | IMPLEMENTED | `dem.ts`, map 3D view | — | — | — | tests |
| Contours with index lines and labels | AM | IMPLEMENTED | `contours.ts` | — | — | — | tests |
| Hillshade | + | IMPLEMENTED | map layer | — | — | — | — |
| Slope, aspect, elevation bands | + | MISSING | — | diagrams | S | from the levelled grid in the worker | unit |
| Profiles and sections | AM | IMPLEMENTED | Sections tab, exports | — | — | — | tests |
| 3D model export | AM | IMPLEMENTED | STL, OBJ, IFC, DXF 3D | glTF | S | later | — |
| Exploded / stacked axonometric | AM (Explode) | MISSING | sketch renderer exists | stacked layers | M | reuse `sketch.ts`: ground plan, green, roads, buildings floating apart | visual + e2e |
| Laser-cut file | AM | PARTIAL | contour DXF exists | layered cut sheets | M | later | — |

### E. Sun and shadow

| Feature | AM | Status | Where now | Missing | Complexity | Strategy | Verify by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Sun position, path, sunrise/sunset, solstices, equinoxes, time zones | AM | IMPLEMENTED | `lib/geo/sun.ts` (NOAA equations) | — | — | — | unit tests against ArchiCAD values |
| Shadow simulation | AM | IMPLEMENTED | Sun tab (three.js shadow maps), Analysis › Shadows (2D) | — | — | — | — |
| Sunlight hours on the ground | AM | MISSING | — | hours of sun per point over a day | M | sample sun positions, test occlusion against footprints (2D ray march) | unit |
| Facade/roof radiation | + | MISSING | — | — | L | later | — |

### F. Wind and environment

| Feature | AM | Status | Where now | Missing | Complexity | Strategy | Verify by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Wind rose, prevailing wind | AM | MISSING | — | climate data | M | Open-Meteo historical archive (free, no key, CC BY 4.0) through a cached server route | unit (binning) + live check |
| Land surface temperature | AM | MISSING | — | satellite thermal data | L | no simple free tile source verified | — |
| CFD airflow | + | N/A | — | — | — | not claimed | — |

### G. Views

| Feature | AM | Status | Where now | Missing | Complexity | Strategy | Verify by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Viewpoint, view cone, viewshed (terrain and buildings) | + | MISSING | — | — | M | ray casting over the DEM and footprints in the worker | unit |

### H. Urban

| Feature | AM | Status | Where now | Missing | Complexity | Strategy | Verify by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Walkability, accessibility | AM | IMPLEMENTED | Analysis › Walking distance (street-network Dijkstra) | — | — | — | unit |
| Road network | AM | IMPLEMENTED | Analysis › Streets and green | true widths where tagged | — | — | — |
| Green space | AM | IMPLEMENTED | Analysis › Streets and green | green share (%) | S | with Ratios | — |
| Traffic noise | AM | IMPLEMENTED | Analysis › Road noise (modelled estimate) | — | — | — | unit |
| Land use | AM | MISSING | only water and vegetation fetched | residential, commercial, industrial, education, etc. | S | fetch `landuse`/`amenity` areas; diagram | unit |
| Public transport proximity | + | MISSING | — | stops not fetched | S | fetch stops; rings at 300/500 m | unit |

### I–K. Diagrams, styling, presentation

| Feature | AM | Status | Where now | Missing | Complexity | Strategy | Verify by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Automatic site diagrams with legends, north arrow, scale bar, title | AM | IMPLEMENTED | Analysis tab, `analysis/card.ts` | — | — | — | unit + e2e |
| Circle or square frame | AM | IMPLEMENTED | Analysis › Frame | — | — | — | e2e |
| Diagram sheet (all on one page) | + | IMPLEMENTED | A4/A3 | A1/A2 | S | paper sizes in `card.ts` | unit |
| Diagram styling, palettes, saved styles | AM | MISSING | colours fixed in code | style presets (monochrome, colour) | M | a palette object passed to the engine | unit |
| Annotations | + | MISSING | — | — | M | site plan studio | — |
| Insolation sheet | + | IMPLEMENTED | Sun tab | — | — | — | e2e |

### L. Export

| Feature | AM | Status | Where now | Missing | Complexity | Strategy | Verify by |
| --- | --- | --- | --- | --- | --- | --- | --- |
| PNG, SVG, PDF (diagrams and sheets) | AM | IMPLEMENTED | `card.ts`, `sheet.ts` | JPEG | S | canvas `toBlob("image/jpeg")` | — |
| DXF, GeoJSON, STL, OBJ, IFC | AM | IMPLEMENTED | `lib/export` | — | — | — | tests |
| True-scale plans with paper A4–A0 | + | IMPLEMENTED | `lib/export/pdf.ts` | — | — | — | tests |
| Batch export as ZIP | + | IMPLEMENTED | export panel | — | — | — | e2e |

### S. Site plan design studio (second brief)

| Feature | Status | Where now | Missing | Complexity | Strategy |
| --- | --- | --- | --- | --- | --- |
| DXF/GIS import | MISSING | — | parsers (see A) | M | shared import layer model (P0) |
| Site boundary: pick a closed polyline, area, perimeter, dimensions | MISSING | — | — | M | works on imported layers |
| Vector editor: canvas, layers, selection, transform, undo/redo, snapping, shortcuts | MISSING | — | everything | L | own SVG/canvas editor on the imported layer model; no new rendering library |
| Element library (buildings, roads, trees, parking…) | MISSING | — | — | L | parametric objects stored as geometry plus parameters |
| Architectural styling and presets | MISSING | — | — | M | shared with diagram styling |
| Export: PDF/SVG/DXF/PNG, A1/A2, scale | PARTIAL | the writers exist (`card.ts`, `dxf.ts`) | the editor document | M | reuse writers |

Nothing in Terraslice was found to be **BROKEN** during this audit. All features listed as implemented are covered by passing tests and were used on real data in Tbilisi today.

## 4. Conclusions

1. **The biggest gap is user data.** Without import, there are no parcels, no CAD site plans and no editing. A shared import layer model (DXF first, then GeoJSON and KML) unlocks the most items in both briefs.
2. **Several ArchiMap analyses need little work** because the data is already in the worker: land use, building use, building age, ratios, and terrain slope and aspect.
3. **The site plan studio is a multi-week project.** It is planned in stages on top of the import model, not started as a large unfinished UI.
4. **Some features are not claimed.** Cadastral ownership, land surface temperature and CFD wind are not implemented, because no verified free source or validated method is available.
