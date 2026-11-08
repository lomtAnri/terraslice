# Terraslice — production implementation plan

Based on `PRODUCTION-READINESS-AUDIT.md` (9 November 2026). Work goes in priority order: P0 before P1, P1 before P2. Every step is tested before the next one starts. Nothing here renames the product, changes a domain, deletes data or adds paid infrastructure; those need the owner's approval and are listed at the end.

## P0 — launch blockers

| # | Work | Files | Test |
| --- | --- | --- | --- |
| P0-1 | Email change requires the current password; the session list is kept; a changed email is marked unverified once verification exists | `api/account/route.ts`, `lib/validation.ts`, account form | e2e: change without / with a wrong / with the right password |
| P0-2 | Per-IP rate limits for the anonymous proxies (`/api/osm`, `/api/landcover`, `/api/wind`, `/api/geocode`): an in-memory sliding window per server process, generous enough for normal use, 429 with a clear message and `Retry-After` | `lib/server/throttle.ts`, the four routes | unit: window and reset; e2e: the API returns 429 after the limit (test-only low limit through an env variable) |

## P1 — required for a commercial launch

| # | Work | Notes |
| --- | --- | --- |
| P1-1 | **Password reset**: request form (same answer whether or not the email exists), single-use token (32 random bytes, only its SHA-256 stored), 30-minute expiry, rate limited per email and IP, all sessions dropped after a reset | new table `auth_tokens` (migration 0002, additive) |
| P1-2 | **Email verification**: token sent at sign-up and after an email change, 48-hour expiry, banner until verified, resend with a limit. Unverified accounts keep working (no lock-out) until the owner decides otherwise | `users.email_verified_at` (migration 0002, additive) |
| P1-3 | **Mailer**: a small interface with two drivers. `MAIL_DRIVER=outbox` (default for local use) writes messages as files to `.data/outbox` and never logs links; `MAIL_DRIVER=resend` sends through the Resend HTTP API (`RESEND_API_KEY`, `MAIL_FROM`). Any other provider can be added behind the same interface | needs the owner's mail account for production |
| P1-4 | **Vector plan PDF and SVG**: the drawing view written as vector paths and text (true line weights in mm, dashes, fills with opacity, hatches, clipping to the frame), with the title block, scale bar and north arrow as vector. The presentation view stays raster (its textures are images) at the chosen DPI, with the frame, title block and labels as vector on top | new `components/studio/plan/vector.ts`; reuses the model geometry |
| P1-5 | **Plan sheet settings**: A0; scales 1:50–1:2000 plus the existing larger ones and "fit"; DPI 72/96/150/200/300/450/600 with raster quality presets (Draft 96, Standard 150, High 300, Ultra 600) and a manual override; a warning with the fitting scale and larger paper sizes when the drawing does not fit (no silent cropping); export-only layer selection; transparent PNG; JPEG quality; drawing number, export date and CRS in the title block | `lib/plan/model.ts` sheet schema (backward compatible), plan panel, export |
| P1-6 | **Unicode fonts in PDFs**: embed an open-licence font that covers Latin, Georgian, Cyrillic and Greek (Noto Sans family, SIL OFL) with `@pdf-lib/fontkit`, subset per file, so place names and titles are no longer replaced by `?` and text stays selectable | Export tab PDF, plan PDF, analysis and insolation PDFs |
| P1-7 | 1:50 in the Export tab scale list | `lib/export/style.ts` |
| P1-8 | HSTS and `Cross-Origin-Opener-Policy` in production | `next.config.ts` |
| P1-9 | **Logging**: one server logger that adds a request id, redacts secrets (password, token, key, authorization, cookie fields, emails) and logs export/API failures | `lib/server/log.ts`, `route()` wrapper |
| P1-10 | **Health**: `/api/health` reports database latency, the migration level and the mail driver (no secrets) | |
| P1-11 | **Legal and trust pages**: contact, refund and cancellation, cookie information (only essential cookies are used), data processing section; owner details as clearly marked placeholders | `(site)` pages, footer, sitemap |
| P1-12 | **Billing architecture, switched off by default**: plan catalogue (Free, Pro, Studio as proposed in the brief), `subscriptions` and `billing_events` tables, entitlement helper, provider adapter interface with webhook signature verification and idempotency, billing page that says billing is not active yet. `BILLING_ENABLED` unset means everyone keeps full access exactly as today. No provider is wired live until the owner chooses one | migration 0002 (additive) |
| P1-13 | **Deployment**: `.env.example` with every variable (placeholders only), `PRODUCTION-DEPLOYMENT.md` (Node host or Vercel, PostgreSQL, migrations, proxy and rate limits, HTTPS, backups with `pg_dump` and restore, PGlite folder backup, monitoring) | |

## P2 — product quality

| # | Work |
| --- | --- |
| P2-1 | `BRAND-STRATEGY.md` from web research: assessment of Terraslice and alternatives, verification status of domains and trademarks, positioning, tagline, safe migration plan. No rename |
| P2-2 | Public pages: features page, pricing page (proposed prices, marked as not yet on sale while billing is off), documentation hub linking the guide and data pages, SEO landing pages for the nine search intents with unique copy and real screenshots only where they exist |
| P2-3 | `SEO-CHECKLIST.md` with a Search Console guide; sitemap updated |
| P2-4 | UI consistency pass on the public pages and auth pages (forgot/reset/verify screens in the same style), empty/loading/error states checked |
| P2-5 | Cross-browser runs: Playwright Firefox and WebKit projects if their browsers can be installed in the build environment; otherwise listed as not verified |
| P2-6 | Offset command and dimension lines in the plan editor |
| P2-7 | Nonce-based CSP; streaming size check on file uploads |
| P2-8 | `EXPORT-SYSTEM.md` describing every format, its settings and its validation |

## P3 — later

Team workspaces and sharing, real-time collaboration, vector PDF layers (optional content groups), DWG, satellite underlay in the plan, measured performance budgets in CI, analytics with consent, more analysis tools.

## Needs the owner's decision

- Renaming the product (see `BRAND-STRATEGY.md`).
- The production domain and hosting (paid infrastructure).
- The payment provider and the legal entity's country.
- The mail provider account and sending domain (DNS records SPF/DKIM).
- Company details for the legal pages.
- Whether unverified email addresses should be limited (and how) once verification is live.
