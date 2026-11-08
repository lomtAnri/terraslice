# Terraslice — launch checklist

Tick an item only when it has been verified in the environment that will serve real users. "Code ready" means implemented and tested in development; the item still needs to be done or checked on production.

## Security and accounts

- [ ] Email change requires the current password (P0-1)
- [ ] Anonymous proxies are rate limited (P0-2)
- [ ] Password reset works with real email delivery
- [ ] Email verification works with real email delivery
- [ ] HTTPS everywhere, HSTS sent
- [ ] Exactly one trusted reverse proxy in front of the app (rate limits read the last `X-Forwarded-For` entry)
- [ ] `INSECURE_COOKIES` is not set in production
- [ ] Secrets only in the host's secret store; `.env*` files are not in the repository or in packages
- [ ] Runtime dependencies: `npm audit --omit=dev` shows no high or critical advisory

## Data and projects

- [ ] PostgreSQL (not PGlite) in production, with TLS (`sslmode=require` for hosted databases)
- [ ] Migrations applied (`npm run db:migrate`) as part of every deploy
- [ ] Automated daily backups with at least 7 days kept; a restore has been tested once
- [ ] Projects, imported files and the plan save and reopen correctly on production

## Exports

- [ ] DXF opens in AutoCAD or BricsCAD in metres with named layers
- [ ] Export tab PDF prints at the stated scale (measure the scale bar on paper)
- [ ] Plan PDF (drawing view) is vector: lines stay sharp at any zoom, text is selectable
- [ ] Georgian and other non-Latin text appears correctly in PDFs
- [ ] STL is watertight; OBJ and IFC open in Rhino/Blender and ArchiCAD/Revit

## Website and SEO

- [ ] `NEXT_PUBLIC_SITE_URL` set to the real domain before building
- [ ] sitemap.xml and robots.txt reachable on the domain
- [ ] Google Search Console verified and the sitemap submitted (`SEO-CHECKLIST.md`)
- [ ] Every public page has a unique title and description
- [ ] Legal pages completed with the owner's real company details (all placeholders replaced) and reviewed by a lawyer

## Billing (only if selling at launch)

- [ ] Payment provider chosen and the account approved for the business's country
- [ ] Products and prices created in the provider's dashboard
- [ ] Webhook endpoint registered and its signing secret stored
- [ ] Test-mode purchase, renewal, cancellation and failed payment exercised end to end
- [ ] `BILLING_ENABLED=1` only after the above

## Operations

- [ ] `/api/health` monitored by an uptime service
- [ ] Server logs collected; error alerts go to the owner
- [ ] Mail sending domain verified (SPF, DKIM, DMARC)
- [ ] `OSM_USER_AGENT` set with a real contact address (Overpass and Nominatim policies)

## Browsers and devices

- [ ] Chrome (tested automatically)
- [ ] Firefox
- [ ] Safari (macOS and iOS)
- [ ] Edge
- [ ] Phone: public pages, sign-in, dashboard, account
