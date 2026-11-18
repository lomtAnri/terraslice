# TOPOLUMA growth plan — first 20–50 active users (from 18 November 2026)

Zero budget, one founder, English first, Georgia second. Companion files in this folder: `PROSPECT_DATABASE.csv`, `OUTREACH-TEMPLATES.md`, `COMMUNITY-STRATEGY.md`, `CONTENT-PLAN.md`.

## 1. What TOPOLUMA can be promised today

**The offer (checked on the live pricing page, 18 Nov 2026):** everything is free during the beta; the Free/Pro/Studio plans are announced as planned, not on sale, and nothing is charged without explicit agreement. The studio works **without an account**; an account is needed only to save projects, keep files and see an export history. Team workspaces are announced as planned, not available.

**Works today** (each item is covered by an automated end-to-end test on a production build, listed in `tests/e2e/`):

| Feature | Evidence |
|---|---|
| Area anywhere on Earth, up to 150 km²; terrain and contours (0.25–100 m, index lines, labels, smoothing) | `studio.spec` "generates a preview, cuts a section and exports files without an account" |
| Every export format without an account: DXF 2D/3D, PDF, SVG, IFC 4, OBJ, STL, GeoJSON | `brand-and-anonymous.spec` "generate and download every export format without an account" |
| Sections / elevation profiles (up to 12, DXF/PDF/SVG/CSV) | `studio.spec` |
| Sun study in 3D + insolation sheet | `studio.spec` "studies the sun in 3D and downloads an insolation sheet" |
| Site analysis diagrams (figure-ground, heights, uses, walking distance, noise, shadows, sun hours, wind, elevation, slope, aspect) | `studio.spec` "draws site analysis diagrams in a circle and downloads them" |
| Parcel rules (coverage, FAR, setbacks; local names such as K-1/K-2, GRZ/GFZ) | `studio.spec` "draws a parcel, finds its sides and works out what can be built" |
| Site plan editor (CAD precision, dimensions, parking, trees, presentation, PDF/SVG/PNG/JPEG/DXF) | `plan.spec`, `plan-phase2.spec` |
| Massing & feasibility (typologies, FAR/coverage/GFA/dwellings/parking, rules, scenarios, XLSX/PDF/.3dm, share link) | `massing.spec` |
| Imports (DXF, GeoJSON, KML/KMZ, shapefile; cadastral DXF in UTM) | `studio.spec`, `plan-geo-import.spec` |
| Saving projects, files and exports; reopening from the dashboard; keeping unsaved work through sign-up | `studio.spec`, `saved-exports.spec` |

**Limits that must be said, never hidden**

- Elevation is about 30 m (Copernicus GLO-30) in most of the world, finer only where an open national model exists; in forests and towns it can read the tops of trees and roofs. **It is a design base, not a survey.** Never call it survey-grade or "accurate to the centimetre".
- Buildings, roads and land use come from OpenStreetMap: as complete as the map at that place.
- No KMZ, DWG or shapefile *export* (competitors have them). Team workspaces are not available. Massing does not yet appear in the Sun tab's insolation sheets.
- The Rhino `.3dm` currently live is written in Rhino 8 format; the fix to Rhino 7 format (opens in Rhino 7 and 8) is waiting to be deployed. Do not promise Rhino 7 compatibility until it is live.

## 2. Positioning

> **For architects and landscape designers who start every project by hunting for the site's terrain and context in five different portals, TOPOLUMA is a browser tool that turns any place on Earth into contours, 3D terrain, sections, site analysis diagrams and a massing test in minutes, exported straight to AutoCAD, Revit, ArchiCAD, Rhino, QGIS or a 3D printer. Unlike downloading DEM tiles, tracing OpenStreetMap and building the model by hand, it is one place, in metres, with the coordinate system and the data's limits written in every file — and it is free while in beta, with no account needed to start.**

Short versions:
- One line: *Your site's base drawings in minutes: contours, terrain, context and analysis, ready for CAD — anywhere on Earth.*
- For outreach: *From a place name to a DXF of contours and buildings, sections, sun and site diagrams, and a quick massing check — in the browser, free during the beta.*

## 3. Segments

