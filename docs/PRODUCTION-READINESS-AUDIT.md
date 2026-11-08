# Terraslice — production readiness audit

Audit date: 9 November 2026. Code base: `terraslice` 0.1.0 (Next.js 16.4.5, React 19.3, PostgreSQL via Drizzle 0.45, or embedded PGlite for local use).

This audit was made by reading the code and running the existing checks. Where a feature is marked WORKING, it is because an automated test exercises it end to end or with an independent reader, not only because the code exists. Status after the fixes made in this round is in `PRODUCTION-IMPLEMENTATION-REPORT.md`.

## 1. How the audit was done

| Check | Result (before changes) |
| --- | --- |
| `tsc --noEmit` | clean |
| `eslint .` | clean |
| Unit tests (Vitest) | 134 passed, 0 failed, 0 skipped. The export suite ran with the independent readers available (ezdxf 1.4.5, trimesh, poppler `pdfinfo`/`pdftotext`). |
| End-to-end tests (Playwright, Chromium desktop and a phone profile) | 41 passed, 0 failed |
| Production build (`next build`) | succeeds |
| `npm audit --omit=dev` (runtime dependencies) | 0 vulnerabilities |
| `npm audit` (including dev tools) | 12 moderate, all in development tooling (drizzle-kit's bundled esbuild, eslint-config-next's typescript-eslint/minimatch). None ship to users. |
| Browsers other than Chromium | NOT VERIFIED (Firefox, Safari/WebKit and Edge have not been run) |

Repository layout (relevant parts):

- `src/app/(site)` public pages: landing, help, data sources, privacy, terms. `(auth)` sign-in and sign-up. `(app)` dashboard and account. `studio` the workspace.
- `src/app/api/*` route handlers: auth (signup, login, logout, session), account (profile, password, sessions), projects (CRUD, duplicate, files), exports log, OSM, land cover, wind, geocode, health.
- `src/lib/db/schema.ts` tables: `users`, `sessions`, `projects`, `project_files`, `exports`, `auth_attempts`, `osm_cache`. Migrations in `drizzle/` (0000, 0001), applied by `scripts/migrate.ts` at every start of the Windows launcher.
- `src/lib/geo` terrain, contours, OSM, land cover, sections, sun, wind, parcel, analysis. `src/lib/export` DXF/PDF/SVG/STL/OBJ/IFC/GeoJSON. `src/lib/import` DXF/GeoJSON/KML/KMZ/shapefile. `src/lib/plan` + `src/components/studio/plan` the site plan editor. `src/workers` the geometry engine (Web Worker).

## 2. Feature classification

Legend: **WORKING** (tested end to end or by an independent reader) · **PARTIAL** (works but with a documented gap) · **BROKEN** · **MISSING** · **NOT VERIFIED** (code exists, no test proves it).

### Workspace and GIS

| Feature | Status | Evidence / gap |
| --- | --- | --- |
| Area search (Photon, Nominatim fallback), lat/lon paste, rectangle, handles | WORKING | `site.spec` / `studio.spec` with mocked geocoders |
| Terrain from AWS Terrain Tiles, contours (marching squares, index contours, labels) | WORKING | unit tests on contour topology; e2e generates a preview. Data resolution is not survey grade (see §4) |
| OSM layers through the Overpass proxy, 7-day cache, vector-tile fallback | WORKING | e2e incl. Overpass-down fallback |
| Generated trees from ESA WorldCover + OSM | WORKING | unit (`landcover.test`) + e2e incl. land cover unavailable |
| Bridges, flat water | WORKING | unit (`bridges.test`) |
| Sections (12, DXF/PDF/SVG/CSV) | WORKING | e2e + export readers |
| Sun study, insolation sheet | WORKING | unit (NOAA positions) + e2e download |
| Site analysis diagrams, site figures | WORKING | unit + e2e download |
| Wind rose (Open-Meteo ERA5, cached) | WORKING | unit + e2e with a mock archive |
| Imports: DXF, GeoJSON, KML/KMZ, shapefile; CRS choice; saved with project | WORKING | unit (`import.test`) + e2e |
| Parcel analysis, setbacks, planning rules, corner editing | WORKING | unit (`parcel.test`) + e2e |
| Measure tool | WORKING | e2e |
| 3D preview, basemaps | NOT VERIFIED beyond rendering without console errors | e2e checks pages render; visual output not compared |

### Site plan editor

