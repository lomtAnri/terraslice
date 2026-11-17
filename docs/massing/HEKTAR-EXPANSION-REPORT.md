# TOPOLUMA — Massing and feasibility expansion (Hektar-inspired, no AI)

Date: 17 November 2026. Status: implemented and tested locally. **Not committed, not pushed, not deployed.**

Nothing in this work uses AI, LLMs, image generation, paid APIs or subscriptions. Every number comes from drawn geometry, user-entered values and documented formulas.

## 1. Audit (Phase 0)

What I checked: the studio (`src/components/studio`), the plan editor and its model (`src/lib/plan`), the parcel rules engine (`src/lib/geo/parcel.ts`), settings and persistence (`src/lib/settings.ts`, `src/lib/db/schema.ts`, `drizzle/`), the export pipeline (`src/lib/export`), the 3D sun scene (`src/components/studio/sun`), the API routes, and the app running locally against PostgreSQL. Hektar's public site describes its manual tools; app.hektar.ai shows only a login page, so the comparison uses Hektar's published feature list.

| Hektar capability | TOPOLUMA before | Action taken |
|---|---|---|
| Manual massing: draw/edit footprints, vertices, snapping, numeric input, move/rotate/copy/align, undo/redo | **Partial.** The 2D plan editor already had a building tool, vertex editing, snapping (point, midpoint, edge, grid, intersection, perpendicular), typed lengths/angles, move/rotate/mirror/scale/align, copy/paste/duplicate, groups, layers, undo/redo. Proposed buildings were not shown in 3D. | **Reused, not duplicated.** Massing volumes *are* plan buildings. Added floor-to-floor height, base height (stacking), use, ground floors, lock; 3D extrusion on the map; push/pull in 3D; "stack a volume on top". |
| Typologies | Missing | 8 parametric typologies, rebuild in place, convert to custom |
| Height and floor controls | Partial (height; floors fixed at 3 m) | Floor-to-floor per volume and per use, ± floors, push/pull |
| Real-time feasibility metrics | Partial (parcel limits; coverage/FAR of *existing* buildings) | Full feasibility engine for proposed volumes |
| Unit distribution | Missing | Dwelling mix schedule per floor |
| Scenarios and comparison | Missing (the existing "Compare" is satellite imagery) | Scenario manager with side-by-side comparison |
| Planning constraints | Partial (setbacks, coverage, FAR, green, height, storeys, buildable area; 10 country namings) | Connected to the massing; added separation, max footprint, density, parking and user-drawn zones; violations coloured in 3D and listed |
| Context and risk overlays | Partial (imported GeoJSON/KML/SHP/DXF with CRS, visibility, opacity, per-layer colours; a modelled noise diagram) | Layer metadata (kind, source, date, attribution) and drawing order; **no data fabricated** |
| Interactive 3D sharing | Missing | Secure read-only share links |
| Feasibility report | Missing | PDF report with selectable sections |
| Excel export | Missing (CSV for sections only) | XLSX |
| Rhino .3dm | Missing (OBJ for Rhino) | Genuine .3dm (rhino3dm) |
| Presentation images | Partial (2D plan presentation; sun sheets) | 3D presentation render with camera, light, shadows, overlays |

