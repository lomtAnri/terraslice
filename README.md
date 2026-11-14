# TOPOLUMA

Terrain intelligence for architecture (formerly Terraslice; technical identifiers such as the package name, database and buckets keep the old name — see `docs/DESIGN_SYSTEM.md`).

Site context for any place on Earth. Draw an area on the map and get contours, terrain, buildings, roads, railways, water, vegetation, trees and site sections, exported to DXF, PDF, SVG, STL, OBJ, IFC 4 and GeoJSON.

It works without an account. Signing up adds saved projects, an export history and account management.

## Features

- **Area**: search (Photon, with Nominatim as a fallback), paste `lat, lon`, use your location, draw a rectangle, or use the current map view. Exact width, height and centre inputs. Draggable corner and centre handles. Up to 150 km², sides from 50 m to 15 km.
- **Terrain and contours**: elevation comes from AWS Terrain Tiles, with the zoom level chosen for the area size. Contours use marching squares with saddle handling, optional smoothing, index contours and labels. Interval from 0.25 m to 100 m, with a suggested interval for each site.
- **Map layers**: OpenStreetMap buildings (heights taken from `height` or `building:levels`), roads by class, paths, railways, waterways, water, vegetation and trees.
  - Data comes through a server-side Overpass proxy that tries several mirrors and caches results for 7 days.
  - If every mirror fails, the browser falls back to OpenFreeMap vector tiles.
- **Sections**: up to 12 per project. Two clicks on the map draw a section.
  - Ground profile, with buildings cut on the line and buildings and trees in elevation behind it.
  - Viewing side, depth and vertical exaggeration are adjustable.
  - Interactive profile chart with a hover readout.
  - Each section exports to DXF, PDF, SVG or CSV.
- **Exports** (all generated in a Web Worker in the browser; several formats download as one ZIP with a README):
  - DXF R12 2D (named layers, true metres) and DXF 3D (3DFACE terrain and buildings)
  - PDF and SVG plans at a true scale on A4–A0, with title block, north arrow and scale bar
  - Binary STL (watertight, for 3D printing) and OBJ (Z-up or Y-up)
  - IFC 4 with `IfcSite`, triangulated terrain, extruded buildings and `IfcMapConversion` to UTM
  - GeoJSON (WGS84)
  - Coordinates: local metres from the south-west corner, local metres from the centre, or UTM
- **Generated trees, worldwide**: tree cover from ESA WorldCover 2021 (10 m, read on the server from the public Cloud Optimized GeoTIFFs) plus OpenStreetMap woods, orchards and parks become round 3D trees. They are kept clear of buildings, water and roads, and OpenStreetMap vegetation takes priority where it is mapped. They appear in the 3D view, sections and 3D models.
- **Bridges in 3D**: roads and railways tagged `bridge` in OpenStreetMap become decks in the 3D view, 3D models (STL, OBJ, DXF 3D, IFC) and sections, instead of dipping into the valley. A deck runs straight between the points where its road meets the ground, rises to clear roads and railways underneath, and joins bridges mapped as several ways. Decks have parapets (railings on footbridges) and stand on round columns, with a cross beam under wide decks; widths follow `width`, `lanes` and one-way tags. Rivers get fewer supports, and none under spans tagged as suspension, cable-stayed or arch bridges. Roads in tunnels are hidden in 3D.
- **Flat water in 3D**: lakes and rivers are levelled in the map's own terrain as well as in contours and models, so water surfaces are flat instead of lumpy.
- **Sun study and insolation sheet**: a Sun tab with the site as a solid model lit by the sun, with real shadows from terrain, buildings, trees and bridges. Orbit and zoom, pick a date (the solstices and equinoxes are one click away), and drag the time slider from sunrise to sunset; the day's sun path, sunrise, sunset and the sun's position are drawn over a horizon ring. Times are in the site's own time zone, worked out from its location. Download an insolation sheet (PDF, PNG, JPEG or SVG; A4–A1) with one panel per date: the model with its shadows at solar noon or at a chosen clock time, the compass ring and the sun path with sunrise, sun and sunset times. Sun positions use the NOAA solar calculator equations (about a minute for times).
- **Site analysis**: an Analysis tab with diagrams of the site in a circle or a square around its centre, each with a legend, a faded band of the surroundings, a north arrow and a scale bar. Choose the radius or side (up to the largest frame inside the area). Seven diagrams:
  - figure-ground;
  - streets and green space;
  - building heights in five bands (with how many heights are mapped);
  - walking distance along streets and paths, in minute bands at a chosen speed;
  - modelled road and rail noise (a free-field estimate from road classes, not a measurement);
  - shadows on level ground at a date and time, with lighter shadows 3 hours either side;
  - a 3D sketch of the circle as a little site model;
  - a wind rose: how often the wind blows from each of 16 directions, in six speed bands, over the past five years (hourly ERA5 reanalysis 10 m above ground, from the Open-Meteo historical weather API; the whole year or one season). The server fetches a place once and keeps the counts.

  Also land use, building use and building age (from OpenStreetMap tags, with how many are mapped), and elevation, slope and aspect from the terrain model. **Site figures** (coverage, estimated floor area and FAR, green share, street length) are worked out inside the frame. The preview is drawn exactly as the download. Download one diagram, or any set of them on one sheet, as PDF, PNG, JPEG or SVG (A4 to A1 landscape; line weights grow with the paper).
