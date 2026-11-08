# Feature implementation roadmap

Based on `ARCHIMAP_FEATURE_AUDIT.md`. Each item is done when it works on real data, has tests, and is listed in `IMPLEMENTATION_PROGRESS.md`.

## P0: critical missing features

These unlock the most items in both briefs, or close verified ArchiMap gaps cheaply.

| # | Feature | Why first | Depends on |
| --- | --- | --- | --- |
| P0.1 | **Import of user data: DXF, GeoJSON, KML/KMZ.** Includes a source CRS choice (UTM, local, WGS 84, EPSG presets), imported layers on the map (visibility, colour, opacity), an unsupported-entity report and per-layer statistics. | Foundation for the site plan studio, cadastral parcels and georeferencing. | proj4 (already a dependency) |
| P0.2 | **Measure tool:** distance, path length, area and perimeter on the map. | Basic GIS tool that is missing. | — |
| P0.3 | **New analysis diagrams from existing data:** land use, building use, building age, terrain slope, aspect, elevation. | Verified ArchiMap layers; the data is already in the worker or one Overpass tag away. | Overpass query additions |
| P0.4 | **Site figures (ArchiMap "Ratios"):** footprint area, coverage ratio, gross floor area, FAR, green share and building count inside the frame, with estimated heights flagged. | Verified ArchiMap tool; cheap. | — |

## P1: high-value architectural and GIS features

| # | Feature | Depends on |
| --- | --- | --- |
| P1.1 | **Site plan studio, stage 1:** editor canvas over the imported layers. Pan/zoom, select, move/rotate/scale, delete/duplicate, undo/redo, layers panel (visibility, lock, opacity, order), and drawing of polylines, rectangles and text. **Done** (Plan tab), with typed lengths and snapping. | P0.1 |
| P1.2 | **Site boundary from a closed polyline:** area, perimeter, dimensions, clip mask. | P0.1, P1.1 |
| P1.3 | **Exploded axonometric diagram:** stacked ground, green, roads, buildings. | sketch renderer |
| P1.4 | **Wind rose from Open-Meteo historical data,** with a cached server route. **Done.** | network on the user's PC |
| P1.5 | **Diagram style presets:** monochrome, colour, presentation. | — |
| P1.6 | **A1/A2 paper and JPEG output for sheets.** **Done.** | — |
| P1.7 | **Shapefile import** (.shp/.dbf/.prj). **Done.** | P0.1 |
| P1.8 | **Imported files saved with the project.** **Done.** | P0.1 |

## P2: advanced analysis

| # | Feature |
| --- | --- |
| P2.1 | Sunlight hours on the ground: hours of direct sun per point over a day. |
| P2.2 | Viewshed from a viewpoint over terrain and buildings. |
| P2.3 | Public transport proximity: stops and walking rings. |
| P2.4 | Site plan studio, stage 2: element library (parametric buildings, roads, parking, trees), snapping (endpoint, midpoint, intersection, perpendicular), dimensions. |
| P2.5 | Site plan studio, stage 3: styling presets, hatching and patterns, export to PDF/SVG/DXF/PNG at scale (A1/A2). |
| P2.6 | Parcel tools on imported parcels: adjacency, overlaps, gaps, setbacks, road access. **Partly done:** single-parcel analysis (sides, street fronts, setbacks, buildable area, planning limits with per-country rule names, metric/imperial) is in the Parcel tab. Corner editing is done too. Still open: adjacency, overlaps and gaps between several parcels. |
| P2.7 | XYZ/WMS overlays from user URLs. |

## P3: optional

- GeoPackage (sql.js), glTF export, KML export, hybrid basemap labels, georeferencing of images, attribute tables, laser-cut sheets, an official cadastral service per country once a public, keyless source is verified.

## Not planned (not claimed)

- Cadastral ownership data: no open legal source.
- Land surface temperature: no verified free tile source.
- CFD wind simulation: would need a validated solver.
