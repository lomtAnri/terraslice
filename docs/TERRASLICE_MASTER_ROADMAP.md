# Terraslice — master roadmap

The twelve phases of the master brief, with what is done and what comes next. Status classes are those of `TERRASLICE_FEATURE_MATRIX.md`. Order follows value to users and risk: what architects use every week first, anything that needs the owner's accounts or money last.

## Done in this round (11 November 2026)

| Phase | Delivered | Tests |
| --- | --- | --- |
| 1 Verification and security | Full audit with real runs of install, typecheck, lint, unit, build and e2e; secrets scan; dependency audit | audit doc |
| 4 Solar | **Sun hours** diagram: hours of direct sun per day on the ground, for a date or averaged over the year or a half-year, with shadows from terrain, buildings and tree crowns; threshold share; exports as PDF/PNG/JPEG/SVG like every diagram | 11 unit, 1 analysis unit, studio e2e |
| 2 GIS | Built-in EPSG list (about 250 codes: zone families and national grids) with datum shifts; `.prj` EPSG recognition; EPSG and proj4 fields in the plan import dialog | 6 unit |
| 3 Terrain | Cut-and-fill earthworks estimate for the parcel and its buildable area | 2 unit, studio e2e |
| 8 Plan editor | DXF export of the site plan in UTM metres, one CAD layer per plan layer | unit (round trip), plan e2e |
| — | Bug fix: DXF text with `\U+XXXX` escapes now reads as Unicode | unit |

## Next, in order

### Near term (no outside dependencies)

1. **Sun hours with proposed buildings.** Add the plan editor's buildings (with heights) to the sun-hours height field, so a proposal's effect on its neighbours and its own open space can be shown. Then a "before / after" pair.
2. **Earthworks to a chosen level.** A level field in the Parcel panel (the function already supports it), and a cut/fill map on the analysis card.
3. **Plan editor round 3:** offset command, parallel snap, distribute and align spacing, select by type, stairs and gate symbols, graphic presets.
4. **Combined site report:** one PDF with the site, terrain, sun, analysis and parcel chapters, built from the existing sheets.
5. **Distance to amenities:** schools, shops, health, transit stops from OSM, measured along the walking network that already exists.
6. **Watersheds and flow lines** from the elevation grid (D8 flow direction and accumulation), labelled as indicative at 30 m resolution.
7. **Sun hours on façades** (vertical surfaces of buildings), then roofs.

### Needs the owner

8. **Vercel auto-deploy:** link GitHub in claude.ai Connectors; then pushes to `lomtanri/terraslice` deploy automatically.
9. **Legal details:** set `NEXT_PUBLIC_LEGAL_NAME`, `…_ADDRESS`, `…_COUNTRY`, `…_REGISTRATION`, `NEXT_PUBLIC_CONTACT_EMAIL` with the real company details.
10. **Email:** a Resend account and `RESEND_API_KEY`, `MAIL_FROM` on a verified domain.
11. **Billing:** choose the provider (Paddle is implemented), approve prices, create products, set `PADDLE_PRICE_PRO`, `PADDLE_PRICE_STUDIO`, `PADDLE_WEBHOOK_SECRET`, run sandbox tests, then `BILLING_ENABLED=1`.
12. **AI features (Phase 10):** choose a provider and set a server-side key. Planned uses that need no invented data: explaining a diagram's figures in plain words, drafting a site description from the measured facts, answering questions about the project with its numbers. Each answer must cite the project's own figures.
13. **DWG:** only through a licensed converter (e.g. ODA File Converter on a server) after the owner accepts its licence terms.

### Later

14. Generative massing options inside the buildable area, checked against the user's rules.
15. Shared rate-limit store for multi-instance hosting.
16. Teams and shared projects.
17. Firefox and Safari in the e2e matrix (needs a CI runner that can install them).
18. Grid-based datum shifts (NTv2) for national systems where a metre matters.

## Principles kept

- No feature is shown before it works; limits are written next to the result.
- No official planning values, prices, legal details or credentials are invented.
- Global elevation is never called survey grade; DXF is never called DWG; no CFD is claimed.
- Billing stays off until the owner configures and tests it.
