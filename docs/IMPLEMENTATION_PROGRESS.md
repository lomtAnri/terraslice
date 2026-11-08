# Implementation progress

Updated 8 November 2026. Each line was tested as shown; nothing is listed as done without a test.

## Completed

| Roadmap item | What was built | Where | Tests |
| --- | --- | --- | --- |
| P0.1 Import of user data | DXF, GeoJSON, KML and KMZ readers (see the DXF details below the table); coordinate system choice with a guess and its reason; reprojection to the map with the original coordinates kept; Layers-tab panel (visibility and colour per layer, opacity, zoom to file, set the area around the file, remove); map layers for fills, lines, points and texts sized in metres. | `src/lib/import/*`, `import-panel.tsx`, `map-view.tsx` (`syncImports`), `studio.tsx` | 11 unit tests (a hand-made DXF with every entity type; a round trip of Terraslice's own DXF plan; GeoJSON with an EPSG code; KML styles, folders and data; KMZ; UTM/mm/local projections). 1 end-to-end test (UTM DXF, layer toggles, wrong CRS error, GeoJSON, DWG refusal). |
| P0.2 Measure tool | Distance, path length, area and perimeter on the map; click the first point to close, double-click to finish, Esc to clear. | `lib/geo/measure.ts`, `map-view.tsx`, `studio.tsx` | Unit tests (1° of latitude, 100 m square, formatting); end-to-end test (draws a closed shape and reads the area). |
| P0.3 New analysis diagrams | Land use (new Overpass tags `landuse`, selected `amenity`/`leisure` areas; vector-tile fallback reads the `landuse` layer), building use (`building:use`, `amenity`, `shop`, `office`, `tourism`), building age (`start_date`), elevation bands, slope (%), aspect. The use and age diagrams say how many buildings have the tag. | `lib/geo/osm.ts`, `mvt.ts`, `scene.ts` (`landuse`, building `use`/`year`/`levels`), `lib/geo/analysis.ts` | Unit tests (OSM tag parsing, use/age legends and counts, terrain diagrams on flat, tilted and synthetic hills); end-to-end test draws all 13 diagrams. |
| P0.4 Site figures (ratios) | Frame area, buildings, footprint (clipped to the frame), coverage, estimated floor area and FAR (mapped floors or height ÷ level height), average floors, share of mapped heights, green share (union of vegetation clipped to the frame), street and path length. Shown in the Analysis panel and on the sheet. | `siteFigures()` in `analysis.ts`, worker `figures` request, `analysis-panel.tsx` | Unit test with exact expected areas (square and circle frames); end-to-end test reads coverage and FAR. |
| Parcel analysis (worldwide; beyond ArchiMap, and stage 0 of the site plan studio) | Draw a parcel or pick it from an imported file. Measures area, perimeter, sides, bearings and angles. Front/side/rear sides found from OSM streets (or set by hand). Buildable area after per-side setbacks (capsule subtraction, so concave shapes work). Limits from coverage, FAR, green, height and floors, with rule names per country (Generic, Georgia K-1/K-2/K-3, US, UK, Germany GRZ/GFZ, France, Japan, Korea, China, India) and percent or ratio formats. Metric/imperial. Existing buildings and terrain slope on the parcel. Saved in project settings; drawn on the map and on the analysis diagrams. | `lib/geo/parcel.ts`, `parcel-panel.tsx`, worker `parcel` request, `map-view.tsx` (draw-parcel and pick-parcel modes, parcel layers), `settings.parcel` | 9 unit tests (sizes, street detection, rear, setbacks on rectangle and L shapes, limits and conflicts, existing buildings, slope, presets, units). 1 end-to-end test (draw, rules under three names, setbacks, manual sides, imperial, diagram legend, pick from KML with the expected area). |
| Imports saved with the project | Each import's placement and style live in the project settings; the file itself is stored gzip-compressed in a `project_files` table (up to 20 files, 60 MB each, 200 MB per project), uploaded when the project is saved, fetched and read again when it opens, pruned when removed, copied when the project is duplicated, and carried over the sign-in page in IndexedDB. | `settings.imports`, `project_files` + migration 0001, `api/projects/[id]/files/[fileId]`, `lib/client/project-files.ts`, studio | Unit: settings keep valid entries and drop broken ones. End-to-end: import, save, reopen with the same opacity. PGlite storage checked by script. |
| Shapefile import | .shp (points, multipoints, lines, polygons with holes, Z/M variants read in 2D), .dbf attributes with .cpg code page, .prj as WKT (WGS 84 and UTM zones recognised; other systems through proj4, feet included). Loose parts are zipped into one import; a .zip of one DXF/GeoJSON/KML also works. | `lib/import/shapefile.ts`, `bundleShapefiles` | 3 unit tests (holes, attributes, UTM, WGS 84, US feet, missing parts), 1 end-to-end step. |
| Parcel corner editing | Drag corners, add one from a side's midpoint, double-click to remove, Undo (button and Ctrl/Cmd+Z); hand-set side kinds follow their sides. | `map-view.tsx` edit-parcel mode, `parcel-panel.tsx`, studio | End-to-end: add, drag, remove, undo twice back to the original area. |
| Wind rose diagram | Five past years of hourly ERA5 wind (Open-Meteo archive, 10 m), counted per month, 16 directions and 6 speed bands, cached per 0.1° cell for a year; rose for the year or a season over a pale site plan, with calm share, prevailing direction and mean speed in the note. | `lib/geo/wind.ts`, `lib/server/wind.ts`, `api/wind`, `analysis.ts` | 2 unit tests, end-to-end against a stand-in weather service. |
| A2/A1 sheets and JPEG | Analysis and insolation sheets on A4–A1; JPEG next to PDF, PNG and SVG; raster resolution capped near 8,000 px; fixed line weights scale with the paper. | `lib/client/paper.ts`, `analysis/card.ts`, `sun/sheet.ts` | Unit: A1/A2 layout and line weights. End-to-end: A2 sheet as JPEG and SVG. |
| Site plan editor, stage 1 (Plan tab) | Canvas 2D editor in metres around a fixed geographic origin, over the generated site (buildings, streets, water, green, contours), the parcel and buildable area, and imported files. Tools: select, pan, line, polyline, closed shape, rectangle, circle, text. Typed lengths (12.5), lengths with angles (12.5<30), offsets (3,4), rectangle sizes (20,12) and radii; Shift for 15° steps, squares and straight moves. Snapping to corners, midpoints, centres, edges and the grid, including the parcel, buildings and files. Click, Shift-click, window and crossing selection; move by drag; corner editing (rectangles stay rectangles; side midpoints add corners); delete, duplicate, copy/paste, select all, nudge; rotate, scale and mirror by value; order; undo/redo (100 steps, slider changes merged). Layers: add, rename, delete, show, lock, colour, opacity, order, active. Properties: layer, line colour, weight and type, fill and its opacity, opacity, text, height and angle, radius, measured length, perimeter and area. Imported files can be copied into editable layers. Saved with the project. | `lib/plan/model.ts`, `components/studio/plan/plan-editor.tsx`, `plan-panel.tsx`, studio (history, actions, underlay, file copy), `settings.plan` | 8 unit tests (measures, hit testing, window and crossing selection, transforms, angle steps, typed lengths, snapping order and speed on 100,000 points, saved plans). End-to-end: rectangle and polyline from typed sizes with checked areas and lengths, delete/undo/redo, move, style, duplicate, select all, a new layer, a circle, a locked layer, text, a file copied in, saved and reloaded. |
| Site plan editor, stage 2 (masterplan style) | Buildings with height and hipped (inset faces up to the ridge) or flat roofs; trees in four kinds; rows of trees along a path at a spacing; parking rows with bay width, depth and side; ground finishes (grass, meadow, paving, gravel, asphalt, water, sand, wood, soil) for any closed shape; tool sizes in an options bar; site elements go to their usual layer. Presentation view: procedural textures fixed to the ground with a smooth version when zoomed out and large patches against repetition, tree canopies lit from the light side, shaded roofs, blurred see-through shadows of buildings and trees (OSM heights for the surroundings), styled roads, parks, woods with their trees and water, paper grain, colour and brightness; drawn once per view and moved while panning. Download of the drawing or presentation on A4–A1 at a scale or fitted, 150–300 dpi, with title, scale bar and north, as PNG, JPEG or PDF (image in a PDF, stated in the panel). | `lib/plan/model.ts` (parkingRow, alongPath, hipRoof, shadowOffset, prismShadow), `plan/render.ts`, `plan/export.ts`, `plan-editor.tsx`, `plan-panel.tsx`, studio underlay scene | 5 unit tests (parking bays and sides, tree spacing round corners, hipped roofs on a rectangle and an L, shadow direction, saved settings). End-to-end: building from typed sides with height, lawn, conifers, a 10 m row of six trees, parking from 10 to 8 bays, presentation light, JPEG at 1:500 and PDF. |
| Site plan editor: rotate and clear the surroundings | Rotate tool (O) as in AutoCAD: pick the shapes or click one, click a snapped base point, the shapes turn live with the mouse (angle from east, Shift for 15° steps), a typed angle overrides the mouse, a click or Enter finishes and returns to Select, Esc cancels; locked layers are skipped; one undo step. Eraser (X): a dragged box or a click on one tree makes a "cleared area" shape (trees, buildings or both) on the Landscape layer; the underlay and the presentation leave out generated trees and OSM buildings inside visible cleared areas; the area is drawn hatched in the drawing view and not at all in the presentation; its kind can be changed in the panel. | `lib/plan/model.ts` (clear kind, `clearing`, `ringCenter`), `plan-editor.tsx` (rotate and erase), `plan-panel.tsx`, `plan/render.ts`, studio underlay | 1 unit test (cleared areas by kind, hidden layers). End-to-end: rotate by mouse with Shift (45°), Esc, typed 90° with the area unchanged and undo; a box cleared over the generated trees in the presentation, then undone. |
| Production round 1 (9 Nov 2026) | Audit; email change needs the password; per-IP limits on anonymous data endpoints; password reset and email confirmation (hashed single-use tokens, mailer with outbox/Resend); HSTS and COOP; redacted JSON logs with request ids; richer health check; vector PDF/SVG site plan with A0, 1:50–1:10,000, dpi presets, fit and dpi warnings, layer selection, transparent PNG, JPEG quality, drawing number and coordinate note; Noto fonts in every PDF (Georgian and Cyrillic as real text); billing foundation off by default (plans, subscriptions, Paddle webhook); pricing, features, contact, refunds, cookies and nine task pages; production docs | `lib/server/{log,throttle,mail,billing}.ts`, `lib/auth/{tokens,emails}.ts`, `lib/plan/sheet.ts`, `plan/vector.ts`, `lib/export/fonts.ts`, `lib/billing/*`, migration 0002, new pages | Unit: `server`, `plan-sheet`, `billing`, Unicode PDF in `export`. End-to-end: `recovery.spec` (4), account email change, vector plan downloads and fit warning, new public pages |
| Diagram sheet | Any set of diagrams on one sheet; the grid is chosen to give the largest circles. | `card.ts` (`sheetPage`), `analysis-panel.tsx` | End-to-end test (zip with SVG and PNG). |

DXF reader details (P0.1):

- Entities: LINE, (LW)POLYLINE with bulges, ARC, CIRCLE, ELLIPSE, SPLINE, TEXT, MTEXT, ATTRIB, POINT, SOLID, TRACE, 3DFACE, HATCH boundaries and LEADER.
- Blocks: INSERT with nested blocks, MINSERT arrays and BYBLOCK colours, and DIMENSION blocks.
- Also read: $INSUNITS, layer colours, layers that are off or frozen, and mirrored entities (extrusion −Z).
- Reported, not imported: unsupported entities, paper space, binary DXF and DWG.

Earlier the same day (already in the audit as implemented):

- the Analysis tab with seven diagrams, cards and a sheet;
- circle or square frames.

## Partially done

- **Imports are not saved with the project.** They are kept for the session only. Next step: store them in IndexedDB, or in the database as a project attachment.
- **Imported files can be drawn on the 2D analysis diagrams** (one switch per file in the Analysis tab). They appear there in their layer colours and in the legend. They are not yet in the 3D sketch or the DXF/PDF plan exports.

## Remaining (see the roadmap)

P1:

1. Site plan studio stage 1 (editor canvas on imported layers).
2. Site boundary tools.
3. Exploded axonometric.
4. Wind rose (Open-Meteo).
5. Diagram style presets.
6. A1/A2 paper and JPEG.
7. Shapefile import.

Then P2 and P3.

## Known limitations

- Building use, age and floor counts depend on OpenStreetMap tags. Coverage is often low, and the diagrams say so.
- Slope and aspect use the elevation model's resolution, about 4–30 m depending on the place.
- DXF text heights are drawn in metres on the map, so very small texts are only readable when zoomed in.

## Test status

- Unit: 104 passing (`npx vitest run`).
- End-to-end: 38 passing, desktop and mobile (`npx playwright test`). New tests: the import and measure test, and an extended analysis test that draws all 13 diagrams and checks the site figures.
- Types (`tsc --noEmit`), ESLint and `next build`: clean.
