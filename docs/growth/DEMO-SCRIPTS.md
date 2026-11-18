# Demo scripts — for the founder to record

Three short screen recordings of the real product on real sites. Nothing here is a mock-up: every click below exists in the studio today (checked against the code and the end-to-end tests, and the first two steps walked on topoluma.com on 18 Nov 2026). Do not show figures you have not just seen on screen.

## Before recording (all three)

| Prerequisite | Why |
|---|---|
| Deploy the pending release first (SEO pages, elevation-profile and massing pages; Rhino 7 `.3dm` fix) | The CTA links in each video point to pages that exist only after the deploy; the `.3dm` should open in Rhino 7 and 8 |
| Desktop Chrome or Edge, window 1920 × 1080, zoom 100 %, light theme | Readable text in a 1080p recording |
| A fresh browser profile, **signed out** | Shows that no account is needed; no "Unsaved work… Restore / Discard" banner from earlier sessions |
| Generate each site once **before** recording (then reload) | OpenStreetMap's servers can be slow; on 18 Nov a first Tskneti generate took ~20 s and briefly used simplified map tiles. TOPOLUMA's server keeps the data for 7 days, so the second run is quick |
| AutoCAD (or BricsCAD) for demo 1, Rhino or Excel for demo 3 | To show the file opening where the viewer works |
| Free recorder: OBS Studio or Windows Game Bar (Win + Alt + R) | $0 budget |
| Captions instead of voice-over (optional voice) | Works muted on LinkedIn and Shorts |

Length: 60–90 s each. Export 1080p MP4 and a 9:16 crop for Shorts.

Fixed caption on every terrain shot: *"Open elevation data — ~30 m in most places, finer where national lidar is open. A design base, not a survey."*

---

## Demo 1 — Contours → AutoCAD DXF (60 s)

**Audience:** architects and studios (primary segment). **Site:** Tskneti, Tbilisi (sloping residential area; generated live on 18 Nov). For international replies, re-record on the prospect's region.

| # | On screen | Action | Caption |
|---|---|---|---|
| 1 | topoluma.com/solutions/contour-line-generator | Scroll past the screenshot, click **Try it in the studio** | "Contours for any site, in the browser" |
| 2 | Studio, Area panel ("Where is your site?") | Type `Tskneti` in **Search for a place**, pick the result | "Search a place — no account" |
| 3 | Orange 800 m × 800 m square on the map | (Optional) click **500 m** under *Square around the centre* | "Set the area" |
| 4 | | Click **Generate preview**, wait for "… contours · … buildings" | "Contours, buildings, roads, trees" |
| 5 | Layers tab | Open **Layers → Contour lines**, show the interval (keep the suggested value), index lines and labels | "Interval, index lines, labels" |
| 6 | Map | Toggle **3D view** for 3 seconds | "Check the slope in 3D" |
| 7 | Export tab | Keep **DXF 2D**, untick **PDF**, keep *Local · SW*; click **Download DXF 2D** | "DXF in metres, local or UTM" |
| 8 | AutoCAD | Open the DXF, LAYER list (CONTOUR_MINOR, CONTOUR_INDEX, BUILDINGS…), select one contour, Properties → **Elevation** | "Every contour at its real height" |
| 9 | End card | — | "Free during the beta · topoluma.com/solutions/contour-line-generator" |

**Features shown:** search, area, generate, contour settings, 3D, DXF export, named layers, elevation in CAD.
**Expected user outcome:** a DXF of the site's contours and context, opening in AutoCAD at real elevations, in under five minutes.
**CTA:** "Try it on your next site — free during the beta, no account needed."

## Demo 2 — Sloped site → elevation profile and section (75 s)

**Audience:** practices on steep/difficult sites (most first-batch prospects). **Site:** the same Tskneti area, or a hillside the prospect works on.