- **Your own files**: import DXF (ASCII), GeoJSON, KML, KMZ and shapefiles in the Layers tab. Files are saved with the project (gzip-compressed, up to 20 files and 200 MB per project) and come back when it is opened; before signing in they are carried over the sign-in page.
  - Shapefile: choose the .shp with its .dbf, .prj and .cpg together, or a .zip of them. Polygons with holes, lines, points and their attributes; the .prj is read as it is (WGS 84 and UTM zones are recognised by name, anything else goes to proj4 as WKT).
  - DXF: lines, polylines with arcs, arcs, circles, ellipses, splines, texts, hatches, solids and blocks (nested, arrays, attributes, dimensions), with layers and colours. Unsupported entities are listed, never dropped silently.
  - Choose the source coordinate system: WGS 84, a UTM zone, an EPSG code, a proj4 string, or Terraslice's local systems. It is guessed from the file first.
  - Drawing units are read from the file header.
  - Per-layer visibility and colour, opacity, zoom to the file, and "set the area around this file". The original coordinates are never changed.
- **Measure**: distance, path length, area and perimeter on the map.
- **Parcel analysis** (Parcel tab, works anywhere): draw the plot boundary on the map or pick a closed shape from an imported file.
  - Size: area, perimeter, side lengths, the direction each side faces, interior angles.
  - With the preview generated: height difference, average slope, and the existing buildings on the plot.
  - Front sides are found from the streets in OpenStreetMap (or set by hand); the opposite side becomes the rear.
  - Setbacks per kind of side give the buildable area, drawn on the map.
  - Planning rules (coverage, floor area ratio, green share, height and floor limits) give the largest footprint, floor area, floors needed and smallest green area.
  - Rule names follow the country you choose: K-1/K-2/K-3 (Georgia), lot coverage/FAR (US), GRZ/GFZ (Germany), building coverage and floor area ratio (Japan, Korea), and more. The values are yours to enter, because no worldwide zoning dataset exists.
  - Edit the corners on the map: drag a corner, drag the dot in the middle of a side to add one, double-click a corner to remove it, with Undo. Sides marked by hand follow their sides.
  - Metric or imperial units. The parcel is saved with the project and can be drawn on the analysis diagrams.
