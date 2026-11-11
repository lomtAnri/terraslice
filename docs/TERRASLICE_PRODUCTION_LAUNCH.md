# Terraslice — production launch

What has to be true before Terraslice is opened to the public, who does each step, and how to check it. The technical how-to (hosting, database, reverse proxy, migrations, backups) is in `PRODUCTION-DEPLOYMENT.md`; this document is the launch checklist.

Nothing on this list that involves accounts, money, domains or legal details has been done on the owner's behalf.

## 1. Where Terraslice runs today

| Place | State | Updated by |
| --- | --- | --- |
| Owner's Windows PC (`C:\Users\Anrie\Desktop\terraslice`, `Terraslice.bat`) | Running the latest release, embedded PGlite database, `http://localhost:3000` | release zip on the Desktop; the launcher installs, builds, migrates and starts |
| Vercel (`terraslice.vercel.app`) | Earlier version | **blocked**: needs GitHub linked in claude.ai Connectors so changes can be pushed to `lomtanri/terraslice` |

## 2. Release gate (run for every release)

```bash
npm ci
npm run typecheck
npm run lint
npm test
npm run build
npx playwright test        # after the build: Playwright starts `next start`
```

All six must pass. The results of this round are in `TERRASLICE_FINAL_LAUNCH_REPORT.md` §1.

## 3. Owner actions before a public launch

| # | Action | Why | How to check |
| --- | --- | --- | --- |
| 1 | Link GitHub in claude.ai Connectors (or push the repository yourself) | Vercel deploys from `lomtanri/terraslice` | a push shows a new deployment in Vercel |
| 2 | Choose the production domain; set `NEXT_PUBLIC_SITE_URL` to it **before building** | canonical links, sitemap, emails | `/sitemap.xml` lists the domain |
| 3 | Production Postgres (Neon, Supabase…) in `DATABASE_URL`; run `npm run db:migrate` | PGlite is single-computer only | `/api/health` reports the database ok and migrations applied |
| 4 | `OSM_USER_AGENT` with a real contact address | Overpass and Nominatim usage policies | requests carry the header |
| 5 | Company details in `NEXT_PUBLIC_LEGAL_NAME`, `…_ADDRESS`, `…_COUNTRY`, `…_REGISTRATION` and `NEXT_PUBLIC_CONTACT_EMAIL` (real details only) | terms, refunds and contact pages show placeholders until then | no `[` placeholders on `/terms`, `/refunds`, `/contact` |
| 6 | Resend account, verified sending domain (SPF, DKIM, DMARC), `MAIL_DRIVER=resend`, `RESEND_API_KEY`, `MAIL_FROM` | password reset and address confirmation | sign up with a real address and receive the email |
| 7 | Review the privacy policy and terms with a lawyer for the countries you sell in | legal | — |
| 8 | Decide on billing (see §4) or launch as free beta | billing is off | `/billing` shows "beta" while off |
| 9 | For heavy use: a mirror of the Mapterhorn tiles (`NEXT_PUBLIC_DEM_URL`) and your own Overpass instance (`OVERPASS_URLS`) | public services have fair-use limits | — |

## 4. Billing (only when the owner decides)

1. Create the Paddle account and get it approved.
2. Approve the prices. The values in `src/lib/billing/plans.ts` (Pro 19.99, early 9.99; Studio 49.99 USD a month) are **proposals**, not decisions.
3. Create the products and prices in Paddle; set `PADDLE_PRICE_PRO`, `PADDLE_PRICE_STUDIO`.
4. Create the webhook to `https://your-domain/api/billing/paddle-webhook`; set `PADDLE_WEBHOOK_SECRET`.
5. Test in the Paddle sandbox: subscribe, renew, cancel, payment failure; check the account page each time.
6. Only then set `BILLING_ENABLED=1`.

## 5. Monitoring after launch

- `/api/health` from an uptime monitor every minute.
- Server logs: errors carry a reference id that users see in the message.
- Watch Overpass errors (HTTP 429/504): they mean the public mirrors are busy; add `OVERPASS_URLS` mirrors or your own instance.
- Database backups daily (managed providers do this; check retention).

## 6. Known limits to state publicly

These are already written in the app next to the results:

- Elevation is global data (often 30 m), not a survey.
- Building heights come from OpenStreetMap or are estimated.
- Sun hours are clear-sky; hills beyond the loaded area cast no shadow.
- Noise is a model; wind is regional weather data, not CFD.
- Planning rules are entered by the user.
- DWG files must be saved as DXF first.
