# Metrics plan — privacy-first, first-party only

TOPOLUMA has no analytics, no tracking cookies and no fingerprinting, and the privacy policy says so. This plan measures growth with what the database already holds plus one optional, self-reported sign-up question. Nothing here adds tracking.

## 1. Optional sign-up question (implemented, not deployed)

**"How did you first hear about TOPOLUMA?"** — optional, on the sign-up form only.

| Requirement | How it is met |
|---|---|
| Options | Google Search, YouTube, TikTok, LinkedIn, Reddit, Facebook, Architecture forum or community, University or professor, Friend or colleague, Other, I don't remember (`src/lib/attribution.ts`) |
| Optional, no default, never blocks sign-up | Empty "Choose an answer" option; the server drops unknown values or over-long text to `null` instead of refusing (`signupSourceSchema` with `.catch(null)`) |
| "Other" reveals a short text box | Shown only when Other is chosen; max 80 characters; stored only with Other |
| Stored with the account creation record, nulls allowed | `users.signup_source`, `users.signup_source_other` (nullable text; additive migration `drizzle/0007_signup_source.sql`) |
| Asked only once | Only on `/signup`; existing users are never asked |
| No unnecessary data | No IP, no referrer, no timestamps beyond the account's own `created_at` |
| Privacy notice | `/privacy` now explains the optional answer, its purpose (totals only), and that it is deleted with the account; the same update corrects two stale statements (saved files are stored when you choose to save them; share links store the chosen view) |
| Tests | `tests/unit/attribution.test.ts` (5), `tests/e2e/auth.spec.ts` new test (form, storage, skipped → null, tampered → null), existing sign-up/account/recovery suites pass |

This is **self-reported** attribution: it tells us what people remember, not where every visitor came from.

## 2. Owner report (implemented)

```
npm run growth:report -- --days=7          # text
npm run growth:report -- --days=30 --json  # for a spreadsheet
EXCLUDE_EMAILS=you@example.com npm run growth:report
```

Runs read-only (a `READ ONLY` transaction), prints aggregates only (no names or emails). Logic in `src/lib/server/growth-report.ts`, tested on a real migrated database (`tests/unit/growth-report.test.ts`). To run against production, set `DATABASE_URL` to the production connection string **on your own machine** — never commit it.

| Metric | Definition | Source |
|---|---|---|
| Registered users | accounts (total, new in window, email confirmed) | `users` |
| Saved projects | projects (total, new) and users with ≥1 project | `projects` |
| Successful exports | export log rows in the window and users exporting; formats breakdown | `exports` (signed-in users only) |
| Saved files / share links | new in window | `saved_exports`, `share_links` |
| Returning registered users | active on a later calendar day than sign-up (sign-in, project created/updated, export, saved file) | union of those tables |
| **Activated user** (target metric) | saved a project within 14 days of sign-up **and** active on ≥2 different days | as above |
| By sign-up answer | users, with project, with export, returning, activated — per answer | `users.signup_source` |

## 3. What cannot be measured (and why we accept it)

- **Visitors / page views:** no analytics. Server request logs are not visitors and are not used.
- **Anonymous use:** generating, analysing and exporting without an account is not logged anywhere.
- **Terrain generation:** happens in the browser; not logged even for signed-in users. A saved project is the nearest proxy.
- **Opened files:** a logged export means a file was produced, not that it was used.

Measuring anonymous generation would need either a cookie-free aggregate counter (a server endpoint that increments a daily total with no identifier) or an analytics product. Either changes the privacy model and needs a privacy-policy review and the founder's approval. **Not built.**

## 4. Manual evidence (fills the gaps honestly)

- Outreach: every message logged in `PROSPECT_DATABASE.csv` (`status`: date + channel) and in the daily report.
- Replies: copy the reply date and the stated objection (no personal details beyond what's needed).
- Tester calls: ask "Did you export a file? Which one? Did it open?" and record yes/no.
- A tester counts as "activated via outreach" only if they confirm it or their sign-up answer matches.

## 5. Weekly review (15 minutes)

1. Run the report for 7 days.
2. Copy the numbers into `DAILY-GROWTH-REPORT.md` (weekly summary line).
3. Compare channels by **activated users**, not sign-ups.
4. Decide one change for next week.
