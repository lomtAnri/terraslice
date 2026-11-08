# Terraslice — production deployment

This guide deploys Terraslice for real users. It has not been deployed to a public host yet; every step below needs the owner's accounts (hosting, database, domain, email, payments). Nothing here has been done on the owner's behalf.

## 1. What you need

| Piece | Recommended | Notes |
| --- | --- | --- |
| Node.js host | Any host that runs `next start` behind HTTPS (a VPS with nginx or Caddy, Render, Railway, Fly.io), or Vercel | Node 20.9 or newer. One reverse proxy in front (see §5) |
| PostgreSQL 14+ | A managed database (Neon, Supabase, RDS, DigitalOcean) or your own | **Do not use PGlite** (`pglite:` URLs) in production: it is single-process and single-computer |
| Domain and TLS | Your domain; TLS from the host or Let's Encrypt | `NEXT_PUBLIC_SITE_URL` must be the final `https://` address before building |
| Email | Resend (supported now) or another provider added behind `src/lib/server/mail.ts` | Verify the sending domain (SPF, DKIM, DMARC) |
| Payments (optional) | Paddle (see `BRAND-STRATEGY.md` §6 for why) | Leave billing off until the account is approved |

## 2. Environment variables

Copy `.env.example` and set the values in the host's secret settings, never in a file committed to the repository.

| Variable | Required | Value |
| --- | --- | --- |
| `DATABASE_URL` | yes | `postgres://user:password@host:5432/terraslice?sslmode=require` |
| `NEXT_PUBLIC_SITE_URL` | yes, **at build time** | `https://your-domain` |
| `OSM_USER_AGENT` | yes | `Terraslice/1.0 (contact: you@your-domain)` — required by the Overpass and Nominatim usage policies |
| `MAIL_DRIVER`, `RESEND_API_KEY`, `MAIL_FROM` | yes for password reset | `resend`, the API key, `Terraslice <no-reply@your-domain>` |
| `NEXT_PUBLIC_LEGAL_*`, `NEXT_PUBLIC_CONTACT_EMAIL` | yes before launch, **at build time** | Company details for contact, terms and refunds pages |
| `DATABASE_POOL_MAX` | no | Connections per server instance (default 5). Keep `instances × pool` under the database limit |
| `THROTTLE_SCALE` | no | Multiplies the per-IP limits of the anonymous map endpoints (default 1) |
| `BILLING_ENABLED`, `PADDLE_*` | only when selling | See §8 |
| `INSECURE_COOKIES` | **never in production** | Only for testing a production build over plain `http://localhost` |

## 3. Build and start

```bash
npm ci
npm run build          # bakes NEXT_PUBLIC_* values into the client
npm run db:migrate     # applies drizzle/*.sql; safe to run on every deploy (only new migrations run)
npm start              # next start, port 3000 by default (PORT=…)
```

Run `npm run db:migrate` before the new version takes traffic. Migrations so far only add tables and columns (`0002` adds `auth_tokens`, `subscriptions`, `billing_events` and `users.email_verified_at`); none deletes data.

### Vercel

Set the variables in Project → Settings → Environment Variables, add `npm run db:migrate` as a step before deploy (or run it from your machine against the production database), and keep the default Node runtime. The OSM route has `maxDuration = 60`; large areas need a plan that allows it.

### A VPS with Caddy

```
your-domain {
  encode zstd gzip
  reverse_proxy 127.0.0.1:3000
}
```

Run the app with a process manager (systemd or pm2) so it restarts on failure, for example a systemd unit with `ExecStart=/usr/bin/npm start`, `WorkingDirectory=/srv/terraslice`, `Restart=always` and `EnvironmentFile=/etc/terraslice.env` (permissions 600).

## 4. Security settings that depend on the deployment

- **HTTPS only.** The app sends `Strict-Transport-Security` (two years) in production; do not serve it over plain HTTP.
- **Cookies** are `Secure`, `HttpOnly`, `SameSite=Lax` in production.
- **CSP and other headers** come from `next.config.ts`; keep the reverse proxy from overriding them.