| | A Small studios (2–20) | B Independent architects | C Landscape studios | D Students & schools | E Civil engineers | F GIS & surveying | G 3D terrain model makers |
|---|---|---|---|---|---|---|---|
| Daily workflow | Fee proposals, feasibility, concept, planning drawings, coordination | Same, alone: every hour is unbilled overhead | Site visit, survey brief, concept plans, planting, levels | Semester projects: site analysis board, concept, models | Due diligence, grading, drainage, roads in Civil 3D | Surveys, GIS layers, maps | Quotes, STL prep, printing/CNC |
| Expensive / slow task | Getting a usable site base before a survey exists; site analysis board; first massing | Same, plus tracing maps for small jobs | Reading slope, sun and shade before the survey | Assembling a site base and analysis diagrams for a site they may never visit | Early terrain before survey for feasibility | Turning DEM/lidar into deliverables | Converting DEMs to watertight STL for each enquiry |
| Existing software | AutoCAD/ArchiCAD/Revit, SketchUp/Rhino, Google Earth, survey from surveyor | Same | AutoCAD/Vectorworks, SketchUp, Photoshop | AutoCAD/ArchiCAD/Rhino, QGIS (sometimes), Photoshop/Illustrator | Civil 3D, survey data | QGIS/ArcGIS, Global Mapper | Blender, slicers, TouchTerrain-type tools |
| Alternatives | Cadmapper, TopoExport, Equator (US/CA), surveyor, national portals, Forma/TestFit (paid) | Same | Same + doing it by hand | Cadmapper, TopoExport, QGIS tutorials, classmates' files | Survey, lidar portals, Equator | Their own GIS | TouchTerrain, Terrain2STL, own GIS |
| Why TOPOLUMA | Base drawings + analysis + massing in one place, worldwide, DXF/IFC in metres | Same, no learning curve, free | Sun hours, shadows, slope, sections, presentation plan | Free, anywhere on Earth, the standard diagrams, STL for site models | Quick early terrain anywhere | Low — they already have better tools | Fast STL with base and scale from any site |
| Likely objections | "Is it accurate enough?" "We already have Cadmapper." "Another tool to learn." | Same + time | "We need a survey anyway." | "Is it free after beta?" "Can I use it for coursework?" | Accuracy (30 m), no Civil 3D native surface | They don't need it | Data resolution, licensing |
| Willingness to test a free tool | Medium–high if it saves a day on the next project | High | Medium | Very high | Low–medium | Low | Medium |

**Primary segment for days 1–14: A — small architectural studios (with B, the one-person version of the same buyer), focused on practices that work on sloping or difficult sites.**

Why:
- The pain recurs on every new project, all year (students' site-analysis phase is seasonal, typically at the start of a semester; the next one starts in February in most places).
- The owner decides alone and can test in 10 minutes without an account.
- The strongest features are aimed at them: contours/sections on slopes, sun on steep lots, feasibility massing, DXF/IFC.
- Practices advertising steep/difficult-site expertise give a genuine, specific reason to write (their own published projects), which keeps outreach personal.
- They become paying customers later; students rarely do.

Secondary track, prepared now, run from week 3: **D — architecture schools in Georgia** (warm network; demo in a studio class for the spring semester) and **publishers of site-analysis tool lists** (inclusion requests).

## 4. The 30 days

> **Superseded on 18 Nov 2026 by `30-DAY-EXECUTION.md`** (activation phase). Kept for the record.

| Days | Action | Volume | Owner action needed |
|---|---|---|---|
| 1–2 | Deploy the pending SEO round; check that `/solutions/massing-feasibility-study-tool` and the hub are live (outreach links point there). Pick 25 prospects from the CSV (priority 1–2, segment A/B + Georgia). | — | Approve deploy ("push") |
| 1–3 | Record one 60–90 s screen recording per use case: sloping site → contours + section → DXF in AutoCAD; site analysis board; massing with FAR check. Real screen, real site. | 3 clips | Record on your PC |
| 3–10 | Send personalised messages manually, **max 5 per day**, each with one specific use case and one question. Log date + channel in the CSV `status` column. | 25–35 messages | Send each yourself |
| 3–14 | Communities: answer 2–3 genuine questions a week (see `COMMUNITY-STRATEGY.md`); mention TOPOLUMA only where it answers the question and the rules allow it. | 6–8 answers | Post yourself |
| 5–14 | Warm Georgian network: classmates, lecturers, studios you know; offer a 15-minute screen-share. | 10–15 people | Your network |
| 8–14 | One follow-up to non-responders (never more than one). | — | |
| 10–14 | Requests to the 2–3 "site analysis tools" list publishers (studiomatrx, learnarchitecture). | 3 emails | |
| 15–21 | Review: which message/use case got replies; double down on it. Publish content items 1–3 (`CONTENT-PLAN.md`). | | |
| 15–30 | Schools track (Georgia): demo offers for spring studios; second batch of 20 studio messages; testimonials only with written permission. | | |

## 5. Measuring "genuinely active"

> **See `METRICS-PLAN.md`** — the sign-up question below is now implemented (not deployed) and the queries are packaged as `npm run growth:report`.

**Definition used:** a signed-up user who, within 14 days of signing up, saved at least one project **and** came back on a second day (a project updated or an export logged on a different day). Anonymous use is not counted because the site has no analytics by design (the privacy policy promises none).

Read-only queries for the owner (run against the production database; they read counts, not personal data):

```sql
-- sign-ups per day
select date(created_at) d, count(*) from users group by 1 order by 1 desc limit 30;

-- activated: saved a project within 14 days of sign-up
select count(distinct u.id) from users u join projects p on p.user_id = u.id
where p.created_at < u.created_at + interval '14 days';

-- active: activity on 2+ different days (projects or logged exports)
select count(*) from (
  select user_id from (
    select user_id, date(updated_at) d from projects
    union select user_id, date(created_at) from exports
  ) a group by user_id having count(distinct d) >= 2
) x;
```

**Attribution without tracking:** ask. Every outreach message invites a reply; every onboarding call asks "where did you hear about us". An optional "How did you first hear about TOPOLUMA?" question on the sign-up form (stored with the account, no cookies) makes this systematic — implemented in phase 2, waiting for deploy.

**Targets for day 30** (goals, not forecasts): 30+ personal conversations started, 10+ replies, 20+ sign-ups from the named channels, 10+ activated users, 5+ pieces of specific product feedback logged.
