# Terraslice — final launch report

Round of 11 November 2026, following the master brief. Companion documents: `TERRASLICE_FINAL_AUDIT.md` (what was checked), `TERRASLICE_FEATURE_MATRIX.md` (every feature and its status), `TERRASLICE_DATA_ARCHITECTURE.md`, `TERRASLICE_MASTER_ROADMAP.md`, `TERRASLICE_PRODUCTION_LAUNCH.md`.

## 1. Final test run

All on the final code of this round, in this order:

| Check | Result |
| --- | --- |
| `npm ci` | passed |
| `npm audit --omit=dev` | 0 vulnerabilities (12 moderate in dev tools only) |
| `npm run typecheck` | passed |
| `npm run lint` | passed, 0 warnings |
| `npm test` | **223 passed**, 20 files |
| `npm run build` | passed |
| `npx playwright test` | **57 passed** (desktop and mobile, Chromium), 6.0 min (after the building editor) |

Not tested: Firefox and Safari (could not be installed in the sandbox); outside services live (the suite uses stand-ins; the real services were checked by hand on the PC in earlier rounds).

## 2. What was built in this round

| Feature | Phase | Status | Evidence |
| --- | --- | --- | --- |
| Audit and five planning documents | 1 | VERIFIED AND WORKING | this folder |
| **Sun hours** — hours of direct sun per day on the ground, for a date or averaged (year, Oct–Mar, Apr–Sep), shadows from terrain, buildings and tree crowns; legend in hour bands; note with the mean, the maximum and the share of open ground over a chosen threshold; downloadable like every diagram | 4 | VERIFIED AND WORKING | `sunlight.test.ts` (11): day length within 9 min of sunrise–sunset, building shadow length = height ÷ tan(altitude), diagonal sun, slopes facing away from a low sun, tree crowns, north vs south of a block at the equinox; `analysis.test.ts`; studio e2e (date and year average, threshold) |
| Built-in EPSG list (about 250 codes) with datum shifts; `.prj` that names a built-in code uses it | 2 | VERIFIED AND WORKING | `epsg.test.ts` (6): grid origins, zone meridians, datum shifts within 0.003° |
| EPSG and proj4 fields in the plan import dialog | 2 | IMPLEMENTED BUT NOT FULLY VERIFIED | conversion unit-tested; the dialog fields have no e2e test |
| Earthworks estimate (balanced platform) for the parcel and buildable area | 3 | VERIFIED AND WORKING | `parcel.test.ts` (10 % slope: cut = fill ≈ 225 m³ as calculated by hand); studio e2e |
| Site plan as DXF in UTM metres, one CAD layer per plan layer, Georgian text | 8 | VERIFIED AND WORKING | unit round trip through the app's own DXF reader; plan e2e download |
| Fix: DXF text with `\U+XXXX` escapes is read as Unicode | 2 | VERIFIED AND WORKING | unit round trip |

Help, features and solution pages describe the new features and their limits.

## 3. Status of the twelve phases

Counted from `TERRASLICE_FEATURE_MATRIX.md`.

| Phase | Verified | Partial | Needs owner | Not implemented / blocked |
| --- | --- | --- | --- | --- |
| 1 Verification, security | 7 | — | — | other browsers; shared rate-limit store |
| 2 GIS, imports, EPSG | 9 | EPSG dialog fields | DWG (licensed converter) | online EPSG lookup; GeoTIFF/GeoPackage/CSV import |
| 3 Terrain | 6 | earthworks to a chosen level | — | watersheds and flow; survey-grade data |
| 4 Solar | 5 (incl. sun hours) | — | — | proposed buildings in sun hours; façades; radiation with cloud |
| 5 Urban | 5 | — | — | amenity distances; transit; CFD (never claimed) |
| 6 Parcels, feasibility | 5 | — | — | official zoning data (never invented); costs |
| 7 3D, massing | 3 | — | — | generative massing |
| 8 Plan editor | 4 (incl. DXF export) | — | — | offset, parallel snap, distribute, select by type, stairs/gates, presets, DWG export |
| 9 Exports, reports | 3 | — | — | combined site report |
| 10 AI | — | — | provider and key | everything |
| 11 SaaS, billing | 2 | — | email (Resend), billing, prices | teams |
| 12 UI, SEO, production | 4 | — | legal details, domain | Vercel auto-deploy **blocked** (GitHub not linked) |

Honest summary: the core product (site context, terrain, sun including the new sun-hours analysis, analysis diagrams, parcels, the site plan editor and exports) is tested and working. The commercial layer (email, billing, legal pages, public domain) is built but waits for the owner. AI, generative massing, reports and several plan-editor commands are not built yet.

## 4. Deployment

- **Owner's PC:** updated with this release (see the conversation for the health check).
- **Vercel:** not updated. Blocked until GitHub is linked in claude.ai Connectors.

## 5. Owner actions

In order of importance:

1. **Link GitHub** in claude.ai Connectors so releases can be pushed to `lomtanri/terraslice` and Vercel can deploy them.
2. **Company details** for the legal pages (`NEXT_PUBLIC_LEGAL_NAME`, `…_ADDRESS`, `…_COUNTRY`, `…_REGISTRATION`, `NEXT_PUBLIC_CONTACT_EMAIL`). Real details only.
3. **Email:** Resend account, verified domain, `RESEND_API_KEY`, `MAIL_FROM`.
4. **Domain** and `NEXT_PUBLIC_SITE_URL`; production Postgres in `DATABASE_URL`; `OSM_USER_AGENT` with a contact address.
5. **Prices and billing**, only when you decide to charge: approve or change the proposed prices; Paddle products, webhook secret, sandbox tests; then `BILLING_ENABLED=1`.
6. **AI provider and key**, if you want Phase 10.
7. **DWG**: decide whether to license a converter.

No credential was found exposed, so nothing needs rotating.