## 5. Reverse proxy and rate limits

Sign-in, sign-up, password reset and the anonymous map endpoints are limited per client address. The address is read from the **last** `X-Forwarded-For` entry, which is correct behind exactly one proxy that appends the client address (Vercel, Caddy, nginx with `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`, most load balancers). Without any proxy the header can be forged; with two proxies the limits apply to the inner proxy. Deploy behind exactly one.

The map-endpoint limits are kept in memory per server process. With several instances each counts separately; that is acceptable for protecting the upstream services.

## 6. Backups and restore

### PostgreSQL

Managed databases: turn on automated daily backups with at least 7 days of retention and point-in-time recovery if offered.

Your own server, daily with cron:

```bash
pg_dump --format=custom --no-owner "$DATABASE_URL" > /backups/terraslice-$(date +%F).dump
find /backups -name 'terraslice-*.dump' -mtime +14 -delete
```

Copy the dumps off the server (object storage). Restore into an empty database:

```bash
createdb terraslice_restore
pg_restore --no-owner --dbname=postgres://…/terraslice_restore /backups/terraslice-2026-11-09.dump
```

Then point `DATABASE_URL` at it and run `npm run db:migrate` (it does nothing if the dump is current). **Test a restore once before launch** and note how long it took.

What is in the database: accounts, sessions, projects (settings and plan), imported files (`project_files`, gzip bytes), export history, auth tokens, subscriptions and the OSM cache (which can be emptied safely: `delete from osm_cache`).

### PGlite (the local Windows version)

The data is the `.data` folder next to the app. Close the Terraslice window first, then copy the folder (for example to a USB drive or cloud folder). To restore, close Terraslice and put the folder back.

## 7. Monitoring

- **Uptime:** point an uptime service (UptimeRobot, Better Stack, a cron job) at `https://your-domain/api/health`. It answers 200 with `{"status":"ok","database":"ok","latencyMs":…,"migrations":3,"mail":"resend"}` and 503 when the database is unreachable. It contains no secrets or user data.
- **Logs:** the server writes one JSON line per event to stdout (`api.error` with a request id, `mail.*`, `billing.*`). Email addresses are masked and secrets redacted (`src/lib/server/log.ts`). Collect them with the host's log viewer or ship them to a log service; set an alert on `"level":"error"`.
- **Error reports from users:** a server error shows the request id ("Reference ab12cd34") so it can be found in the logs.
- **Backups:** have the backup job report success (for example a healthcheck ping at the end of the cron line) so a silent failure is noticed.

## 8. Turning on billing (later)

1. Create the Paddle account and pass its review (it needs the live site with pricing, terms, refund policy and contact details).
2. Create the Pro and Studio prices; note their ids.
3. Add a notification destination for `subscription.*` events pointing at `https://your-domain/api/billing/paddle-webhook`; store its secret as `PADDLE_WEBHOOK_SECRET`.
4. Set `PADDLE_PRICE_PRO` and `PADDLE_PRICE_STUDIO`.
5. Wire the checkout button on `/billing` with Paddle.js (not done yet; it needs the client-side token and a CSP entry for Paddle's script and frames). Pass `customData: { userId }` so webhooks find the account.
6. Test in Paddle's sandbox: purchase, renewal, cancellation, failed payment. Only then set `BILLING_ENABLED=1` and rebuild (the pricing page reads it at build time).

While `BILLING_ENABLED` is unset, every account keeps every feature, the pricing page says the plans are not on sale yet, and the webhook answers 404 unless its secret is set.

## 9. After deploying

- [ ] `https://your-domain/api/health` returns `ok`
- [ ] Sign up, receive the confirmation email, reset the password from a second browser
- [ ] Generate a site, save, reload, export DXF and PDF
- [ ] `https://your-domain/sitemap.xml` and `/robots.txt` show the real domain
- [ ] Submit the sitemap in Google Search Console (`SEO-CHECKLIST.md`)
- [ ] Run through `LAUNCH-CHECKLIST.md`
