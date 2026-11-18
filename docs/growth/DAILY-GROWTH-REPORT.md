# Daily growth report

One block per day, newest first. Numbers from the owner report (`npm run growth:report -- --days=1`) and from the outreach log. **Only record outreach that actually happened, with evidence (sent message, date, channel).** Research and drafts are counted separately and never as contacts.

## Pipeline (cumulative, separate on purpose)

| Stage | Count | Evidence |
|---|---|---|
| Researched prospects | 64 | `PROSPECT_DATABASE.csv` |
| Prepared drafts | 5 templates + 7 personalised outreach drafts; 15 partnership targets (2 full drafts, 13 outlined) | `OUTREACH-TEMPLATES.md`, `PARTNERSHIPS.md` |
| Approved by founder | 0 | — |
| Actually contacted | **0** | — |

## Template

```
### YYYY-MM-DD (Day N)
Prospects contacted today:        0   (IDs: )
Messages sent by the founder:     0   (channels: )
Replies received:                 0
Positive replies:                 0
Demo requests:                    0
Registered users (new / total):   – / –      ← growth:report
Saved projects (new):             –          ← growth:report
Successful terrain generations:   not measurable (browser-side, not logged) — proxy: saved projects
Successful exports (signed in):   –          ← growth:report
Returning users (in window):      –          ← growth:report
Activated users (total):          –          ← growth:report
Sign-up answers today:            –          ← growth:report "By sign-up answer"
Community posts published:        0   (links: )
Main objections heard:            –
Next actions:                     –
```

---

### 2026-11-18 (Day 0 — preparation, before any outreach)

```
Prospects contacted today:        0
Messages sent by the founder:     0
Replies received:                 0
Positive replies:                 0
Demo requests:                    0
Registered users (new / total):   not run on production yet (owner runs the report with the production DATABASE_URL)
Saved projects (new):             not run on production yet
Successful terrain generations:   not measurable (browser-side, not logged)
Successful exports (signed in):   not run on production yet
Returning users:                  not run on production yet
Activated users:                  not run on production yet
Sign-up answers:                  0 — the question is not deployed yet
Community posts published:        0
Main objections heard:            none yet (no conversations)
Next actions:                     approve deploy; verify outreach links; run the report once to get the baseline; record demos 1–3; review the 7 drafts
```

Note: the report was run only against the local **test** database to check it works (its figures are test accounts and are not business results).
