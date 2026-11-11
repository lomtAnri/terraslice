# Site plan editor — audit and phased plan

Spec: "Terraslice — complete professional site plan editor" (10 November 2026). This file records what already existed, what each phase adds, and the honest status. It is updated at the end of every round.

## 1. What already existed (audited 10 November 2026)

Architecture: one Canvas2D view in metres around a fixed geographic origin (`plan.origin`), elements stored in the project settings (`settings.plan`, validated per element), Path2D cached per element, snapping through a sorted point index plus edges, undo/redo in the studio with key coalescing, the presentation drawn once per view and reused while panning. No DOM element per entity; 20,000 elements and 300,000 points per plan.

| Spec item | Before this round |
| --- | --- |
| Top toolbar | Undo, redo, zoom in/out, fit, drawing/presentation switch, tool options, hint. No save button, fullscreen, zoom to selection, measure or import |
| Left toolbar | Select, pan, line, polyline, polygon, rectangle, circle, text, building, tree, tree row, parking, eraser, rotate |
| Properties panel | Kind, building height/roof, tree kind/size, parking bay/depth/side, line colour/weight/type, fill/opacity, rotate/scale/mirror by value, order, duplicate, delete, length and area |
| Status bar | Cursor E/N, readout, snap toggles (corners, midpoints, edges, grid), grid step and visibility |
| Upload | Only through the Layers tab (DXF, GeoJSON, KML/KMZ, shapefile with a CRS), then "Edit in the plan". No images, PDF, units for local CAD drawings |
| Scale calibration, georeferencing | Missing |
| Editing | Select, multi-select (Shift, window/crossing), move, corner edit, copy/paste, duplicate, delete, undo/redo, Ctrl+A, Esc, Space+drag, wheel zoom, rotate by mouse, order. No groups, cut, resize handles, lock per object |
| Snapping | Endpoint, midpoint, centre, edge (nearest), grid. No intersection or perpendicular |
| Layers | Add, rename, delete, colour, visibility, lock, opacity, order, move selection to layer. No duplicate or groups |
| Site tools | Buildings (height, roof), trees, tree rows, parking rows (90° only), ground finishes, eraser of generated surroundings |
| Presentation and sheets | Presentation view with textures and shadows; vector PDF/SVG sheets A4–A0 with title strip, scale bar, north arrow |
| Saving | Manual save (button, Ctrl+S) with a dirty flag; drafts survive sign-in only |

## 2. Phases

| Phase | Content | Status |
| --- | --- | --- |
| 1 Essential editor | Raster and PDF upload, DXF import with units and layers, scale calibration, image placement, measure, autosave, fullscreen, zoom to selection, status bar | done (§3) |
| 2 Professional drawing | Dimensions, hatches, intersection/perpendicular snaps, building names/numbers/floors, roads with width, parking at 45°/60°/parallel and accessible bays, landscape symbol library, X/Y/width/height in properties, groups, cut | done (§4) |
| 3 Terraslice integration | Shadows over imported drawings, section lines drawn in the plan, analysis layers in the plan, satellite underlay | later |
| 4 Professional output | DXF export of the plan (done 11 Nov 2026: UTM metres, one CAD layer per plan layer), multiple layouts, print preview, graphic presets, legend, revision/author in the title block | later |
| 5 Advanced | DWG through a conversion service, multi-point georeferencing with residuals, version history, 3D overlay, large-file optimisation | later |

Formats the spec lists that are deliberately not offered yet: DWG (no reliable in-browser reader; needs a server-side converter such as the ODA File Converter, which has licensing terms), OBJ/GLB/GLTF (3D reference belongs to the 3D view, not the 2D editor), SVG as editable geometry.

## 3. Round 1 (10 November 2026): Phase 1

### Implemented and tested

| Feature | How it works | Tested |
| --- | --- | --- |
| Import button and drag-and-drop | Toolbar Import or drop files on the canvas; several files at once; each listed with type, size, status and errors; any file can be left out before importing | e2e |
| PNG, JPEG, WEBP, TIFF, SVG | Placed as **image objects** (reference pictures, not CAD geometry). WEBP, TIFF (UTIF) and SVG are converted to PNG; pictures over 40 Mpx or 12,000 px a side are reduced and the user is told | e2e (PNG), unit (format detection paths compile; TIFF/WEBP/SVG not yet in e2e) |
| PDF, multi-page | Rendered with pdf.js: page chooser with preview, page size in mm, resolution 100–300 dpi (lowered if over the limits, and said so). Sized from the drawing scale (1:n × page width), a width on the ground, or fitted and calibrated later | e2e (two-page PDF, page 1 at 1:500 → 148.5 m) |
| DXF into editable geometry | Units from the header, otherwise guessed from the size and flagged; mm/cm/m/in/ft choice; file layers kept as plan layers ("file · layer"), with a checklist; placed at the view centre or at the file's coordinates; rotation | unit + e2e (mm floor plan → 20 × 10 m, 200 m²) |
| DWG, 3D models | Refused with a clear message (save as DXF; export a plan view) | e2e (DWG) |
| Import options | Size mode, scale, scan dpi, width, rotation, opacity, "white paper see-through" (multiply blend), PDF page and resolution, DXF units, layers and placement | e2e (parts) |
| Scale calibration | Calibrate tool: select the drawing (or click it), click two points, type the real distance, Enter; everything selected scales about the first point; images become "calibrated" | unit (maths) + e2e |
| Align / georeference | Align tool: pairs of (point on the drawing, where it belongs); two pairs exact, more by least squares with RMS and largest residual shown; optional scale | unit (exact and least squares, residuals) |
| Uncalibrated warning | Each image shows "Calibrated" or "Not calibrated: sizes are only as placed"; resizing by hand removes the calibration | e2e |
| Image editing | Move, rotate (tool or value), resize from a corner keeping proportions, width, centre E/N, opacity, multiply, layer, order, duplicate, delete, undo | e2e (parts) |
| Measure | Distance, running total, area and perimeter when closed; nothing is drawn | e2e |
| Autosave | Saved projects save 4 s after the last change; status in the plan toolbar: Saved, Unsaved changes, Saving…, Save failed, Kept in this browser | e2e |
| Local recovery | Work not saved to an account is kept in this browser (IndexedDB, with its files) and offered back on the next visit | not in e2e yet |
| Workspace | Full screen, zoom to selection, screen scale 1:n, current layer and selection count in the status bar | e2e (parts) |
| Export | Images go into plan PDFs (with multiply blending), SVGs (matrix, opacity, mix-blend-mode) and PNG/JPEG at their placed position and rotation | unit + e2e |
| Saving | Pictures are stored with the project like imported files (up to 30 pictures, 50 files and 200 MB per project); pictures no element uses are dropped from the plan | e2e (reload) |

