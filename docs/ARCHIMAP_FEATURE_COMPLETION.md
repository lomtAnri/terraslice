# ArchiMap feature completion

Where Terraslice stands against the verified ArchiMap capabilities (see `ARCHIMAP_FEATURE_AUDIT.md` §2). Updated 8 November 2026.

| ArchiMap capability | Terraslice | Notes |
| --- | --- | --- |
| Draw an area anywhere, load buildings, roads and terrain | Done | Rectangle up to 150 km²; OSM and AWS terrain. |
| Parcels (cadastral maps, 5 attributes) | Partial | Via import (DXF/GeoJSON/KML) or drawn on the map. No open worldwide parcel source is verified; Georgia's NAPR service needs keys and is not used. Beyond ArchiMap: the Parcel tab works out sides, street fronts, setbacks, the buildable area and planning limits (coverage, FAR, green, height, floors) under the rule names of 10 countries. |
| 2D / 3D | Done | Map 3D view, 3D sun study, 3D sketch. |
| Diagram | Done | 13 diagrams in a circle or square frame with legend, north arrow and scale bar; single cards and sheets. |
| Explode | Not yet | Roadmap P1.3 (exploded axonometric). |
| Ratios | Done | Site figures: coverage, estimated floor area and FAR, green share, street length. |
| Analysis: sun path, sunlight, shadows | Done (sunlight hours: not yet) | NOAA sun positions, real-time shadows, insolation sheet, shadow diagram. Hours of sunlight per point: P2.1. |
| Analysis: traffic noise | Done | Modelled estimate, labelled as such. |
| Analysis: wind speed | Done | Wind rose from five years of hourly ERA5 wind (Open-Meteo), year or season, 6 speed bands. |
| Analysis: land surface temperature | Not planned | No verified free source. |
| Land use, green space, contours | Done | |
| Building attributes: use, floors, year, area | Done | Use, floors and year where OSM has them, with coverage stated. Households: rarely mapped, not shown. |
| True-width roads | Partial | Width tags and lanes are used for 3D bridge decks; the plan diagrams use widths by road class. |
| Section | Done | Sections tab with DXF/PDF/SVG/CSV. |
| Laser cutting | Partial | Contours in DXF; no layered cut sheets yet. |
| Site report | Partial | The all-diagrams sheet with notes and figures; no multi-page report. |
| Layer panel: show/hide, reorder, rename, colour/line/pattern styles, saved styles | Partial | Map layers: show/hide; imported files: per-layer show/hide and colour, plus opacity. Reordering and diagram style presets: P1.5. |
| Export 2D / 3D modelling | Done | DXF, PDF, SVG, PNG, GeoJSON, STL, OBJ, IFC. |
| Upload | Done (new) | DXF, GeoJSON, KML/KMZ and shapefile import, saved with the project. |
| Units, language settings | Partial | Metric only; English UI. |

## Beyond ArchiMap (already in Terraslice)

- True-scale plans with title blocks.
- Georeferenced IFC.
- Sections with buildings and trees behind the cut.
- A walking-distance network analysis.
- An insolation sheet in the ArchiCAD style.
- Generated woodland from ESA WorldCover.
- Bridges and flat water in 3D.
- Project saving with a dashboard.

## Site plan studio (second brief)

Stage 1 is done: the Plan tab.

| Brief item | Status | Notes |
| --- | --- | --- |
| Import (DXF, GeoJSON, KML/KMZ, shapefile) | Done | DWG, SVG, GeoPackage, PDF and image underlays: not yet. |
| Imported drawing editable | Done | "Edit in the plan" copies a file into one editable layer per file layer, in its colours; the original file and its coordinates stay unchanged. |
| Parcel and site boundary | Done | Parcel tab (draw, pick, edit corners, area, perimeter, sides); shown under the plan. Clipping mask: not yet. |
| Editor: canvas, toolbars, layers and properties panels, selection, zoom and pan, grid, snap controls, coordinates, undo/redo | Done | Canvas 2D, metres on a local plane with a fixed geographic origin. |
| Drawing tools | Done | Line, polyline, closed shape, rectangle, circle, text. |
| Transform, copy/paste, delete, duplicate, opacity, rotation, scaling, mirror, bring forward/send back | Done | Rotation and scaling by value in the panel; on-canvas rotate and scale handles are stage 2. |
| Group/ungroup, align, distribute, clipping, select by type | Not yet | Stage 2. |
| Layers: visibility, lock, opacity, rename, reorder, delete, colour | Done | Duplicate and grouping of layers: stage 2. |
| CAD precision: units in metres, typed lengths, angles and offsets, endpoint, midpoint, edge and grid snapping, angle steps | Done | Intersection, perpendicular and parallel snapping: stage 2. |
| Element library | Partly done | Buildings with roofs, four tree kinds, tree rows, parking rows, nine ground finishes. Still to come: furniture, play equipment, gates, stairs, saved custom symbols. |
| Styling | Partly done | Masterplan presentation: textures, trees, roofs, soft shadows, grain, colour and brightness. Still to come: more presets (landscape, competition, monochrome), hatching, saved presets. |
| Export of the plan | Done (raster) | PNG, JPEG and PDF (image) on A4–A1 at scale. Vector PDF, SVG and DXF of the plan: next. |
| Automatic site plan generation | Not started | Nothing is generated without the user; the parcel analysis gives the limits. |
