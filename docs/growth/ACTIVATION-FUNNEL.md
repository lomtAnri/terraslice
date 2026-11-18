# Activation funnel — from discovery to the first useful export

Inspected on 18 November 2026: the live studio (topoluma.com, walked in the built-in browser up to the Export panel, no file downloaded) and the local build (code and the end-to-end tests that drive the same steps).

## The journey

```
Discovers TOPOLUMA (outreach reply, community answer, search, video)
 → Opens a task page (/solutions/<task>)           ← CTA "Try it in the studio"
 → Opens the studio (/studio)                       ← no account, no cookie banner
 → Selects a location (search, coordinates or draw) ← default square 800 × 800 m
 → Generates the preview                            ← ~20 s on the first live run (Tskneti), faster when cached
 → Uses a feature (Layers / Sections / Parcel + Massing / Analysis / Sun)
 → Exports a file                                   ← Export tab, or the export buttons inside Sections / Analysis / Massing
 → (optional) Creates an account to save the project ← unsaved work is kept through sign-up (tested)
```

## Steps to the first useful export (measured on the real UI)

| Demo | Interactions after the landing page | Where time goes |
|---|---|---|
| 1. Contours → DXF | 6: CTA → type place → pick result → **Generate preview** → **Export** tab → **Download** (DXF 2D + PDF zip by default; one extra click to drop PDF) | Waiting for generation (~20 s first time) |
| 2. Slope → section | 10: CTA → place → result → generate → **Sections** → **Draw a section** → 2 map clicks → (exaggeration) → **PDF/DXF/CSV** | Finding the Sections tab |
| 3. Massing → feasibility | ~20: … generate → **Parcel** → **Draw on the map** → 4–6 corner clicks → rule names + 2–3 values → **Massing** → typology → floors → **Feasibility** → **Export → Excel / Report** | Drawing the parcel and entering rules (unavoidable: the rules are the user's own numbers) |

## What is already good (keep)

- No account, no email, no cookie banner before the first export.
- One search box; a sensible default area; one "Generate preview" button.
- The export defaults (DXF 2D + PDF, local coordinates) are what an architect usually wants first, with a README in the zip.
- Massing tells the user what is missing ("No parcel yet" → **Open the Parcel tab**).
- Unsaved work survives sign-up (tested), so asking for an account only at "Save" is right.

## Friction found (not fixed — the brief says improve onboarding only when feedback supports it)

| # | Friction | Evidence | Smallest fix if testers confirm it | Effort |
|---|---|---|---|---|
| F1 | A task page sends everyone to the same studio start; someone who came for sections or massing must find that tab after generating | All solution CTAs link to `/studio`; the studio has no URL parameter for a starting tab | `/studio?tab=sections` (or `massing`, `analysis`) opens that tab after the first preview; solution pages pass their tab | Small (one param read in the studio, one field per solution) |
| F2 | After **Generate preview** the panel stays on *Area* with "Regenerate"; nothing points to the next step | Live walk-through: the panel shows the summary line and Regenerate only | One line under the summary: "Next: Layers · Sections · Export" | Very small |
| F3 | First generation can be slow when OpenStreetMap is busy; the app falls back to simplified tiles and says so | Live: "Map layers loaded with a fallback … simplified map tiles are shown for now (2,672 features)" | None needed in the product; pre-warm sites before demos | — |
| F4 | A returning visitor sees "Unsaved work from … Restore / Discard" above the first step | Live walk-through | Fine as is (protects work); no change | — |
| F5 | DXF-only users get a zip (DXF + PDF) unless they untick PDF | Default `formats: ["dxf2d", "pdf"]` | Keep: the README and the PDF help first-time users | — |

**Recommendation:** ship nothing here until 3+ testers hit F1 or F2. Ask every tester: "After you clicked Generate, what did you look for next?"

## What we can and cannot observe in this funnel

| Step | Observable today? |
|---|---|
| Visits to a landing page | No (no analytics; page requests ≠ visitors) |
| Studio opened, location chosen, preview generated | No (runs in the browser, not logged) |
| Export by a guest | No |
| Account created (+ optional "how did you hear about us") | Yes |
| Project saved, files saved, share link made | Yes |
| Export by a signed-in user | Yes (export log) |
| Returning signed-in user | Yes (activity on a later day) |

See `METRICS-PLAN.md` for definitions and the owner report.
