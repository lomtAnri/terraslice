# Terraslice: delivery report

Date: 6 November 2026. See README.md for setup, environment variables and deployment.

## What was built

Terraslice is a web app that produces site context for any place on Earth. You pick an area and get:

- contours, terrain and OpenStreetMap layers (buildings, roads, railways, water, vegetation, trees)
- site sections cut through the terrain, buildings and trees
- exports to DXF 2D/3D, PDF, SVG, STL, OBJ, IFC 4 and GeoJSON, or several of them as one ZIP

Exports work without an account. With an account you can also save projects, see your export history and manage the account.

Compared with TopoExport and TopoSection, it combines plan and section work in one studio:

- Sections show cut buildings and buildings and trees in elevation behind the line.
- Several formats download together as one ZIP.
- IFC 4 output is georeferenced.
- Plans are drawn at a true scale with a title block.
- Projects are saved and the dashboard has search, filter, sort, duplicate and rename.

### Pages

| Route | Purpose |
| --- | --- |
| `/` | Landing page: hero, features, how it works, sections, formats, FAQ and call to action. Static, with JSON-LD. |
| `/studio`, `/studio/[id]` | Map studio with four steps: Area, Layers, Sections, Export. |
| `/dashboard` | Saved projects (search, filter, sort, pagination, rename, duplicate, delete) and export history. |
| `/account` | Profile, password, sessions, delete account. |
| `/login`, `/signup` | Authentication with a safe `next` redirect. |
| `/help`, `/data-sources`, `/privacy`, `/terms` | Guide, data and accuracy, legal pages. |
| 404, error pages | Branded 404, route error page and global error page. |
| `sitemap.xml`, `robots.txt`, `opengraph-image`, `icon.svg` | SEO assets. |

### API

| Endpoint | Methods |
| --- | --- |
| `/api/auth/signup`, `/api/auth/login`, `/api/auth/logout` | POST |
| `/api/auth/session` | GET |
| `/api/account` | PATCH, DELETE |
| `/api/account/password` | POST |
| `/api/account/sessions` | GET, DELETE |
| `/api/projects` | GET, POST |
| `/api/projects/[id]` | GET, PATCH, DELETE |
| `/api/projects/[id]/duplicate` | POST |
| `/api/exports` | GET, POST |
| `/api/osm` (Overpass proxy with cache) | POST |
| `/api/geocode` | GET |
| `/api/health` | GET |

Every handler validates input with zod and returns consistent JSON errors. Mutating requests have their origin checked, and private endpoints return 401 without a session.

## Testing that was actually run

| Check | Result |
| --- | --- |
| `tsc --noEmit` (strict) | 0 errors |
| ESLint (Next.js core-web-vitals and TypeScript) | 0 errors, 0 warnings |
| `next build` (production) | Succeeds. Marketing pages are static; app pages are dynamic. |
| Vitest unit tests | 38 passed |
| Playwright end-to-end tests against the production build | 34 passed: 25 desktop (1440×900), 9 mobile (Pixel 7). The full suite passed in three consecutive runs (33 tests before the pagination test was added, then 34). |
| Clean install from the source archive | `npm ci`, `db:migrate` on an empty database, `npm run check`, `build` and `start` all succeed. Health, sitemap, sign-up and session work over HTTP. The cookie is `Secure; HttpOnly; SameSite=lax` in production. |
| `npm audit --omit=dev` | 0 vulnerabilities in runtime dependencies. 12 moderate issues exist in development tools only (esbuild and minimatch via drizzle-kit and others). |

### Unit tests

The unit tests cover projection, Terrarium decoding, contour tracing (including saddles), clipping, meshes, OSM parsing, the scene and sections. Every export format is opened by an independent reader:

- DXF: ezdxf in strict and audit modes, 0 errors.
- STL: trimesh confirms it is watertight with positive volume.
- PDF: pdfinfo and pdftotext; the output is one A3 page with a title block.
- SVG: an XML parser checks the layers.
- IFC: web-ifc checks the site, terrain, buildings and `IfcMapConversion`.
- ZIP: checked for its README.

### End-to-end tests (`tests/e2e`)

Every test fails on any browser console error or uncaught exception.

- **Studio**
  - Search, then generate the preview.
  - Layer counts and suggested interval; rebuild after changing the interval.
  - Draw a section with two clicks; profile chart with hover readout; section CSV.
  - ZIP with 7 formats; file names and DXF layers checked.
  - Visitors who try to save are asked to sign in. Unsaved work survives sign-up and is then saved.
  - Save, Ctrl+S, dirty state, reopen and settings restored.
  - Overpass down: terrain still works, the vector-tile fallback is tried, and the map layers can be retried.
  - Area form validation; a changed area marks the preview stale and blocks export.