| Feature | Status | Evidence / gap |
| --- | --- | --- |
| Draw line/polyline/polygon/rect/circle/text, typed lengths, Shift 15°, snapping | WORKING | unit (`plan.test`) + e2e |
| Select (click, Shift, window/crossing), move, corner edit, delete, duplicate, copy/paste, undo/redo | WORKING | e2e |
| Rotate by mouse (AutoCAD style), rotate/scale/mirror by value | WORKING | e2e (mouse + typed angle) and unit (transforms) |
| Layers (add, rename, lock, hide, colour, opacity, order) | WORKING | e2e |
| Buildings, trees, tree rows, parking, materials, clear-the-surroundings eraser | WORKING | unit + e2e |
| Presentation view | WORKING (visual) | e2e renders and downloads; visual quality judged by eye |
| **Offset** | MISSING | no offset command |
| **Dimensions** (dimension lines with measured text) | MISSING | only measurements in the panel |
| Plan sheet download PNG/JPEG | WORKING | e2e checks the file signature |
| **Plan sheet PDF** | PARTIAL | the PDF contains one raster image; not vector, no selectable text. Stated in the panel |
| Plan sheet: chosen scale larger than the drawing | PARTIAL | the drawing is silently cropped to the frame; no warning |
| Plan sheet: DPI | PARTIAL | 150/200/300 only; silently capped near 33 Mpx (about A1 at 200 dpi) |
| Plan sheet A0 | MISSING | A4–A1 only |
| Plan export layer selection | PARTIAL | follows layer visibility only; no export-only selection |

### Exports (Export tab)

| Format | Status | Evidence / gap |
| --- | --- | --- |
| DXF R12 2D (named layers, metres) | WORKING | read back with ezdxf in unit tests |
| DXF 3D | WORKING | ezdxf |
| PDF plan (vector, true scale, A4–A0, title block, north, scale bar) | WORKING | `pdfinfo` page size + `pdftotext` checks |
| PDF text in non-Latin scripts (Georgian, Cyrillic, …) | PARTIAL | standard PDF fonts only: such text is replaced by `?` (place names, project titles) |
| PDF/SVG scale not fitting | WORKING | refuses with a clear message and a suggested scale (no silent change) |
| 1:50 in the Export tab | MISSING | scales start at 1:100 |
| SVG | WORKING | parsed in tests |
| STL (watertight) | WORKING | trimesh `is_watertight` |
| OBJ | WORKING | trimesh |
| IFC 4 | WORKING | read back with web-ifc |
| GeoJSON | WORKING | parsed |
| PNG/JPEG of analysis and insolation sheets | WORKING | signatures checked |
| PNG transparent background, JPEG quality choice | MISSING | |
| Export DPI list 72–600 and raster quality presets | MISSING | |

### Accounts and projects

| Feature | Status | Evidence / gap |
| --- | --- | --- |
| Sign up, sign in, sign out, change password, sign out other devices, delete account | WORKING | `auth.spec` / `account.spec` |
| scrypt hashing, hashed session tokens, httpOnly SameSite=Lax cookies, origin check on mutations | WORKING | code review + e2e for open redirects and bad requests |
| Login rate limits (per email, per IP), sign-up per IP | WORKING | code review; not load-tested |
| Projects only visible to their owner (IDOR) | WORKING | every project route goes through `ownedProject(userId, id)` (404 otherwise); files route too |
| Save, reopen, duplicate, delete, pagination, drafts carried over sign-up | WORKING | e2e |
| **Password reset** | MISSING | no "forgot password"; a user who forgets the password cannot get back in |
| **Email verification** | MISSING | any email can be registered |
| **Email change** | PARTIAL / risk | the profile form changes the email without the current password (see §3, P0 once password reset exists) |
| Subscriptions, billing, plans, entitlements | MISSING | |
| Sharing projects | MISSING (by design so far) | |

### Public site, SEO, trust

| Feature | Status | Evidence / gap |
| --- | --- | --- |
| Landing, help, data sources, privacy, terms, 404 | WORKING | e2e renders, metadata, links resolve |
| sitemap.xml, robots.txt, Open Graph image, JSON-LD | WORKING | e2e |
| Twitter/X card tags | WORKING | `summary_large_image` in the root metadata (code review) |
| Features page, pricing page, documentation hub, contact page, refund and cancellation policy, cookie information | MISSING | |
| SEO landing pages for search intents | MISSING | |
| Light/dark theme, skip link, labelled controls | WORKING | e2e |
| Mobile layout of public pages and dashboard | WORKING | `mobile.spec` (no horizontal overflow) |

### Operations

| Item | Status | Evidence / gap |
| --- | --- | --- |
| Health endpoint `/api/health` (database check) | WORKING | code review |
| Error handling: JSON errors, no stack traces to clients, error boundaries | WORKING | code review + e2e for bad requests |
| Structured server logging, redaction | PARTIAL | `console.error` of the raw error; no request id, no redaction helper |
| Error monitoring / uptime / backup monitoring | MISSING | |
| Backup and restore procedure | MISSING (undocumented) | |
| Deployment guide | PARTIAL | README covers local, Vercel/Node basics; no production runbook |
| `.env.example` | PARTIAL | exists; will need the new variables (mail, billing) |

## 3. Security findings

Full detail and fixes in `SECURITY-AUDIT.md`. Summary by priority:

| # | Finding | Priority |
| --- | --- | --- |
| S1 | Email can be changed without the current password. With a stolen session an attacker could change the email and, once password reset exists, take the account over. | P0 (must be fixed together with password reset) |
| S2 | No password reset and no email verification. | P1 (commercial launch) |
| S3 | Anonymous proxy endpoints (`/api/osm`, `/api/landcover`, `/api/wind`, `/api/geocode`) have no rate limit. Distinct areas bypass the cache, so one client can make the server hammer Overpass, Photon/Nominatim and Open-Meteo (risk of being blocked by those services, and cost). | P0 for a public deployment |
| S4 | No `Strict-Transport-Security` header in production. | P1 |
| S5 | CSP allows `'unsafe-inline'` scripts (Next.js without nonces). Mitigated by React escaping and no user HTML rendering; a nonce-based CSP is a later hardening step. | P2 |
| S6 | Rate limits trust the last `X-Forwarded-For` entry; correct behind exactly one proxy, spoofable without a proxy. Documented in code; must be part of the deployment guide. | P1 (documentation) |
| S7 | `PUT /api/projects/[id]/files/[fileId]` reads the whole body before checking its size when no `Content-Length` is sent. The platform body limit bounds it in practice. | P2 |
| S8 | Development dependencies have 12 moderate advisories (not shipped). | P3 |

Checked and found sound: password hashing (scrypt N=16384, per-user salt, timing-safe compare, dummy hash for unknown emails), session tokens (32 random bytes, only the SHA-256 stored), cookies (httpOnly, SameSite=Lax, Secure in production), CSRF (SameSite plus Origin check on every non-GET API call), SQL injection (Drizzle parameterised queries only; the one `sql` template uses bound values), XSS (no `dangerouslySetInnerHTML` with user content; DXF/KML text is rendered as text), open redirects (`next` parameter validated; e2e test), project ownership (IDOR) on every project and file route, account deletion behind the password, other sessions dropped on password change.

## 4. GIS and data accuracy

| Source | Resolution / nature | Handling today | Gap |
| --- | --- | --- | --- |
| AWS Terrain Tiles (Terrarium) | Mixed sources; about 30 m (SRTM) in most of the world, finer where national data exists | zoom chosen for area size; tiles fetched by the browser; failures shown | The UI says "Elevation" without stating that it is not survey grade near the contour settings. The data-sources page does explain it. |
| OpenStreetMap via Overpass | Volunteer data; heights from `height`/`building:levels` | mirrors, timeouts, 7-day cache, vector-tile fallback | Proxy not rate limited (S3) |
| ESA WorldCover 2021 | 10 m classes | server reads COGs; failure → OSM only, stated | none found |
| Open-Meteo ERA5 | hourly reanalysis, about 25 km | cached per place; failure message | none found |
| Photon / Nominatim | geocoding | fallback chain | Proxy not rate limited (S3) |
| CRS | WGS 84, UTM, EPSG, proj4, local | imports guess the CRS and let the user choose | Unknown CRS: the import falls back to a guess; a visible warning when the guess is weak should be added (P2) |

Estimated versus measured values are labelled in the analysis (noise is "modelled", heights show how many are mapped). No invented data was found: missing heights use a stated default level height and are counted separately.

## 5. Performance (observations, not measured budgets)

- The geometry engine runs in a Web Worker; exports are generated in the worker.
- The plan editor caches paths per element and draws the presentation once per view.
- Large areas (150 km²) make heavy Overpass queries; local timeout up to about 3 minutes.
- No measured performance budget exists yet (to add: Lighthouse on the landing page, timing of a 1 km² generate and of a 20 MB DXF import).

## 6. Deployment risks

1. `NEXT_PUBLIC_SITE_URL` is baked in at build time; a wrong value breaks canonical URLs and Open Graph.
2. PGlite mode is single-process and single-computer; it must not be used for a public deployment.
3. Rate limits depend on a trusted reverse proxy (S6).
4. No documented backups for PostgreSQL or for the PGlite `.data` folder.
5. Upstream services (Overpass, Nominatim) have usage policies that require an identifying `OSM_USER_AGENT` and moderate traffic.
6. No outbound email service is configured; password reset and verification need one.
7. Payments need a provider that accepts the business's legal country (to be confirmed by the owner).

## 7. Launch blockers (summary)

P0: S1 (with password reset), S3 (proxy rate limits).
P1: password reset and email verification with a real mail provider, vector plan PDF, PDF fonts for non-Latin text, export settings (scales incl. 1:50, A0 for the plan, DPI list), HSTS, error logging with redaction, backups documented, production deployment guide, legal pages (refund, cancellation, contact) with owner-confirmed details, billing architecture with a provider chosen by the owner.

The launch checklist is in `LAUNCH-CHECKLIST.md`; the order of work is in `PRODUCTION-IMPLEMENTATION-PLAN.md`.