| # | On screen | Action | Caption |
|---|---|---|---|
| 1 | /solutions/elevation-profile-tool | Click **Try it in the studio** | "Cut a section through any slope" |
| 2–4 | Studio | Search → pick → **Generate preview** (pre-warmed) | — |
| 5 | Sections tab | Click **Draw a section**, click two points across the slope | "Two clicks across the site" |
| 6 | Profile chart | Hover along the profile: the readout shows distance, *m elevation* and *slope %* | "Height and slope at every point" |
| 7 | Section settings | Set **Vertical exaggeration** 2×, choose the **viewing side** and the **elevation depth** | "Buildings cut on the line, others behind" |
| 8 | Map, 3D view | Show the section line on the terrain | — |
| 9 | Section exports | Click **PDF** (show the sheet), then **CSV** (open in Excel: distance_m, elevation_m, x, y, longitude, latitude) | "Drawing for the board, numbers for the spreadsheet" |
| 10 | End card | — | "topoluma.com/solutions/elevation-profile-tool" |

**Features shown:** sections (up to 12), hover readout, exaggeration, depth and side, PDF/DXF/SVG/CSV.
**Expected user outcome:** a to-scale site section and the profile numbers for a sloping plot, before a survey exists.
**CTA:** "Before the survey: read the slope in two clicks."

## Demo 3 — Site massing → feasibility (90 s)

**Audience:** studios doing feasibility and pre-purchase checks; Georgian studios (K-1/K-2 names). **Site:** a real plot in Tbilisi (choose one you can show publicly; do not use a client's confidential site).

| # | On screen | Action | Caption |
|---|---|---|---|
| 1 | /solutions/massing-feasibility-study-tool | Click **Try it in the studio** | "How much fits on this plot?" |
| 2–4 | Studio | Search → pick → set the square to **250 m** → **Generate preview** | — |
| 5 | Parcel tab | Click **Draw on the map**, click the plot's corners, click the first corner to close ("Parcel drawn") | "Draw the plot" |
| 6 | Parcel → Planning rules | **Rule names: Georgia**; enter K-1 (coverage) and K-2 (floor area), a height limit; setbacks if relevant | "Your zoning numbers, under local names" |
| 7 | Massing tab → Massing step | Click a typology (e.g. **Lamella** or **Perimeter block**); change floors with **One floor more** | "Generate a typology on the plot" |
| 8 | Plan/3D switch | Show 3D; a volume breaking a rule turns red | "Rules checked as you draw" |
| 9 | Feasibility step | Point at GFA, FAR/K-2, coverage, dwellings, parking; open the **Rules** list | "Figures update live (estimates)" |
| 10 | Scenarios step | Click the scenario's **Duplicate** icon, change the typology in the copy, then look at the **Compare** table | "Compare options side by side" |
| 11 | Export step | Click **Excel (.xlsx)** (open it to show the live formulas) and **Report (.pdf)** | "XLSX with formulas, PDF report" |
| 12 | End card | — | "topoluma.com/solutions/massing-feasibility-study-tool" |

**Features shown:** parcel, local rule names, typologies, live figures, rule check, scenarios, XLSX, PDF.
**Expected user outcome:** a first answer to "how much can we build here?" with the numbers and the rules, exportable to a client.
**Say clearly:** figures are estimates from your assumptions; TOPOLUMA does not read local regulations.
**CTA:** "Test a plot before you quote — free during the beta."

---

## Recording order

1. **Demo 1** first (simplest; reused in most outreach replies).
2. **Demo 2** (matches the first outreach batch: steep-site practices).
3. **Demo 3** (longest; record after a dry run).

Then cut each into: a 60–90 s 16:9 MP4 for LinkedIn and replies, a 9:16 Short, and 3–4 still frames for posts (real frames from the recording, with map credits).

## After recording

- Watch each video muted: every caption true, credits visible (© OpenStreetMap contributors; imagery credits if satellite is shown).
- Store the raw files; reuse the exact clip when a prospect asks "can it do X?".
- Do not publish until the founder approves each post (see `COMMUNITY-STRATEGY.md` rules).
