# Community strategy — value first, no spam

Checked on 18 November 2026. Where a community's rules could not be read from here, this file says so; read them yourself before the first post.

## Principles

1. **Answer the question that was asked.** A reply must be useful even if the reader never clicks a link.
2. **Disclose every time:** "I build TOPOLUMA" in the same sentence as any mention of it.
3. **Mention TOPOLUMA only when it answers the question** and the community's rules allow it. Where self-promotion is banned, help without the link.
4. **Never post the same text twice.** Every answer is written for its thread.
5. **Ratio:** at least nine genuinely helpful contributions for every one that mentions TOPOLUMA (Reddit's long-standing 90/10 guideline is the usual reference).
6. **No fake accounts, no friends upvoting, no buying posts.**
7. Old threads (years old): reply only where the forum allows and the answer still helps future readers; never bump them only to post a link.

## Communities

| Platform / community | Rules found | Self-promotion | Relevant discussion (real) | Useful contribution |
|---|---|---|---|---|
| **SketchUp Community forum** (forums.sketchup.com) | FAQ read: the self-promotion or sale of personal products and services is not allowed; unsolicited commercial messages are banned; don't post the same reply in several topics | **Not allowed** → help without mentioning TOPOLUMA | "Side elevation (2D) – landscape design": a student can't get contours into a 2D elevation (https://forums.sketchup.com/t/side-elevation-2d-landscape-design/348506) | Explain section-from-contours in SketchUp/LayOut; no product link |
| **Graphisoft Community** (Archicad) | Guidelines: share knowledge, avoid repeating yourself across discussions; not the place for sales enquiries | Not explicitly banned; sales/promotion out of place → link only to a free guide when it answers the question, with disclosure | "How to include contour lines in the site mesh" (student) https://community.graphisoft.com/t5/Modeling/how-to-include-contour-lines-inthe-site-mesh/td-p/64796 ; "Mesh to contour lines" https://community.graphisoft.com/t5/Modeling/Mesh-to-contour-lines/td-p/124488 | Step-by-step Mesh workflow; optional link to the Revit/Archicad terrain guide |
| **Autodesk Community** (AutoCAD, Civil 3D, Revit) | Acceptable use bans advertising, spam and solicitation; some boards state "not for marketing" | **Effectively not allowed** | Search "contours from Google Earth", "topography for Revit" threads before posting | Workflow answers (toposolid from DXF contours, TIN from polylines); no links |
| **ChiefTalk** (Chief Architect users) | Not read — check the forum rules | Unknown | "Is there any free online source for topo contour lines for use in Chief?" https://chieftalk.chiefarchitect.com/topic/34015-is-there-any-free-online-source-for-topo-contour-lines-for-use-in-chief | Direct answer listing free sources, including TOPOLUMA with disclosure, if rules allow |
| **Permies** (permaculture, land design) | Not read — check | Unknown | "Landscape Design Analysis — draw contour": a user asks why online contours don't match the land (https://permies.com/mobile/t/11872/Landscape-Design-Analysis-Draw-Contour) | Explain DEM resolution and DSM vs DTM — no link needed |
| **Reddit** — r/architecture (~2.0M members per The Hive Index), r/Architects, r/LandscapeArchitecture, r/gis, r/QGIS, r/AutoCAD, r/archicad, r/Revit, r/Sketchup, r/rhino, r/civilengineering, r/3Dprinting | **Not read**: reddit.com is blocked from both the fetch tool and the browser pane here. Read each sidebar before posting. r/rhino's 2020 policy (seen via a mirror): own content "within reason"; accounts promoting mainly for personal gain are banned | Varies by subreddit; assume strict | Search inside each subreddit for "contour lines", "topography", "site analysis", "terrain for 3D print" | Answer with a method first; mention TOPOLUMA with disclosure only if the sidebar allows |
| **GIS Stack Exchange** | Help page not reachable from here. Stack Exchange's general rule: disclose affiliation and make the answer stand on its own | Allowed only with disclosure, in on-topic answers | Questions on "DEM to contours", "DSM vs DTM" | Technical answers (GDAL/QGIS); TOPOLUMA rarely relevant |
| **LinkedIn** (own profile + company page) | Platform rules; group rules need login | Own feed: yes | — | Build-in-public posts with real screen recordings (see CONTENT-PLAN); comment usefully on architects' posts about sloping sites and site analysis |
| **Facebook groups** (Georgian architects/students; international architecture student groups) | Rules visible to members only — not checked | Unknown | — | Founder posts in groups he already belongs to, following each group's rules |
| **Discord** (architecture students, archviz, 3D printing) | No server verified from here | Unknown | — | Join first, read #rules, help in #help channels; no DMs to strangers |
| **Archinect forum** | Not read — check | Unknown | Search "site analysis", "topography" | Thoughtful answers; Archinect also lists firms (prospect source) |

## Draft replies (write fresh each time; these show the tone)

**ChiefTalk — "free online source for topo contour lines"**

> A few free routes, depending on where the site is:
> - **USA:** USGS 3DEP has bare-earth lidar DEMs at 1 m for much of the country; QGIS can turn the GeoTIFF into contours (Raster → Extraction → Contour) and export DXF.
> - **Elsewhere:** look for national lidar first (many European countries publish it); otherwise Copernicus GLO-30 (~30 m) covers everywhere — fine for the shape of the land, not for levels.
> - **Without GIS:** disclosure, I build TOPOLUMA (topoluma.com) — you draw the area in the browser and download contours as DXF polylines at their elevations, in metres, which Chief can import. It's free while in beta. Same caveat: outside lidar countries it's ~30 m data, so survey before you set levels.
> Whatever the source, scale the DXF on import and check one known spot height.

**Graphisoft Community — "contour lines in the site mesh" (student)**

> If your contours are polylines with heights (e.g. from a survey DWG or an exported DXF), the usual Archicad route is: draw a Mesh around the site boundary, then add the contours to it as ridges at their elevations (in the Mesh dialog, choose how new points are fitted), checking each ridge's height in the Pet Palette. Make sure every contour runs past the boundary so the mesh edges aren't left flat. If you only have a flat 2D drawing, give each contour line its height first.
> (If you don't have contours for the site at all: I build a free browser tool that exports them as DXF at their elevations — the Revit/Archicad terrain guide on topoluma.com walks through both the IFC and the DXF route. Disclosure: it's my project.)

*Before posting: re-check these Archicad steps in your own Archicad version; edit to match the menu names exactly.*

**SketchUp forum — student 2D elevation with contours** (no product mention — not allowed there)

> For a 2D site section in LayOut: put the contours in SketchUp at their real heights (Move each contour up by its elevation), build the terrain with Sandbox → From Contours, then add a Section Plane across the site and turn on the section cut. In LayOut, insert that scene with a parallel projection, front view, at your drawing scale, and trace or style the cut line. Exaggerating the vertical scale for readability is fine as long as you label it.

**Permies — "online contours don't match my land"**

> Most free online contours come from global elevation models with a grid of ~30 m (SRTM, Copernicus). Two things make them disagree with what you see: the grid is too coarse for terraces, swales or ditches, and many of these models are *surface* models — in woodland they measure the canopy, so the "ground" can be several metres too high. If your country publishes lidar (often 1 m, bare earth), use that instead; otherwise treat the online contours as the general shape and take a few levels yourself with a laser or water level.

## Weekly rhythm (founder, ~2 hours/week)

- Mon: search each community for new questions (contours, topography, site analysis, terrain for printing).
- Tue–Thu: answer 2–3, each written for its thread.
- Fri: note which answers drew replies or sign-ups (ask in onboarding calls); adjust.

---

## Competitor-related discussions (phase 2, checked 18 Nov 2026)

Rules for these threads: answer the person's problem; never attack or compare against the tool they asked about; never post in a competitor's own support forum; on Autodesk and SketchUp forums (no promotion allowed) help without naming TOPOLUMA. Limits to disclose whenever TOPOLUMA is mentioned:

- ~30 m elevation in most places (finer only where an open national model is included); not survey-grade.
- **No** DEM/GeoTIFF download, **no** LAS/point-cloud import, **no** contouring of your own DEM or drone data.
- **No** DWG, KMZ or shapefile *export* (DXF R12, PDF, SVG, IFC 4, OBJ, STL, GeoJSON only).
- Free during the beta; planned paid plans exist.

| # | Discussion (source) | The user's actual problem | TOPOLUMA relevant? | Mention it? | Helpful response (outline) |
|---|---|---|---|---|---|
| 1 | Autodesk Revit forum, "Google Earth to Revit" — hilly site; later reply: CAD To Earth app gone, "any replacements?" https://forums.autodesk.com/t5/revit-architecture-forum/google-earth-to-revit/td-p/6853891/page/2 | Needs real topography of a hilly site in Revit without a survey | Yes (DXF contours → toposolid; IFC) | **No** — Autodesk forums ban advertising/solicitation | Explain the open-data route: national lidar if available, otherwise a 30 m global DEM; contours as polylines with Z → Toposolid (2024+) / Toposurface from import; check one known level |
| 2 | Revit forum, "Creating topography in Revit" (Germany, wants to compare with survey) https://forums.autodesk.com/t5/revit-architecture-forum/creating-topography-in-revit/td-p/9087019 | Accurate terrain for a German site to test cut/fill | Partly | **No** (Autodesk) | Point to the German state geoportals' open terrain models (many publish 1 m DGM) and the import route; warn that global models are surface models |
| 3 | Revit forum, "Creating linkable site elevation from USGS data" https://forums.autodesk.com/t5/revit-architecture-forum/creating-linkable-site-elevation-from-usgs-data/m-p/6975428 | Free US topography into Revit | Partly | **No** (Autodesk) | USGS 3DEP 1 m DEM → contours in QGIS with "Produce 3D vector" → DXF → Toposolid |
| 4 | RPLS forum, "Extract contours with 3D polylines from DEM" (contours came in at zero elevation) https://rpls.com/?p=1463907 | Contours lose elevation on export to DXF | Yes in principle (TOPOLUMA writes Z) — but the user has **their own DEM** | **No** — TOPOLUMA can't contour a user's DEM; thread already answered | Nothing to add; skip |
| 5 | Autodesk Map 3D, "Exporting contours … Z value of 0" https://forums.autodesk.com/t5/autocad-map-3d-forum/exporting-contours-from-autocad-map-3d/m-p/8430202 | Same Z=0 problem in Map 3D | No | No | Skip (solved, product-specific) |
| 6 | GIS Stack Exchange (mirror), "Looking for simple tool for making contour maps"; an answer recommends contourmap.app https://backiee.wasmer.app/http_gis_stackexchange_com/questions/489054/looking-for-simple-tool-for-making-contour-maps | A simple contour map without GIS | Yes | Only as a **new, self-contained answer** on the original site, with "I build TOPOLUMA" and limits; never reply under the ContourMap answer | List options neutrally (QGIS route; browser tools); TOPOLUMA's angle: DXF with elevations, sections |
| 7 | Permies, "free contour map generator" (contourmapgenerator.com didn't work; another user recommends contourmap.app) https://permies.com/t/97513/free-contour-map-generator | Landowner wants a free contour map of their land | Somewhat (audience is permaculture, not architects) | Optional, low priority; read Permies rules first; disclose | Explain DEM resolution and lidar; mention options without criticising ContourMap |
| 8 | DroneDeploy forum, "Creating a usable contour map" https://forum.dronedeploy.com/t/creating-a-usable-contour-map/18287 | Wants friendlier software to contour **their drone data** | **No** (no drone/DEM import) | **No** | Skip |
| 9 | rpls.com, "Help generating contours from lidar data" (LAS files) https://rpls.com/forums/discussion/help-generating-contours-from-lidar-data/ | LAS → contours | **No** (no LAS import) | No | Skip |
| 10 | r/LiDAR (mirror), "How does OpenTopography work?" — OpenTopography answered https://redlib.reallyaweso.me/r/LiDAR/comments/1idu3ve/how_does_opentopography_work | Best available DEM for a remote place | No (they need data, not drawings) | **No** (would be hijacking an OpenTopography support answer) | Skip |
| 11 | ChiefTalk, "free online source for topo contour lines" (already in the table above) | Free contours for Chief Architect | Yes | Yes, if rules allow, with disclosure | Draft above |
| 12 | Graphisoft, "Importing survey into mesh" — wants contours in 2D to laser-cut https://community.graphisoft.com/t5/Modeling/Importing-survey-into-mesh/td-p/174544 | Has a survey DWG; wants 2D contours for a laser-cut model | Low (they already have survey data) | No | Help with the DWG → 2D plan / Section workflow |

### Listings and editorial (not discussions — legitimate, disclosed submissions)

| Where | What it is | Action |
|---|---|---|
| AlternativeTo — CADMAPPER page ("2 alternatives listed") https://alternativeto.net/software/cadmapper/about/ | User-maintained alternatives directory | Founder submits TOPOLUMA as an app (as its maker), factual description and limits; no fake votes or reviews |
| SaaSHub — TopoExport / CADMAPPER alternatives https://www.saashub.com/topoexport-alternatives | Product directory | Submit the product once, factual |
| All3DP, "Cadmapper & 6 alternatives" (updated Jul 2023) https://all3dp.com/2/best-cad-mapper-openstreetmap-cadmapper/ | Editorial list | One email to the editors suggesting TOPOLUMA for the next update, with limits stated |
| schwarzplan.eu "CADMAPPER alternatives" | A competitor's own article | **No action** |

Every submission or post: founder approval first, logged in the daily report.