- **Dashboard**: search, filter, sort, pagination (14 projects over two pages), duplicate, rename (with validation), delete, export history.
- **Authentication**
  - Client and server validation, show/hide password.
  - Duplicate email (case-insensitive), wrong password, protected-route redirect and return.
  - Signed-in users are redirected away from the login page; `//evil.example.com` is refused as a `next` target.
  - Cross-origin POST returns 403, malformed JSON returns 400, private APIs return 401.
  - Brute force returns 429, and a forged `X-Forwarded-For` prefix does not bypass it.
- **Account**: profile update, taken email, password change (validation, wrong current password, same password), signing out another real browser session, account deletion with password confirmation. The project rows are confirmed deleted in the database.
- **Site**
  - Every page: one h1, title, description, canonical link, landmarks, no image without alt text.
  - Every internal link and anchor resolves.
  - Calls to action, FAQ, theme toggle persists, branded 404.
  - robots, sitemap, Open Graph image and health endpoint.
  - Security headers (CSP, nosniff, no `x-powered-by`).
  - Back and Forward history, skip link focus.
- **Mobile**: no horizontal overflow on any page, menu, studio (generate, collapse the panel, export), dashboard and account.

Screens were also captured and reviewed on desktop (light and dark) and on mobile (light).

## Bugs found and fixed during QA

1. **Blank map in production.** MapLibre's stylesheet (`.maplibregl-map { position: relative }`, outside any cascade layer) overrode Tailwind's `absolute inset-0`, so the map container was 0 px high. The map now sits in a positioned wrapper.
2. **MapLibre web worker failed to load after bundling.** MapLibre 6 looks for its worker next to its own module file, which no longer exists once the bundler has hashed it into a chunk. The worker is now copied to `/vendor` by `postinstall`/`prebuild` and passed to `setWorkerUrl`.
3. **Dialogs had no accessible name.** Added `aria-labelledby` and `aria-describedby`.
4. **Back button showed the wrong page.** After an in-page link (`#formats`, the guide's table of contents, the skip link), pressing Back changed the URL but kept the previous page on screen, because the Next.js router ignores history entries without its state. `HashHistoryFix` copies the router state into those entries.
5. **Vector-tile fallback crashed** with a JSON parse error when the tile service returned an error. The status is now checked and a clear message is shown.
6. **Profile "Save changes" stayed enabled** after saving an email with capitals. The form now keeps the normalised values.
7. **Sign-up showed the same error twice** (under the field and in a banner). Field errors now appear only next to their field.
8. **Rate limiting used the first `X-Forwarded-For` entry,** which a client can forge. It now uses the entry added by the proxy.
9. **Landing page was 208 KB** (62 KB gzip). Compacting the hero contour paths brought it to 129 KB (28 KB gzip).
10. Earlier in development:
    - Section elevations drew background buildings over the ground.
    - Elevation grid labels were not at whole metres.
    - React `set-state-in-effect` lint errors in three components.
    - Marketing pages were dynamic because the header read cookies; they are now static with client-side auth state.
    - Several test expectations were wrong (PDF scale, OBJ check, contour levels).
11. Test infrastructure: the per-IP rate limit and the 7-day OSM cache made test runs depend on earlier runs. Tests now reset both in the disposable test database.

## Local mode (added 7 November)

`DATABASE_URL=pglite:./.data/pglite` runs Terraslice on embedded PGlite, so no PostgreSQL server is needed. `start-windows.bat` installs, builds, migrates and starts it.

Tested in Linux:
- migrations run twice without errors
- health, sign-up, project create and project list over the API
- 22 end-to-end tests (site, studio with sign-up and save, mobile) against the embedded database

## Limitations and what was not tested

- **Live data in the full studio.** The test sandbox has no internet access, so the end-to-end studio tests use synthetic elevation tiles, a mock Overpass and a mock Photon.
  - Earlier, in a real browser, I confirmed that Terrarium elevation tiles (CORS and decoding), OpenFreeMap styles, EOX satellite tiles and Photon work. The public Overpass mirrors were overloaded at the time, which is why the vector-tile fallback exists.
  - A full live run of the studio should be done after deployment.
- **Browsers.** Only Chromium was tested (desktop and Pixel 7 emulation). Firefox and Safari were not.
- **Deployment.** The Vercel + Neon deployment itself was not performed. A Dockerfile is not included because container images could not be downloaded here to test one.
- **Accounts.** There is no password reset by email and no email verification, because no email service is configured. A user who forgets their password cannot recover the account yet.
- **Data accuracy.** Elevation is a global model (about 30 m in most places), so contours are context, not survey data. OSM completeness varies by country.
- **Language.** English only.