- **Site plan editor** (Plan tab): draw the proposal to scale over the site.
  - Underneath: the generated buildings, streets, water, green and contours, the parcel with its buildable area, and your imported files. Each can be switched off.
  - Tools: select, pan, line, polyline, closed shape, rectangle, circle and text, with keyboard shortcuts (V, H, L, P, G, R, C, T).
  - Precision: type a length while drawing (12.5), a length and angle (12.5<30), an offset (3,4), a rectangle's width and height (20,12) or a radius. Shift keeps angles to 15° steps. Snapping to corners, midpoints, circle centres, edges and a grid, including the parcel, OSM buildings and imported files.
  - Editing: click, Shift-click and box selection (left to right takes what is inside, right to left what it touches), drag to move, drag corners (rectangles stay rectangles; the dots in the middle of sides add corners), delete, duplicate, copy and paste, rotate with the mouse round a snapped base point as in AutoCAD (O; Shift for 15° steps, or a typed angle), rotate, scale and mirror by value, bring to front or send to back, undo and redo.
  - Layers: add, rename, delete, show or hide, lock, colour, opacity and order; new drawings go on the highlighted layer.
  - Properties: line colour, weight (mm) and type, fill and its opacity, opacity, text, height and angle, and the measured length, perimeter and area.
  - "Edit in the plan" copies an imported DXF, KML, GeoJSON or shapefile into editable layers, one per file layer; the original file is kept unchanged.
  - Site elements: buildings (drawn by their corners, with a height and a hipped or flat roof), single trees and rows of trees (broadleaf, round, conifer or blossom, with canopy size and spacing), and parking rows (bays of a set width and depth along a kerb). Trees go on the Landscape layer, parking on Roads and paths and buildings on Proposed buildings when those layers are there.
  - Any closed shape can be a building or a ground finish: grass, meadow, paving, gravel, asphalt, water, sand, wood deck or soil.
  - Clear the surroundings (X): drag a box to remove the generated trees, the OpenStreetMap buildings or both in one place, or click a single tree. The cleared area is kept as an editable shape on the Landscape layer, so it can be changed, deleted or undone.
  - Presentation view: the same plan drawn as a finished site plan, with textures fixed to the ground, tree canopies lit from one side, shaded hipped roofs, soft shadows from a chosen light direction and sun height, the surroundings styled to match (OpenStreetMap buildings with their heights and shadows, roads, parks and woods with their trees, water), paper grain, and colour and brightness controls. No Photoshop step is needed for a presentation board; the textures and trees are drawn by Terraslice, not taken from photographs.
  - Import into the plan (toolbar or drag and drop): PNG, JPEG, WEBP, TIFF and SVG as pictures; PDF pages (multi-page, chosen page, 100–300 dpi) sized from their drawing scale; DXF as editable elements with units (mm, cm, m, in, ft) and the file's layers. DWG and 3D files are refused with a clear message. Calibrate (two points and a real distance), Align (point pairs, least squares with residuals), Measure (distance, area), corner resize, white-paper see-through. Pictures are saved with the project and go into the plan's PDF, SVG and images. Details: `docs/SITE-PLAN-EDITOR.md`.
  - Autosave for saved projects (status in the plan toolbar); unsaved work is kept in the browser and offered back.
  - Download: the drawing or the presentation on A4–A0, auto/landscape/portrait, at 1:50–1:10,000 or fitted, as PDF, SVG, PNG or JPEG, with a title strip (title, site, scale, date, drawing number, coordinate note), scale bar and north arrow. The drawing view is fully vector in PDF and SVG (true line weights in mm, selectable text in embedded Noto fonts, SVG layers). The presentation is an image at 72–600 dpi (Draft/Standard/High/Ultra presets) with vector frame and title. The panel warns when the drawing does not fit the chosen scale (and offers the fitting scale or a larger paper) and when the dpi is more than a browser can draw. Surroundings categories and plan layers can be left off the sheet; PNG can have a transparent background; JPEG quality is adjustable. Details: `docs/EXPORT-SYSTEM.md`.
- **3D preview**: MapLibre terrain with adjustable exaggeration. Basemaps: map, satellite (Sentinel-2 cloudless 2016) or plain, each in light and dark.
- **Accounts**:
  - Sign up, sign in, sign out and change password, with scrypt hashing and httpOnly session cookies.
  - Forgot password: a single-use reset link (30 minutes) by email; every session ends after a reset. Email confirmation with a 48-hour link, resend from the account page. Changing the email needs the current password; the old address is told. Emails go through Resend (`MAIL_DRIVER=resend`) or, by default, are written to `.data/outbox` for local use.
  - Edit name and email, sign out other devices, delete the account with password confirmation.
  - Failed sign-ins and sign-ups are rate limited, and mutating requests have their origin checked.
