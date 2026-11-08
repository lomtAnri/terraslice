# Terraslice — security audit

Date: 9 November 2026. Method: code review of every route handler, the auth and session code, the database access and the headers; automated tests for the fixes; `npm audit`. No external penetration test has been done; one is recommended before taking payments.

## 1. Summary

| # | Finding | Severity | Status |
| --- | --- | --- | --- |
| S1 | Email change did not require the current password (stolen session → change email → reset password → account takeover) | High once password reset exists | **Fixed**: the current password is required to change the email; the old address is notified; the new one must be confirmed; reset links sent to the old address stop working. e2e tested |
| S2 | No password reset or email verification | Medium (availability and trust) | **Fixed**: single-use, hashed, expiring tokens (reset 30 min, confirm 48 h), same answer for unknown addresses, rate limits, all sessions ended after a reset, notice emails. e2e tested. Needs a real mail provider in production |
| S3 | Anonymous proxy endpoints had no rate limit | Medium (abuse of upstream services, blocking, cost) | **Fixed**: per-IP sliding windows for `/api/osm` (30/10 min), `/api/landcover` (40), `/api/wind` (30), `/api/geocode` (300), 429 with `Retry-After`. Unit tested. Per process (see §4) |
| S4 | No HSTS header | Low | **Fixed**: `Strict-Transport-Security: max-age=63072000; includeSubDomains` in production, plus `Cross-Origin-Opener-Policy: same-origin` |
| S5 | CSP allows inline scripts | Low (mitigated) | Open. React escapes output; no user HTML is rendered; JSON-LD is escaped. A nonce-based CSP is a later hardening step |
| S6 | Rate limits trust the last `X-Forwarded-For` entry | Low with one proxy | Documented in `PRODUCTION-DEPLOYMENT.md` §5 |
| S7 | File upload reads the whole body before checking size when no `Content-Length` is sent | Low | Open; bounded by the platform's body limit |
| S8 | Development tools have 12 moderate advisories | Informational | Open; not shipped (`npm audit --omit=dev`: 0) |
| S9 | Raw errors were logged with `console.error` (could include personal data) | Low | **Fixed**: JSON logs with redaction of secret-named fields, masked emails and tokens in URLs; a request id is returned to the user. Unit tested |

## 2. Authentication and sessions

- Passwords: scrypt (N=16384, r=8, p=1, 64-byte key, 16-byte salt per user), NFKC-normalised, compared in constant time; unknown emails are checked against a dummy hash so timing does not reveal accounts. 8 to 200 characters.
- Sessions: 32 random bytes in an `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookie; only the SHA-256 is stored; 30-day expiry renewed after 15 days; "sign out other devices"; all sessions dropped after a password reset, other sessions after a password change.
- Login limits: 8 failures per email and 30 per IP in 15 minutes. Sign-up: 10 per IP per hour. Reset requests: 3 per email and 10 per IP per hour. Reset and confirm link use: 20 and 30 failures per IP per hour. Resend of the confirmation: 3 per user per hour.
- Email links point at `NEXT_PUBLIC_SITE_URL`, never at the request's `Host` header (no host-header poisoning). The reset and confirm pages send no referrer.
- A reset link only works if the account still has the address it was sent to.

## 3. Authorisation

Every project, file and export-log route loads the project through `ownedProject(userId, id)`, which returns 404 for projects of other users (no information leak). File ids are validated against `^[A-Za-z0-9_-]{1,40}$`. Account deletion requires the password. The billing webhook is inactive without its secret, verifies an HMAC signature over the raw body with a 5-minute window, and ignores repeated event ids.

## 4. Abuse and availability

The anonymous limits are in memory per server process, so with N instances a client can make up to N times the requests. That still protects Overpass, Nominatim, Photon and Open-Meteo from a single noisy client; a shared store (Redis or the database) would make the limit global if needed. OSM results are cached for 7 days and wind statistics per place.

## 5. Input handling

- All JSON bodies are size-limited and validated with zod; errors return field messages, never stack traces.
- SQL: Drizzle query builder with bound parameters only.
- Output: React escaping; DXF/KML text is rendered as text; SVG export escapes text and attributes; emails escape every interpolated value.
- CSRF: `SameSite=Lax` cookies plus an `Origin` check on every non-GET API request.
- Open redirects: the `next` parameter accepts only same-site paths (e2e tested).

## 6. Headers

`Content-Security-Policy` (default-src self; frame-ancestors none; form-action self; base-uri self), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy` (camera and microphone off, geolocation self), `Cross-Origin-Opener-Policy: same-origin`, `Strict-Transport-Security` in production. `X-Powered-By` is off.

## 7. Secrets

No secrets in the repository or the packages (`.env*` excluded). `.env.example` contains names and placeholders only. Logs redact secret-named fields. The health endpoint exposes no configuration values beyond the mail driver name.

## 8. Recommended next steps

1. Nonce-based CSP without `'unsafe-inline'` for scripts.
2. A shared rate-limit store if more than one instance runs.
3. Streaming size check for file uploads.
4. An external penetration test before taking payments.
5. Optional: limit what unconfirmed accounts can do (the owner's decision).
