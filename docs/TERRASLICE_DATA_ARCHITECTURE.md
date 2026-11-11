# Terraslice — data architecture

How data enters Terraslice, where it is processed, what is stored and how accurate it is. As of 11 November 2026.

## 1. Flow

```
browser (studio)                                  server (Next.js)                     outside services
─────────────────                                 ────────────────                     ────────────────
map (MapLibre) ── tiles ───────────────────────────────────────────────────────────▶ OpenFreeMap, EOX Sentinel-2
          └─ tsdem:// protocol ── elevation tiles ─────────────────────────────────▶ Mapterhorn (AWS Terrain Tiles fallback)
engine worker ─ elevation tiles (same source) ─────────────────────────────────────▶ Mapterhorn / AWS
              ─ /api/osm ──────────────────────────▶ throttle, 7-day DB cache ────▶ Overpass API (3 mirrors)
              ─ /api/landcover ────────────────────▶ COG range reads ─────────────▶ ESA WorldCover 2021
studio ────────── /api/wind ───────────────────────▶ cached per place ────────────▶ Open-Meteo archive (ERA5)
studio ────────── /api/geocode ────────────────────▶ throttle ────────────────────▶ Photon / Nominatim
studio ────────── /api/projects, /api/auth … ──────▶ Postgres (or PGlite on the PC)
```

All heavy geometry runs in the browser, in a web worker (`src/workers/engine.worker.ts`): elevation grid, contours, the OSM scene, sections, 3D models, analysis diagrams (including sun hours), parcel analysis and all export files. The server only proxies outside services, stores accounts and projects, and serves the app.

## 2. Sources

| Data | Source | Licence | Resolution / accuracy | Where in code |
| --- | --- | --- | --- | --- |
| Elevation | Mapterhorn (Copernicus GLO-30 plus 150+ national models), Terrarium WebP tiles to z12 (deeper where national data exists) | open licences (CC BY 4.0, Copernicus and national open data), none non-commercial | about 30 m in most places, finer where a national model is included; heights in metres above sea level; **not survey grade** | `src/lib/geo/dem-source.ts` |
| Elevation fallback | AWS Terrain Tiles (Terrarium PNG) | open (various, credited) | 30–90 m class; has no-data holes that the app repairs from coarser zooms | `dem-source.ts`, `dem-repair.ts` |
| Buildings, roads, water, vegetation, trees, land use | OpenStreetMap via Overpass | ODbL | as mapped; heights from `height`/`building:levels`, else estimated (shown as estimated) | `src/lib/server/overpass.ts`, `src/lib/geo/osm.ts`, `scene.ts` |
| Land cover (vegetation density) | ESA WorldCover 2021 v200 | CC BY 4.0 | 10 m | `src/lib/server/landcover.ts` |
| Wind | Open-Meteo historical archive (ERA5 reanalysis), 5 years hourly | CC BY 4.0 | about 25 km cells; 10 m above ground; describes the region, not street-level wind | `src/lib/server/wind.ts`, `src/lib/geo/wind.ts` |
| Sun position | computed (NOAA solar equations) | — | about a minute in time, hundredths of a degree in angle (1800–2100) | `src/lib/geo/sun.ts` |
| Sun hours | computed from the elevation grid, OSM building pieces and tree crowns | — | clear sky (no cloud); grid of 160 cells across the frame; sun every 5 min (one day) or 15 min (averages); terrain beyond the loaded area not counted | `src/lib/geo/sunlight.ts` |
| Time zone of a site | `@photostructure/tz-lookup` (offline) | MIT | border areas may be off | `sun.ts` |
| Base map | OpenFreeMap vector tiles | ODbL (OSM) | — | `src/lib/client/map-style.ts` |
| Satellite | EOX Sentinel-2 cloudless 2016 | CC BY 4.0 (EOX) | 10 m | `map-style.ts` |
| Place search | Photon (Komoot) with Nominatim | ODbL | — | `src/app/api/geocode` |

Attributions are shown on the map, in exported README files, on analysis cards and sheets, and on the Data sources page.

## 3. Coordinate systems

- **Inside the app:** a local transverse Mercator plane around the area centre (`Projector`), metres, x east, y north.
- **Plan editor:** metres around the plan origin (a WGS 84 point), north up.
- **Exports:** the user chooses UTM (zone of the site, WGS 84), local with origin at the centre, or local with origin at the south-west corner. Each file states which. Plan DXF uses UTM when the plan is placed on the map.
- **Imports:** WGS 84, UTM, local, a built-in EPSG code (`src/lib/import/epsg.ts`), or any proj4/WKT definition. Datum shifts use the EPSG registry's default Helmert parameters (about a metre; Pulkovo 1942 a few metres). Grid-based shifts (NTv2, NADCON) are not used.

## 4. What is stored

| Store | Content |
| --- | --- |
| `users`, `sessions` | email, scrypt password hash, verification state; session ids stored as SHA-256 hashes |
| `auth_attempts` | rate-limit records (kind, key, time, success) |
| `projects` | name, description, place, area, settings (layers, analysis, parcel, plan…), sections, timestamps |
| `project_files` | imported files and plan pictures kept with a project, private to the owner |
| `exports_log` | formats, file name, size and time of downloads by signed-in users |
| `subscriptions`, `billing_events` | billing state and webhook events from the provider (unused while billing is off) |
| `auth_tokens` | email verification and password reset tokens, hashed, single use, expiring |
| `osm_cache` | Overpass responses by area key, kept 7 days (responses over 8 MB are not cached), so reopening a project does not query Overpass again |

Elevation and weather are not stored on the server (wind records are cached in memory per place). Projects work without an account until saved.

## 5. Limits that protect the services

- Area size is capped (`MAX_SIDE_M`), and the number of OSM features, trees, plan elements and points is capped.
- Outside-service proxies are throttled per IP and use several Overpass mirrors.
- Elevation tiles are cached in the worker (LRU of 160 tiles) and on the map side.

## 6. Accuracy statements the app makes

- Elevation, slopes, sections and earthworks are from global models and are estimates.
- Building heights are mapped or estimated; the diagrams say how many were mapped.
- Noise is a model, not a measurement.
- Wind is regional reanalysis, not a simulation of flow around buildings.
- Sun hours are clear-sky potential.
- Planning rules are what the user enters; no official values are supplied.
