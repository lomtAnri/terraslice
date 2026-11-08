# Terraslice — production implementation report (round 1)

Date: 9 November 2026. Scope: the audit in `PRODUCTION-READINESS-AUDIT.md`, then P0, P1 and part of P2 from `PRODUCTION-IMPLEMENTATION-PLAN.md`.

## 1. Overall launch readiness

**Not ready for a paid public launch yet.** The code-level blockers found in the audit are fixed and tested, but launch needs things only the owner can provide: production hosting and PostgreSQL, a domain, a mail provider account, company details for the legal pages, a legal review, a payment provider account, and tests in Firefox and Safari. A free public beta is close: it needs hosting, a database, a domain and the mail provider.

## 2. Verified facts versus assumptions

Verified (by tests actually run in this round, listed in §6): everything marked "fixed" or "done" below.
Not verified: behaviour on a production host, real email delivery (the outbox driver was used), Paddle sandbox flows (no account), Firefox/Safari/Edge, performance budgets, the domain and trademark availability beyond what `BRAND-STRATEGY.md` states.

## 3. Critical issues fixed

| Issue | Fix | Test |
| --- | --- | --- |
| Email could be changed without the password (account takeover path) | Current password required; old address notified; new address must be confirmed; old reset links invalidated | e2e `account.spec` |
| Anonymous data endpoints could be abused (Overpass, Nominatim, Open-Meteo) | Per-IP sliding-window limits, 429 with `Retry-After` | unit `server.test` |
| No password reset | Forgot/reset flow with hashed single-use 30-minute tokens, same answer for unknown emails, limits, all sessions ended, notice email | e2e `recovery.spec` |
| No email verification | Confirmation link (48 h) at sign-up and email change, resend with a limit, banner until confirmed | e2e `recovery.spec` |
| Site plan PDF was a picture | Vector PDF and SVG of the drawing view with true line weights and selectable text | unit `plan-sheet.test`, e2e `plan.spec` |
| Non-Latin text became "?" in every PDF | Subsets of Noto Sans and Noto Sans Georgian embedded in all PDFs | unit `export.test` (pdftotext, pdffonts), `plan-sheet.test` (glyph rendering) |
| Chosen plan scale could silently crop the drawing | Panel warning with sizes, the fitting scale and larger papers; download message states it | unit + e2e |
| DPI silently capped | Panel warning before download and the dpi used in the message | unit (`maxRasterDpi`) |

## 4. Other work done

- Plan sheet: A0, auto orientation, scales 1:50–1:10,000, PDF/SVG/PNG/JPEG, dpi 72–600 with Draft/Standard/High/Ultra presets, JPEG quality, transparent PNG, drawing number, coordinate note, leaving surroundings categories and plan layers off the sheet, SVG layers named for Illustrator/Inkscape.
- Export tab: 1:50 and 1:100 added.
- HSTS and Cross-Origin-Opener-Policy in production.
- JSON server logs with redaction and request ids; errors show a reference id.
- Health check with database latency, migration count and mail driver.
- Billing foundation, **off by default**: plans, subscriptions and billing-event tables (migration 0002, additive), Paddle webhook with signature verification and idempotency, per-plan project limits when switched on, billing page, pricing page marked "not on sale yet".
- Public pages: features, pricing, contact, refunds and cancellation, cookies, nine task pages for search intents; header, footer and sitemap updated; privacy and terms updated with placeholders for company details (highlighted until set through `NEXT_PUBLIC_LEGAL_*`).
- Landing page features updated to cover analysis and the plan editor.
- Docs: audit, plan, report, security, export system, deployment (incl. backups and restore), launch checklist, brand strategy (with domain/trademark status and payment provider research), SEO checklist; README and the user guide updated.

## 5. Files

New: `src/lib/server/{log,throttle,mail,billing}.ts`, `src/lib/auth/{tokens,emails}.ts`, `src/lib/billing/{plans,paddle}.ts`, `src/lib/plan/sheet.ts`, `src/lib/export/fonts.ts`, `src/lib/legal.ts`, `src/lib/solutions.ts`, `src/components/studio/plan/vector.ts`, `src/components/auth/recovery-forms.tsx`, `src/components/site/legal-value.tsx`, pages `forgot-password`, `reset-password`, `verify-email`, `billing`, `features`, `pricing`, `contact`, `refunds`, `cookies`, `solutions/[slug]`, API routes `auth/{forgot,reset,verify}`, `account/verify-email`, `billing`, `billing/paddle-webhook`, migration `drizzle/0002_auth_tokens_billing.sql`, `public/fonts/*` (OFL fonts with licence and README), tests `server.test.ts`, `plan-sheet.test.ts`, `billing.test.ts`, `recovery.spec.ts`, and the nine docs.