### Not done in this round (Phase 2 onwards)

Dimensions, hatches, arcs and freehand, leaders, symbol library, roads with width, angled parking, groups, cut, intersection and perpendicular snaps, X/Y/width/height for every object, cropping images, selecting CAD layers per plan layer group, layouts and print preview, DWG conversion service, 3D overlay of drawings, version history, tablet gestures.

### Known limits

- A PDF page becomes a picture: its lines are not editable. Vector extraction from PDF is not attempted.
- SVG is placed as a picture, not as editable paths.
- Images are not georeferenced files (no world files read); use Align with known points.

## 4. Round 2 (11 November 2026): Phase 2

| Feature | How it works | Tested |
| --- | --- | --- |
| Dimensions | Tool D: two points, then the stand-off (click or type). Aligned, extension lines with a gap and overshoot, architectural ticks, value in metres with two decimals, upright and on the outer side; text height chosen for the zoom; hand-written text replaces the value; middle handle drags the line; follows point edits, scaling and mirroring | unit + e2e |
| Hatches | Lines, cross-hatch, brick, dots, grass on closed shapes and circles: spacing (m) and angle; clipped to the shape on screen, in the presentation and on PDF/SVG sheets; skipped on screen below 2.5 px spacing and on paper below 0.4 mm | unit + e2e (SVG clip) |
| Roads with width | Tool A along the centre line: width, asphalt/paving/gravel, centre line; mitred corners; area = length × width; picks inside its width; edges are snap targets; textured with kerbs in the presentation; stroked to true width on sheets | unit + e2e |
| Parking | 90°, 60°, 45° and parallel bays (bay width square to the lines; parallel bays use the length along the kerb); accessible bays first, each with a 1.2 m hatched access aisle and the sign; counts and areas follow | unit + e2e |
| Symbols | Tool Y: car, bench, street light, bin, bike stands, shrub, hedge, person, accessible sign; to scale, turned and scaled in the panel and by the rotate tool; on sheets as vectors | unit + e2e |
| Building name and floors | Name or number and floors (height = 3 m per floor) in the panel; label at the area centre with a white halo, on screen, in the presentation and on sheets | unit + e2e |
| Snaps | Intersections (any two nearby edges, the plan's and the surroundings') and perpendicular feet from the point being drawn from; toggles in the status bar | unit + e2e (toggles) |
| Position and size | E/N of the selection's lower-left corner and its width/height typed in the panel; corner shapes stretch on their own, others scale evenly | unit + e2e |
| Groups and cut | Ctrl+G / Ctrl+Shift+G and panel buttons; a click or a box picks the whole group; copies get a group of their own; Ctrl+X | unit + e2e |
| Status bar | Kept on one line so the canvas no longer changes size (and the drawing no longer shifts) when the selection changes | e2e |

### Not done yet (Phase 3 onwards)

Arcs and freehand, leaders and callouts, associative dimensions (a dimension does not move with the shape it measures), angular/radius dimensions, hatch boundaries from several shapes, road junctions that merge, kerb radii, cropping images, layouts and print preview, DXF export of the plan, DWG conversion, version history.

## 5. Drawings in map coordinates (11 November 2026)

| Feature | How it works | Tested |
| --- | --- | --- |
| Placement by coordinates | A DXF whose coordinates are map coordinates is offered "On the map, by its coordinates": file units → longitude/latitude (proj4, WGS 84) → plan metres around the plan's origin, so it lands exactly where it is on the ground; text heights and angles follow the grid's scale and turn against true north (UTM convergence) | unit + e2e |
| Coordinate system | From the file name (`…_UTM38.dxf`, `UTM 37N`, `EPSG32638`), else for UTM-sized numbers the zone (the map's, or one or two either side) that puts the drawing nearest the map; changeable (UTM zone and hemisphere, WGS 84, Web Mercator) with the reason shown | unit + e2e |
| Where it lands | The dialog shows the drawing's position and size and whether it is inside the site area, how far otherwise, and warns beyond 300 km; it can move the site area to the drawing (with room around it) | e2e |
| Cadastral parcel | The largest closed shape on a parcel layer (NAKVETI, parcel, plot, …) can become the project's parcel (on by default when there is none) | e2e |
| Georgian text | Text in AcadNusx/LitNusx/Mtavruli styles (Latin letters on the Georgian layout) is converted to Georgian Unicode, in the plan and in the Layers import | unit |
| Duplicates | Shapes drawn twice on top of each other (common in exports) are kept once and the count is reported | unit + e2e |
