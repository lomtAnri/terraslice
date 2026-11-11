# Terraslice — final audit

Audit date: 11 November 2026. Repository: the Terraslice Next.js app (`terraslice/`), as deployed to the owner's Windows PC and to Vercel (`terraslice.vercel.app`, repo `lomtanri/terraslice`).

Everything below was run on the real repository in the Linux build sandbox. Results are copied from the actual output; nothing is marked as passing that was not run.

## 1. Checks run

| Check | Command | Result |
| --- | --- | --- |
| Clean install | `npm ci` | Passed. 478 packages added, 485 audited. |
| Production dependency audit | `npm audit --omit=dev` | **0 vulnerabilities.** |
| Full dependency audit | `npm audit` | 12 moderate, all in development tools (`esbuild` ≤ 0.24.2 through `drizzle-kit`, `minimatch` 7–11). None ship to the browser or the server bundle. |
| Type check | `npm run typecheck` (`tsc --noEmit`) | Passed, 0 errors. |
| Lint | `npm run lint` (ESLint) | Passed, 0 errors, 0 warnings. |
| Unit tests (before this round) | `npm test` (Vitest) | 17 files, **199 passed**. |
| Production build | `npm run build` (Next.js 16.4.5, Turbopack) | Passed. |
| End-to-end (before this round) | `npx playwright test` (desktop + mobile projects, Chromium) | **56 passed** in 6.0 min. |
| Unit tests (after this round) | `npm test` | 19 files, **219 passed**. |
| End-to-end (after this round) | `npx playwright test` | See `TERRASLICE_FINAL_LAUNCH_REPORT.md` §1 for the final run. |

Notes on the test setup:

- Playwright starts the app with `next start`, so `npm run build` must run before the e2e suite (a stale build silently tests old code).
- The e2e suite uses a local Postgres (sandbox) and mocks every outside service (OpenStreetMap, elevation tiles, wind, geocoding, mail) with `tests/e2e/mock-services.mjs` and route fixtures. The tests prove the app's behaviour, not the availability of those services.
- Firefox and WebKit could not be downloaded in the sandbox, so browsers other than Chromium are **not tested**.

## 2. Security review

| Area | Finding | Status |
| --- | --- | --- |
| Secrets in the repository | Searched `src`, `scripts`, `docs`, `tests` and `public` for key patterns (Stripe/Paddle-style keys, AWS keys, private keys, Slack/GitHub tokens, `api_key=`). **None found.** `.env*` is git-ignored except `.env.example`, which holds names only. | OK |
| Local environment file | `.env.local` (sandbox) holds only `DATABASE_URL` and `NEXT_PUBLIC_SITE_URL`. Values were not printed. No credential needs rotation. | OK |
| Client-exposed variables | Only `NEXT_PUBLIC_*` values reach the browser: site URL, map/terrain/DEM/satellite tile URLs, legal details, contact email. No secret is prefixed `NEXT_PUBLIC_`. | OK |
| Server secrets | `RESEND_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `DATABASE_URL` are read only on the server. The logger masks secrets, email addresses and tokens (unit-tested). | OK |
| HTTP headers | CSP (no `unsafe-eval` in production), `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, strict referrer policy, COOP, Permissions-Policy, HSTS in production over HTTPS. | OK |
| CSRF | Every API route is wrapped by `route()`, which rejects a cross-site `Origin` on any non-GET request; session cookies are `SameSite`. | OK |
| Rate limits | Login, signup, reset, verify, password change and account deletion are limited per IP and per account (database-backed). OSM, geocoding, landcover and wind proxies are throttled per IP (in-memory). | OK; the in-memory throttle is per server instance (see §4). |
| Input validation | All JSON bodies are parsed with zod and a size cap (`readJson`). | OK |
| Passwords | Hashed with scrypt; sessions are random tokens stored hashed. | OK |
| Errors | No stack traces reach clients; 500s carry a reference id that is logged. | OK |
| Personal data | No analytics or tracking scripts. Uploaded project files are private to their owner. | OK |

## 3. What exists (inventory)

Counted from the code, not from earlier documents.

- **Pages:** home, features, pricing, help, data sources, solutions (per-use landing pages), contact, privacy, terms, cookies, refunds; login, signup, verify email, forgot/reset password; dashboard, account, billing; studio (new and saved projects).
- **API routes (23):** auth (signup, login, logout, session, verify, forgot, reset), account (profile, password, sessions, verify email, delete), projects (list/create, read/update/delete, duplicate, files), exports log, billing (status, Paddle webhook), proxies for OpenStreetMap, geocoding, land cover and wind, health.
- **Engine (web worker):** elevation from Mapterhorn with AWS Terrain Tiles as fallback and gap repair; contours; OSM scene (buildings with heights, roads, rail, water, vegetation, trees, land use, bridges); sections; 3D sun model; analysis diagrams; parcel analysis; exports.
- **Studio tabs:** Area, Parcel, Layers, Sections, Sun, Analysis, Plan, Export.
- **Analysis diagrams (15):** figure-ground, streets and green, land use, building heights, building use, building age, walking distance, road noise, shadows, **sun hours (new)**, wind, elevation, slope, aspect, 3D sketch.
- **Imports:** DXF (with Georgian AcadNusx text), GeoJSON, KML/KMZ, Shapefile (.zip or loose files with .prj); into the plan editor also PNG/JPEG/WebP/TIFF and PDF pages.
- **Exports:** DXF 2D/3D, SVG, PDF, STL, OBJ, IFC, GeoJSON; section DXF/SVG/PDF/CSV; insolation sheets; analysis diagrams and sheets (PDF/PNG/JPEG/SVG); site plan sheet (PDF/SVG/PNG/JPEG) and **site plan DXF (new)**.

## 4. Gaps and risks found

1. **Throttling is per instance.** The API throttle for outside-service proxies is in memory; on Vercel each instance has its own counters. Auth limits are in the database and are not affected. Acceptable for launch; a shared store (Redis/Upstash) is the fix if abuse appears.
2. **Distant terrain is not seen by sun calculations.** Shadows come only from terrain inside the loaded area. Documented in the app.
3. **Global elevation is 30 m class in most places.** Mapterhorn uses finer national models where they exist, but nothing in the app is survey grade, and the app says so.
4. **No DWG import.** Deliberate: there is no reliable licence-free reader. A DXF parser is never advertised as DWG.
5. **Billing code exists but is switched off** (`BILLING_ENABLED` unset). Prices in `src/lib/billing/plans.ts` are marked as *proposed* and need the owner's approval before any payment is enabled.
6. **Legal pages show placeholders** (`[COMPANY LEGAL NAME]` etc.) until the owner sets the `NEXT_PUBLIC_LEGAL_*` variables with real details.
7. **Vercel auto-deploy from GitHub is blocked** until GitHub is linked in claude.ai Connectors; the PC deployment is updated by hand with the release zip.
8. **Browsers other than Chromium are untested** (see §1).

## 5. Changes made in this round

See `TERRASLICE_FINAL_LAUNCH_REPORT.md` for the full list with test evidence. In short: sun hours analysis (Phase 4), a built-in EPSG list and `.prj` code recognition (Phase 2), cut-and-fill earthworks estimates for parcels (Phase 3), DXF export of the site plan (Phase 8), and reading `\U+XXXX` text escapes in DXF imports (a bug fix found while testing the plan DXF).
