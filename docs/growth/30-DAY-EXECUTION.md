# 30-day execution — activation phase

Starts the day the founder approves the deploy (Day 1). The research phase is done (64 prospects, 5 templates, 7 personalised drafts, community and competitor-thread research, partnerships, demo scripts); nothing here repeats it. **Objective: 10–20 genuinely activated users** (definition in `METRICS-PLAN.md`), not traffic.

Hard limits for all 30 days: at most **5 manually sent messages per day** (more only with founder approval); nothing sent or posted automatically; every public post approved by the founder; no paid tools.

## Days 1–3 — prerequisites

| Task | Owner | Done when |
|---|---|---|
| Approve and deploy: SEO round + Rhino 7 fix + sign-up question + privacy update | Founder (push) / Claude (prepare) | Production build live; migration `0007_signup_source` applied by the Vercel build |
| Verify every outreach link on production: `/solutions/contour-line-generator`, `/solutions/elevation-profile-tool`, `/solutions/massing-feasibility-study-tool`, `/solutions/sun-path-analysis-tool`, `/solutions/cad-site-plan-generator`, `/solutions/cad-terrain-export`, `/solutions/architectural-site-analysis-software`, `/solutions` | Claude (built-in browser) | All 200 with the right H1 |
| Check `http://topoluma.com/` → 308 → https (Search Console live test) | Founder | Redirect confirmed |
| Sign up once on production with the new question; confirm it is stored (run the report) | Founder | Report shows the answer |
| Record demos 1–3 (`DEMO-SCRIPTS.md`) | Founder | 3 MP4s + 3 Shorts |
| Review the 7 personalised drafts (`OUTREACH-TEMPLATES.md`): re-open each source, fix anything outdated | Founder | 7 approved drafts |

## Days 4–7 — first contact

- Send up to 5 personalised messages per day (start with P002, P003, P004, P001, P007, then P014, P052). Log each in the CSV `status` column and in the daily report **only after sending**.
- Post one community answer per day at most, only where the rules allow (ChiefTalk, Graphisoft without promotion, Permies without promotion — see `COMMUNITY-STRATEGY.md`).
- Reply to every response within 24 hours with the matching demo clip.
- Run `npm run growth:report -- --days=1` each evening; copy numbers into the daily report.

## Days 8–14 — follow-up and learning

- One follow-up per non-responder (5–7 days after the first message), never more.
- Next 10–15 prospects from the CSV, chosen by what got replies (segment, country, use case).
- For every reply: note the objection in one line (accuracy, already use Cadmapper, no time, need DWG…).
- By Day 14: pick the strongest segment = the one with the most **activated** users (not replies).
- Onboarding changes only if ≥3 testers hit the same friction (`ACTIVATION-FUNNEL.md` F1/F2).

## Days 15–21 — education track

- Georgian universities (Ilia, Caucasus, GTU) via people the founder knows: book February demo slots (`PARTNERSHIPS.md` 1, 2, 5).
- Prepare one practical educational demo: "Site analysis board for your studio site in 15 minutes" (real site in Tbilisi, handout PDF from real exports).
- TAB / Ubani: prepare a workshop proposal for the next official call (no unsolicited bulk emails).
- One CAD-educator approach (Balkan Architect or Shoegnome) once demos exist.

## Days 22–30 — review

- Compare channels by activated users: outreach (by segment), communities, Georgian network, search (sign-up answer "Google Search").
- Which audience produced successful exports? (report: exports by sign-up answer; tester confirmations).
- Write a one-page review in the daily report file: what worked, objections, product gaps to fix.
- Recommend the next experiment (see below).

## Candidate next experiments (choose one on Day 30, based on data)

1. If steep-site practices activate best: 30 more of them in two new countries + a "sloping site" demo per country.
2. If Georgian studios/students activate best: a Georgian-language page and a studio-class package for spring.
3. If search brings activated users: double down on the content plan (guides 1–2 in `CONTENT-PLAN.md`).
4. If testers ask for a format (DWG, KMZ): ship it and tell the people who asked.