Changed: `src/lib/db/schema.ts`, `src/lib/server/http.ts`, `src/lib/auth/{session,types}.ts`, `src/lib/validation.ts`, `src/lib/plan/model.ts` (sheet settings, backward compatible), `src/lib/settings.ts` (1:50), `src/lib/export/{pdf,style,section-export}.ts`, `src/lib/client/paper.ts`, `src/components/studio/{studio,export-panel}.tsx`, `src/components/studio/plan/{export,plan-panel}.tsx`, `src/components/studio/analysis/card.ts`, `src/components/studio/sun/sheet.ts`, account, auth, dashboard, header, footer, app nav, landing, help, privacy and terms pages, the API routes for account, password, signup, projects, duplicate, exports, health, osm, landcover, wind and geocode, `next.config.ts`, `playwright.config.ts`, `.env.example`, `README.md`, `docs/IMPLEMENTATION_PROGRESS.md`, `tests/unit/export.test.ts`, `tests/e2e/{account,plan,site}.spec.ts`, `tests/e2e/helpers.ts`.

## 6. Tests actually executed

| Check | Result |
| --- | --- |
| `tsc --noEmit` | clean |
| `eslint .` | clean |
| Unit (Vitest), 12 files | **151 passed, 0 failed** (export readers ezdxf, trimesh and poppler present, so nothing was skipped) |
| End-to-end (Playwright, Chromium desktop + Pixel 7 profile, against a production build and PostgreSQL 16) | **51 passed, 0 failed** |
| `next build` | succeeds |
| `npm audit --omit=dev` | 0 vulnerabilities |
| Firefox, WebKit (Safari), Edge | **Not run**: the browsers could not be downloaded in the build environment (blocked host). The config has `E2E_BROWSERS=all` projects ready to run where they can be installed |

The real-world workflow in the brief was covered by automated tests except: email delivery through a real provider (outbox used), and subscription access (billing has no provider account yet).

## 7. Security findings

See `SECURITY-AUDIT.md`. Fixed: S1 (email change), S2 (reset/verification), S3 (proxy limits), S4 (HSTS), S9 (logging). Open, low: S5 (inline scripts in CSP), S6 (proxy topology, documented), S7 (upload size check), S8 (dev-tool advisories).

## 8. Export validation

DXF 2D/3D (ezdxf), STL (watertight, trimesh), OBJ (trimesh), IFC 4 (web-ifc), PDF (page size, text, embedded fonts with Unicode maps), SVG (layers), GeoJSON (every layer), sections (DXF, CSV, PDF), plan sheet: 20 m at 1:200 = 100.000 mm, A3 page 1190.55 × 841.89 pt, no images in the vector PDF, Georgian and Cyrillic text extracted from the PDF, glyphs render after subsetting.

## 9. Brand recommendation

Keep **Terraslice** for the beta and secure `terraslice.app` (no registry record found). `terraslice.com` is registered to an unrelated "TerraSlice" Shopify store; check what it sells and run a trademark clearance (classes 9 and 42, US/EU/Georgia) before paid launch. Backup: **Orthoplot** (no .com/.app record, no US marks). Details and the safe rename plan in `BRAND-STRATEGY.md`. Nothing was renamed.

## 10. Deployment requirements (from the owner)

1. Hosting for Node.js behind HTTPS and one reverse proxy.
2. PostgreSQL with automated backups.
3. The domain; `NEXT_PUBLIC_SITE_URL` set before building.
4. A Resend account (or another provider) with a verified sending domain.
5. Company details for `NEXT_PUBLIC_LEGAL_*` and a lawyer's review of terms, privacy and refunds.
6. `OSM_USER_AGENT` with a contact address.
7. Later: a Paddle account and the Paddle.js checkout wiring (`PRODUCTION-DEPLOYMENT.md` §8).

## 11. Remaining work and rough estimate

| Item | Priority | Estimate |
| --- | --- | --- |
| Deploy to the chosen host, connect mail, run the launch checklist | P1 | 1 day with the accounts in hand |
| Firefox/Safari/Edge testing and fixes | P2 | 1–2 days |
| Paddle checkout and customer portal in the UI, sandbox tests | P1 for selling | 2–3 days after the account is approved |
| Full UI/UX redesign to a new visual identity (this round kept the existing design system and added pages in it) | P2 | 1–2 weeks, needs design direction from the owner |
| Offset command and dimension lines in the plan editor | P2 | 2–3 days |
| Nonce-based CSP, shared rate-limit store, streaming upload limit | P2 | 1–2 days |
| PDF layers (optional content), DXF of the plan editor drawing | P3 | 2–4 days |
| Measured performance budgets (Lighthouse, large DXF import timings) | P2 | 1 day |
| Team workspaces and sharing | P3 | weeks |