Nothing was found broken. Two risks were noted and handled: `normalizeSettings` falls back to *all* defaults if any part fails validation, so massing settings are normalised part by part; and the plan panel hard-coded 3 m floors (now uses the volume's floor-to-floor height).

## 2. What was built

**Massing tab** (between Plan and Export) with six steps: Site, Massing, Feasibility, Scenarios, Presentation, Export. A Plan/3D switch shows either the existing plan editor or the 3D map with the volumes extruded on the terrain.

- **Massing (A, B):** draw with the existing building tool; per-volume use, floors, floor-to-floor, base height, roof (flat/hipped), non-residential floors for mixed use, name, lock; multi-select edits; push/pull a selected volume in 3D (snaps to whole floors); stack a volume on top; 8 typologies (point tower with podium, lamella, perimeter block, urban block, row houses, detached villa, generic residential, generic mixed use) that rebuild where they stand when a parameter changes, keep per-volume edits, and convert to custom buildings.
- **Feasibility (C):** GFA, net area, footprint, volume (with hipped roof volume), buildings, FAR, coverage, open space, drawn green, dwellings, density, parking required/provided, average and maximum height, storeys, residential/non-residential area. Per-floor calculation for stacked volumes, overlap warning, editable assumptions, all labelled as estimates. Formulas are in `src/lib/massing/feasibility.ts` and shown in the app.
- **Dwelling mix (D):** types with average size and share; dwellings counted per residential floor from net area, split by largest remainder, never exceeding the floor's net area. Floor schedule table. No apartment layouts.
- **Rules (E):** the parcel engine's coverage/FAR/green/height/storeys and buildable area are checked against the volumes, plus separation, largest footprint, density, parking and user-drawn zones (no-build, protected, height limit). Rule names follow the 10 existing country presets. The height envelope is drawn as a translucent box in 3D. Disclaimers state the values are user-entered, not official zoning.
- **Scenarios (F):** create (empty or copy), duplicate, rename, delete, switch, note, targets (GFA, dwellings, FAR, residential share), comparison table with best values and filters (all rules met / targets met). Locked buildings and zones are shared by all scenarios. Deterministic.
- **Overlays (G):** imported files get kind, source, date, attribution and drawing order; the CRS is shown. No flood, noise, zoning or cadastral data is supplied or invented.
- **Sharing (H):** read-only links to a frozen snapshot of the chosen scenarios (optionally figures, rule results, parcel, zones), expiry 1/7/30/90 days or none, revoke and delete, view counts. Token = 32 random bytes; only its SHA-256 is stored. The page is `noindex`, `no-referrer`, `no-store`, returns 404 for wrong, revoked or expired links, and contains no project id, account data or files.
- **Report (I):** PDF with summary (optionally a rendered 3D view), site and rules, vector massing plan with scale bar and north arrow, buildings, floor schedule, dwelling mix, rules and targets, scenario comparison, assumptions and method.
- **Exports (J):** XLSX (7 sheets, totals as formulas with cached values), Rhino .3dm (layers per use, closed extrusions/meshes, metres), massing GeoJSON. The existing DXF 2D/3D, OBJ, STL, IFC and GeoJSON site exports now include the proposed massing on its own layer (`PROPOSED_MASSING`, `proposed_massing`, IFC objects typed "Proposed massing"). SVG/PDF/CSV unchanged.
- **Presentation (K):** three.js render from the existing site model: azimuth/elevation, perspective or parallel, by-use or white model, terrain image on/off, surroundings, trees, sun shadows for a date and time, title, north arrow, scale bar (parallel only), key figures; PNG up to 4K or A3 at 300 dpi. The preview can be orbited and "Use this view" saves it.

## 3. Files

New: `src/lib/massing/{model,geometry,feasibility,typology,scenarios,summary,geo,xlsx,report,rhino,share}.ts`, `src/lib/server/shares.ts`, `src/components/studio/massing/*` (8 files), `src/components/share/shared-viewer.tsx`, `src/app/share/[token]/{page,not-found}.tsx`, `src/app/api/projects/[id]/shares/route.ts`, `src/app/api/projects/[id]/shares/[shareId]/route.ts`, `src/app/api/massing/3dm/route.ts`, `drizzle/0006_share_links.sql` (+ snapshot, journal), `tests/unit/massing.test.ts`, `tests/unit/massing-output.test.ts`, `tests/e2e/massing.spec.ts`, this report.

Changed: `src/lib/plan/model.ts` (optional volume fields, zone role), `src/lib/settings.ts` (massing settings, context-layer metadata), `src/lib/db/schema.ts` (share_links), `src/lib/export/{index,ifc,plan-dxf,style}.ts` (massing in site exports), `src/components/studio/{studio,map-view}.tsx`, `src/components/studio/plan/{plan-editor,plan-panel}.tsx` (element lock; floor height), `src/components/studio/sun/sun-scene.ts` (massing meshes, plain terrain, shadow switch — the Sun tab is unchanged), `src/app/api/exports/route.ts` and `src/components/dashboard/recent-exports.tsx` (massing formats in the export history), `src/lib/server/throttle.ts` (limit for .3dm), `next.config.ts` (rhino3dm as a server package; private headers for `/share`), `package.json`/`package-lock.json`.

## 4. Database

One **additive** migration, `0006_share_links`: a new `share_links` table with foreign keys to `projects` and `users` (cascade on delete) and two indexes. No existing table or column is changed or dropped. Massing data lives in the existing `projects.settings` JSON; old projects load unchanged (missing massing settings get defaults; existing plan buildings become volumes of "Scenario A").

## 5. Dependencies

`rhino3dm@8.35.0` (MIT, Robert McNeel & Associates). Used only on the server: its WebAssembly build creates functions with `eval`, which the site's Content Security Policy correctly forbids in the browser, so `/api/massing/3dm` writes the file from the volumes the browser sends (nothing is stored; rate-limited to 30 per 10 minutes per address). The XLSX writer is our own code on top of the existing `fflate`.

## 6. Tests

- Unit: 322 passed, 3 skipped (pre-existing). New: 34 tests — geometry, floors, GFA/FAR/coverage/volume, stacked volumes, overlap, dwelling split, mixed use, parking, every rule, targets, every typology, rebuild in place and edit preservation, scenarios (switch, duplicate, rename, delete, save/normalise), XLSX (structure, escaping, openpyxl round trip with formulas and cached values), PDF report, .3dm round trip in rhino3dm (layers, names, units, heights), share snapshot contents, share links on a real migrated database (hash-only storage, open, revoke, expiry, wrong token, cross-project access, oversized/extra snapshots), and massing in DXF/OBJ/STL/IFC (parsed with web-ifc)/GeoJSON.
- End-to-end (production build, Chromium): new `massing.spec.ts` — typologies, figures, rule failure and fix, scenarios and comparison, Plan/3D, XLSX/.3dm/PDF downloads, save, share link opened by a guest (noindex header, no project id or name in the page, owner API 401), revoke → 404, wrong token → 404; presentation PNG rendered at 1920 × 1080.
- Full end-to-end suite: **92 passed, 4 skipped** (the skipped ones need a local S3 server for object storage, as before). No regressions.
- `tsc`, ESLint and `next build`: clean.

## 7. Limitations and what is not done

- Footprints are edited in the 2D plan view; the 3D view supports picking and push/pull (floors), not vertex editing.
- The map's 3D extrusions have flat tops; roofs appear in the presentation image, .3dm, DXF 3D, OBJ and STL. IFC exports volumes to the eaves.
- No sun-hours or daylight metrics for the massing; the Sun tab and its sheets do not include proposed volumes yet.
- Share links show a frozen copy (make a new link after changes); the link is shown once (only its hash is kept); no password option.
- Flood, noise and zoning data must be imported by the user. Free sources worth evaluating next: JRC global river flood hazard maps (CC BY 4.0), EEA strategic noise maps (END), national cadastres and planning portals.
- Very large presentation images depend on the device's GPU limit (the app says so).
- Switching scenarios starts a new undo history for the plan.

## 8. Build and deploy status

Built and tested locally only. Not committed, not pushed, not deployed. The earlier favicon release is still waiting on the Desktop and should ship first or together.