- **Dashboard**:
  - Search, filter (exported, with sections) and sort projects; rename, duplicate or delete them.
  - Export history.
  - Unsaved work carries over when a visitor signs up to save it, and Ctrl/Cmd+S saves.
- **Billing (prepared, off)**: plan catalogue (Free, Pro, Studio), subscription records, a Paddle webhook with signature verification and idempotency, project limits per plan, a billing page and a pricing page. With `BILLING_ENABLED` unset (the default) every account has every feature and the pricing page says plans are not on sale.
- **Site**: landing page, features, pricing, nine task pages (`/solutions/…`), user guide, data and accuracy page, contact, privacy, terms, refunds and cancellation, cookies (company details from `NEXT_PUBLIC_LEGAL_*`, highlighted placeholders until set). Light and dark themes, a skip link and labelled controls. Sitemap, robots, Open Graph image, JSON-LD and security headers (CSP, frame-ancestors none, nosniff).

## Production readiness

The launch audit and plans are in `docs/`:

| Document | What it covers |
| --- | --- |
| `PRODUCTION-READINESS-AUDIT.md` | Every feature classified (working, partial, missing), with the evidence |
| `PRODUCTION-IMPLEMENTATION-PLAN.md` | P0–P3 work in order |
| `PRODUCTION-IMPLEMENTATION-REPORT.md` | What was done in this round, tests run, what remains |
| `SECURITY-AUDIT.md` | Findings and fixes |
| `EXPORT-SYSTEM.md` | Every format, its settings, vector versus raster, validation |
| `PRODUCTION-DEPLOYMENT.md` | Hosting, environment, migrations, proxy, backups and restore, monitoring, billing switch-on |
| `LAUNCH-CHECKLIST.md` | What must be verified on production before launch |
| `BRAND-STRATEGY.md` | Name assessment, alternatives, domain and trademark status, payment provider |
| `SEO-CHECKLIST.md` | SEO status and the Search Console steps |

## Stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS 4
- PostgreSQL with Drizzle ORM and postgres.js (or embedded PGlite for local use); zod for validation
- MapLibre GL 6; pdf-lib with @pdf-lib/fontkit (embedded Noto fonts), pdf.js (rendering imported PDF pages, worker served from public/vendor), UTIF (TIFF), fflate, earcut, proj4, polygon-clipping, @mapbox/vector-tile
- Vitest for unit tests and Playwright for end-to-end tests

## Requirements

- Node.js 20.9 or newer (developed on Node 22)
- PostgreSQL 14 or newer (tested on 16), or nothing extra in the embedded local mode
- To run the export-validation unit tests (optional): Python 3 with `ezdxf` and `trimesh`, and `poppler-utils`

## Run locally without a database server (Windows, macOS, Linux)

Set `DATABASE_URL=pglite:./.data/pglite` and Terraslice uses [PGlite](https://pglite.dev), an embedded PostgreSQL stored in the `.data` folder. Only Node.js is needed. This mode is meant for one person on one computer, not for a public deployment.

On Windows, double-click `start-windows.bat`. The first run installs packages, builds the app and creates the database, which takes a few minutes. After that it starts Terraslice at http://localhost:3000; keep the window open while you use it.

On macOS or Linux:

```bash
npm install
printf 'DATABASE_URL=pglite:./.data/pglite\nINSECURE_COOKIES=1\n' > .env.local
npm run db:migrate && npm run build && npm start
```

## Run locally with PostgreSQL

```bash
npm install                     # also copies MapLibre's worker into public/vendor
cp .env.example .env.local      # then set DATABASE_URL
createdb terraslice             # or use any empty PostgreSQL database
npm run db:migrate              # creates the tables
npm run dev                     # http://localhost:3000
```

Production mode locally:

```bash
npm run build
INSECURE_COOKIES=1 npm start    # INSECURE_COOKIES only because http://localhost is not HTTPS
```

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection string (add `?sslmode=require` for hosted databases), or `pglite:./.data/pglite` for the embedded local database. |
| `NEXT_PUBLIC_SITE_URL` | yes in production | Public URL, used for canonical links, sitemap and Open Graph. |
| `DATABASE_POOL_MAX` | no | Connections per server instance (default 5). |
| `INSECURE_COOKIES` | no | Set to `1` only to test a production build over plain HTTP. |
| `OSM_USER_AGENT` | recommended | Identifies your deployment to Overpass, Photon and Nominatim, e.g. `Terraslice/1.0 (contact: you@example.com)`. |
| `OVERPASS_URLS` | no | Comma-separated Overpass endpoints, tried in order. |
| `PHOTON_URL`, `NOMINATIM_URL` | no | Geocoder base URLs. |
| `NEXT_PUBLIC_TERRAIN_URL` | no | Terrarium-encoded elevation tiles. |
| `NEXT_PUBLIC_MAP_STYLE_BASE`, `NEXT_PUBLIC_MAP_STYLE`, `NEXT_PUBLIC_MAP_GLYPHS` | no | Basemap style overrides. |
| `NEXT_PUBLIC_SATELLITE_URL` | no | Satellite raster tiles. |
| `NEXT_PUBLIC_VECTOR_TILEJSON` | no | TileJSON for the vector-tile fallback (default OpenFreeMap `planet`). |
| `WORLDCOVER_URL` | no | ESA WorldCover file URL template with `{tile}` (default: the AWS Open Data bucket). |
| `MAIL_DRIVER` | no | `outbox` (default: messages saved to `MAIL_OUTBOX_DIR`, default `./.data/outbox`) or `resend` (needs `RESEND_API_KEY` and `MAIL_FROM`). |
| `THROTTLE_SCALE` | no | Multiplies the per-IP limits of `/api/osm`, `/api/landcover`, `/api/wind`, `/api/geocode` (default 1). |
| `BILLING_ENABLED`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_PRICE_PRO`, `PADDLE_PRICE_STUDIO` | no | Billing; see `docs/PRODUCTION-DEPLOYMENT.md`. |
| `NEXT_PUBLIC_LEGAL_NAME`, `…_ADDRESS`, `…_COUNTRY`, `…_REGISTRATION`, `NEXT_PUBLIC_CONTACT_EMAIL` | before launch | Company details on the contact, terms and refunds pages (build time). |
| `OSM_TIMEOUT_MS` | no | Total wait for the Overpass mirrors (default locally 110 s, rising to about 3 minutes for a 150 km² area; 55 s on Vercel). |

`NEXT_PUBLIC_*` values are baked in at build time, so rebuild after changing them.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js development server, production build, production server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (Next.js core-web-vitals and TypeScript rules) |
| `npm test` | Vitest unit tests: geometry, contours, sections, projections and every export format |
| `npm run test:e2e` | Playwright end-to-end tests (see below) |
| `npm run check` | Typecheck, lint and unit tests together |
| `npm run db:generate` | Generate a new SQL migration after editing `src/lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations in `drizzle/` |

### End-to-end tests

The end-to-end tests run against a production build and need a **disposable** database, because they create users and empty some tables.

External services are mocked:

- Map styles, satellite and elevation tiles are served inside the browser by `tests/e2e/fixtures.ts`.
- Overpass and Photon are replaced by `tests/e2e/mock-services.mjs`.

```bash
createdb terraslice_test
DATABASE_URL=postgres://…/terraslice_test npm run db:migrate
npm run build
DATABASE_URL=postgres://…/terraslice_test npx playwright install chromium
DATABASE_URL=postgres://…/terraslice_test npm run test:e2e
```

## Deploy

### Vercel and Neon (or Supabase)

1. Create a PostgreSQL database and copy its connection string, including `sslmode=require`. On Neon, use the pooled connection string.
2. Run the migrations once from your machine: `DATABASE_URL=… npm run db:migrate`.
3. Import the repository into Vercel and set `DATABASE_URL`, `NEXT_PUBLIC_SITE_URL` and `OSM_USER_AGENT`. The build command (`npm run build`) and output need no changes.
4. Deploy. `/api/health` returns `{"status":"ok","database":"ok"}` once the database is reachable.

The OpenStreetMap proxy route asks for up to 60 s (`maxDuration`). If your plan allows less and Overpass is slow, the browser falls back to vector tiles.

### Any Node.js host

```bash
npm ci
DATABASE_URL=… npm run db:migrate
NEXT_PUBLIC_SITE_URL=https://your.domain npm run build
DATABASE_URL=… NEXT_PUBLIC_SITE_URL=https://your.domain npm start   # listens on port 3000 (PORT=… to change)
```

Run it behind a reverse proxy that terminates HTTPS and sets `X-Forwarded-For`, for example nginx with `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Rate limiting uses the address the proxy reports. Without a proxy, clients could change that address.

Session cookies are `Secure` in production, so the site must be served over HTTPS.

## Project structure

```
src/
  app/                  routes: (site) marketing pages, (auth) login/signup, (app) dashboard/account,
                        studio, api/* route handlers, sitemap, robots, OG image, error pages
  components/           ui primitives, site chrome, studio panels and map, dashboard, account
  lib/
    geo/                projection, DEM decoding, contours, clipping, mesh, OSM parsing, scene, sections, MVT
    export/             DXF, SVG, PDF, STL/OBJ, IFC, GeoJSON writers, sheet layout, ZIP
    auth/, server/, db/ sessions, rate limits, HTTP helpers, Overpass proxy, Drizzle schema
  workers/              engine.worker.ts: elevation download, scene building and exports off the main thread
drizzle/                SQL migrations
tests/unit/             Vitest; export.test.ts checks files with ezdxf, trimesh, poppler and web-ifc
tests/e2e/              Playwright specs, fixtures and mock services
scripts/                migrate.ts, copy-vendor.mjs
```

## Data and licences

- Elevation: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (SRTM, GMTED2010, ETOPO1, national LiDAR where available). Resolution is about 30 m in most places and better in some countries.
- Map features: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL. Credit OpenStreetMap when you publish drawings that contain its data.
- Generated trees: [ESA WorldCover 2021](https://esa-worldcover.org) (CC BY 4.0), © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021).
- Basemaps: [OpenFreeMap](https://openfreemap.org); satellite: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0).

The public Overpass, Photon and Nominatim services have fair-use policies. For heavy traffic, point `OVERPASS_URLS`, `PHOTON_URL` and `NOMINATIM_URL` at your own instances or a commercial provider.

## Known limitations

- Elevation is a global model, not a survey. Treat contours as context, not as levels for construction.
- Building heights come from OpenStreetMap `height` tags, else from `building:levels` (3 m per level by default), else a default height (7 m). Both values can be changed in the studio.
- The public Overpass mirrors are sometimes overloaded. The vector-tile fallback has fewer details: no individual trees, and building heights only where OpenFreeMap provides them.
- Very large areas at fine contour intervals are refused (more than 800 contour levels) so that the browser stays responsive.
- Bridge decks are modelled from the road line, not surveyed: their height comes from the terrain where the bridge meets the ground, widths from the road class (or the `width` tag), and piers are evenly spaced. Arches, cables and railings are not drawn.
- Generated trees show where tree cover is, spaced evenly with heights estimated by type; they are not surveyed trees. Up to 60,000 are generated per area, so in large forests the spacing widens (about 50 m in a 120 km² forest).
- The noise diagram is a modelled estimate from road and rail classes (typical daytime traffic, open ground, no screening by buildings), not a noise map. Walking distances follow the mapped street network and ignore slopes, crossings and waiting times. Shadows fall on level ground. Parcels and land values are not shown: there is no open worldwide data for them.
- GeoPackage and binary DXF/DWG cannot be imported; save as DXF, GeoJSON, KML or a shapefile first. Imported files are saved only with a saved project (an account is needed).
- The wind rose uses reanalysis cells of about 25 km: it shows the regional wind, not the effect of nearby buildings or valleys.
- Building use and age depend on OpenStreetMap tags, which are often missing; the diagrams say how many buildings have them. Slope and aspect come from the elevation model, so small banks and retaining walls are not seen.
- PDFs use the standard PDF fonts, so Georgian names are written in Latin letters there (PNG and SVG keep them as they are); other non-Latin scripts show as "?".
- English only.
