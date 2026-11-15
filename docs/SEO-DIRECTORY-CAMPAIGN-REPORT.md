# TOPOLUMA: SEO directory submission and ranking campaign

Prepared 15 November 2026. Nothing was submitted, published, purchased or deployed while preparing this report. No accounts were created.

---

## 1. Audit findings

### Domain and canonical URLs

| Item | Finding |
|---|---|
| Official domain | **https://topoluma.com**. All canonicals, `og:url`, the sitemap and the structured data point here. |
| `terraslice.vercel.app` | Still serves the full site (HTTP 200, no redirect). Every page's canonical points to topoluma.com, so Google should consolidate on it, but it is a duplicate copy of the site. **Do not use it in any directory submission.** SaaSHub explicitly rejects products on free subdomains such as `*.vercel.app`. |
| Branding | The live site shows TOPOLUMA everywhere. "terraslice" survives only in internal names that visitors never see: browser storage keys (`terraslice:draft`, `terraslice:projects-changed`), the IndexedDB name and the web-worker name. Renaming them would discard visitors' unsaved drafts, so leave them. Other old names: the GitHub repo and the Vercel project are both still called `terraslice` (not public-facing). |
| Public and ready | Yes. The studio works without an account, exporting needs no sign-up, and the beta is open. That satisfies the "live product, not a waiting list" rule of SaaSHub and Product Hunt. |

### What TOPOLUMA actually offers (checked against topoluma.com/features and the code)

- **Area:** search a place, paste coordinates or draw a rectangle up to **150 km²**.
- **Terrain:** Mapterhorn elevation (Copernicus GLO-30, about 30 m worldwide; national models down to about 1 m where open).
- **Contours:** interval 0.25–100 m, with index lines, labels and smoothing.
- **Context from OpenStreetMap:** buildings with heights, roads by class, paths, railways, water, vegetation. Trees also come from ESA WorldCover 10 m.
- **3D:** terrain with adjustable exaggeration, map, satellite or plain basemaps.
- **Analysis:**
  - up to 12 sections (DXF/PDF/SVG/CSV);
  - sun path, shadows, insolation sheets;
  - wind roses (ERA5 via Open-Meteo);
  - figure-ground, heights, use, walking distance, modelled noise, slope and aspect;
  - parcel rules.
- **Site plan editor:** CAD-style input, layers, site elements, presentation view, A4–A0 sheets.
- **Exports:**
  - DXF R12 2D and DXF 3D;
  - vector PDF and SVG;
  - IFC 4 with UTM map conversion;
  - OBJ, watertight STL;
  - GeoJSON;
  - local or UTM coordinates.
- **Import:** DXF, GeoJSON, KML/KMZ and shapefiles, with their coordinate system.
- **Price:** free during the beta, every feature included. Planned after the beta: Free, Pro and Studio (not on sale yet).
- **Not offered (do not claim):**
  - cadastral parcels (users draw or import them);
  - roof shapes / LoD2;
  - Revit RVT files;
  - a public API;
  - survey-grade accuracy.

### Target audience

Architects, landscape architects, urban designers, architecture and landscape students, and engineers who need a site base, terrain or a quick site analysis. Secondary audience: makers who 3D-print terrain.

---

## 2. Directory research

### SaaSHub: https://www.saashub.com

- **Submission page:** https://www.saashub.com/services/submit. It asks for categories, competitors and the website URL, and every product goes through approval.
- **Account:** required (Register / Login).
- **Rules that matter for TOPOLUMA:**
  - Products on free subdomains are rejected, so submit **topoluma.com**.
  - Products must be in English and released.
  - Listing competitors avoids the bottom of the queue.
  - Verifying with an email on the product's domain (an address `@topoluma.com`) raises priority.
- **Important:** the submission page says that AI agents should ask their human operator to submit the product personally rather than rely on automated submission. I have respected that: **you submit it yourself**, using the text in section 3. It takes about five minutes.
- **Position as alternative to:** TopoExport, CADMAPPER, Mapacad (all three appear on SaaSHub's "TopoExport alternatives" page, which ranks first for "topoexport alternative").

### AlternativeTo: https://alternativeto.net

- **Submission page:** https://alternativeto.net/manage-item/ ("Add app"). It redirects to sign-in (Google, GitHub, Apple or email).
- **Account:** required.
- **CADMAPPER is listed** (https://alternativeto.net/software/cadmapper/about/). It has only 2 alternatives (Mantle Place, Equator), so TOPOLUMA would be prominent there.
- **TopoExport is not listed** on AlternativeTo (a search for it returns no apps). You may add TopoExport as a separate app if you want TOPOLUMA to appear as its alternative. Keep that entry strictly factual, taken from topoexport.com, and say so in the edit note.
- **Fields to use:**
  - Cost/License: Free (beta) · Proprietary;
  - Platform: Online;
  - Application type: GIS Software;
  - Categories: like CADMAPPER's (Travel & Location, Photos & Graphics).

### Product Hunt: https://www.producthunt.com

- **Account:** sign in with a personal account and click **Submit**. Work saves as a draft. Co-makers need their own accounts.
- **Limits:**
  - name up to 40 characters, tagline up to 60, description up to 500;
  - logo required (240×240 recommended, PNG/JPG/GIF up to 2 MB);
  - at least 1 gallery image (1270×760 recommended, 3+ suggested);
  - up to 3 launch tags;
  - maker comment up to 5,000 characters.
- **Scheduling:**
  - "Create draft" saves without publishing; drafts are not reviewed.
  - A launch can be scheduled up to 30 days ahead. It goes live at midnight Pacific Time for a full day.
- **What gets featured:** originality, a clear edge over the obvious alternative, plain language, and a product that works for a first-time user. Closed betas do not fit; open, live products do.
- **Hard rules:**
  - never ask for upvotes;
  - no upvote-linked contests;
  - no paid votes or comments;
  - no fake or extra accounts;
  - no mass DMs.
- **Status:** materials ready (section 3). **Do not schedule** until you approve.

---

## 3. Submission-ready content

Every claim below matches the site as of 15 November 2026. Each directory gets its own wording, so the listings are not duplicates of each other.

### Shared fields

- **Product name:** TOPOLUMA
- **Official URL:** https://topoluma.com
- **Logo:** `public/brand/social/directory/topoluma-logo-240.png` (Product Hunt) and `topoluma-logo-512.png` (others)
- **Screenshots (1270×760):** `public/brand/social/directory/topoluma-gallery-1-hero…png` to `…-4-export…png`. They are built from real studio footage and screenshots (Matterhorn, live studio) and carry imagery/map credits.
- **Main category:** Architecture / CAD software
- **Secondary categories:** GIS software · 3D modeling · Site analysis · Topographic mapping
- **Tags:** contour lines, topography, 3D terrain, DXF, IFC, STL, site analysis, architecture, landscape architecture, OpenStreetMap
- **Keywords (for your own copy, not for stuffing):**
  - TopoExport alternative · TopoExport vs TOPOLUMA · Cadmapper alternative · Mapacad alternative
  - terrain data export · topographic map export · online terrain generator · DEM export
  - contour lines export · 3D terrain export
- **Pricing field:** Free (during beta). Planned paid plans after the beta are not on sale.

### SaaSHub

**Short description:** Contours, 3D terrain and site analysis for any place on Earth, exported to DXF, PDF, SVG, STL, OBJ, IFC and GeoJSON.

**Description:**
TOPOLUMA is an online terrain and site-planning studio for architects, landscape architects and engineers. Choose an area anywhere in the world, up to 150 km², and it builds the site from open data:
- contour lines from Copernicus GLO-30 and national elevation models;
- buildings, roads, water and trees from OpenStreetMap;
- sections, sun and shadow studies, wind roses, slope and aspect maps;
- a site plan editor.

Files export at a true scale in local or UTM coordinates, ready for AutoCAD, Revit, ArchiCAD, Rhino, SketchUp and 3D printers. Free during the beta; exporting needs no account.

**Categories:** CAD Software · GIS · Architecture · 3D Modeling
**Competitors / alternatives to:** TopoExport, CADMAPPER, Mapacad

### AlternativeTo

**Description (shown as "What is TOPOLUMA?"):**
TOPOLUMA builds a CAD and 3D site base for any place on Earth in the browser. Draw an area up to 150 km² to get:
- contours (0.25–100 m interval) and 3D terrain;
- OpenStreetMap buildings, roads, water and trees;
- site analysis: sections, sun path and shadows, wind, slope and aspect;
- a site plan editor.

Download DXF (2D and 3D), vector PDF and SVG, IFC 4, OBJ, STL and GeoJSON. You can also import your own DXF, KML or shapefiles with their coordinate system. Free while in beta.

**Features to tick/suggest:**
- Based on OpenStreetMap
- Contour lines
- 3D terrain
- DXF export
- IFC support
- STL export
- Sun path
- Works offline: **no** (do not tick)

**Alternative to:** CADMAPPER (and TopoExport if you add it).

### Product Hunt

- **Name (8/40):** TOPOLUMA
- **Tagline (51/60):** Contours, 3D terrain and site analysis for any site
- **Description (437/500):**
  TOPOLUMA turns any place on Earth into a site base for architects and landscape designers. Draw an area up to 150 km² and get contour lines, 3D terrain, buildings, roads, water and trees, plus sections, sun and shadow studies, wind roses, slope and aspect. Export at true scale to DXF, PDF, SVG, STL, OBJ, IFC 4 and GeoJSON for AutoCAD, Revit, ArchiCAD, Rhino, SketchUp and 3D printers. Free during the beta, no account needed to export.
- **Launch tags (pick up to 3 from the list the form offers):** the closest to Design Tools, Maps/GIS and Architecture.
- **Pricing:** Free.
- **Gallery:** the four 1270×760 images, plus the 3D terrain reel `public/brand/social/videos/topoluma-3d-terrain-reel.mp4` if the form accepts a video (or upload it to YouTube and link it).
- **Demo:** link https://topoluma.com/studio (works without sign-up).
- **Role:** "I made this".

**First (maker) comment.** Personalise the bracketed parts before posting:

> Hi Product Hunt 👋 I'm [your name], [architecture student / designer] and the maker of TOPOLUMA.
>
> Every architecture project starts with the site, and getting a usable base drawing used to mean stitching together contours from one tool, buildings from another and redrawing the rest by hand. TOPOLUMA does that part in the browser:
>
> **What you can do**
> - Search a place or paste coordinates, draw an area up to 150 km²
> - Get contour lines (0.25–100 m interval, index lines, labels), 3D terrain, and buildings, roads, water and trees from OpenStreetMap
> - Cut sections, study sun and shadows, wind roses, slope and aspect, and lay out a site plan
> - Export at a true scale to DXF (2D/3D), PDF, SVG, IFC 4, OBJ, STL and GeoJSON, in local or UTM coordinates
>
> **Honest limits:** elevation is about 30 m in most of the world (much finer where national lidar is open), OpenStreetMap completeness varies by place, and it isn't a survey. The data page explains the sources and accuracy.
>
> It's free during the beta, and you can export without an account. I'd love to hear which site you tried it on, what broke, and which export or analysis you'd want next.

**Launch-day plan (rules-safe):**
- Start being active on Product Hunt two to three weeks before launch: comment on other launches and use the forums.
- Prepare posts for Instagram and LinkedIn, and tell existing users.
- On the day, ask people to "try it and share feedback", never for upvotes.
- Answer every comment.
- Add the Product Hunt badge to the site only after launch, and only with approval.

### FAQ (for listings that allow it)

- **Is TOPOLUMA free?** Yes, every feature is free during the beta. An account is only needed to save projects and files.
- **Where does the data come from?**
  - Elevation: Mapterhorn (Copernicus GLO-30 plus national models, Terrain Tiles on AWS as fallback).
  - Map features: OpenStreetMap.
  - Tree cover: ESA WorldCover.
- **How large can an area be?** Up to 150 km² per export.
- **Which software opens the files?**
  - DXF: AutoCAD, BricsCAD, ArchiCAD, Revit, Vectorworks, Rhino, SketchUp Pro.
  - IFC: ArchiCAD, Revit and IFC viewers.
  - OBJ/STL: 3D tools and slicers.
- **Is it a survey?** No. Contours follow the elevation source (about 30 m in most places). Use a site survey for design development and approvals.
- **Can I use exports commercially?** Yes, with the OpenStreetMap attribution that every export includes.

### Competitor comparisons (factual, dated)

**TopoExport.** Its plans page, checked 14 November 2026, lists:
- BASIC free at 1 km² and 2 exports a day;
- PRO $39/month (10 km²);
- PRO+ $99/month (50 km²);
- finer terrain and cadastral parcels in its listed countries;
- Revit and an API on PRO+.

Full comparison: https://topoluma.com/compare/topoluma-vs-topoexport

**CADMAPPER.** Its AlternativeTo listing states:
- areas up to 1 km² are free with an account;
- areas up to 100 km² cost a one-time fee;
- road-network files for over 200 cities are free.

All3DP lists its exports as DXF, AI, DWG, 3DM and SKP.

**TOPOLUMA's honest edge:** large free areas during the beta, IFC/OBJ/STL included, site analysis and a site plan editor in the same tool, and import of your own CAD/GIS files.

---

## 4. Fifteen more legitimate places to list TOPOLUMA

**Authority metric.** Domain Rating (DR) is Ahrefs' 0–100 score as reported by IdeaProof.io ("as of August 2026"). I could not measure it myself: Ahrefs' free checker requires a human verification step, which I did not complete. "Not measured" means no verified figure was available.

**Backlink.** Several review sites give free profiles no link at all, or a nofollow link (SaaSCity's October 2026 check found no vendor link on free G2 and Capterra profiles).

| # | Website | Submission URL | Authority (DR) | Cost | Relevance | Backlink | Registration |
|---|---|---|---|---|---|---|---|
| 1 | G2 | https://www.g2.com/products/new | 91 | Free profile | Medium (B2B buyers; GIS/CAD categories) | Free profile: no vendor link per SaaSCity | Yes, validated through LinkedIn or a business email |
| 2 | Capterra (also GetApp, Software Advice) | https://digital-markets.gartner.com/capterra-vendor-signup | 90 | Free basic listing; PPC optional | Medium | Free: no link per SaaSCity; IdeaProof: nofollow | Yes, vendor account; pre-packaged B2B software only |
| 3 | SourceForge (also slashdot.org/software) | https://sourceforge.net/software/vendors/new | 92 | Free basic listing; upgrades paid | Medium | Nofollow / plain text on free pages | Yes |
| 4 | TrustRadius | https://trustradius.com/vendor/claim-your-profile | 76 | Free profile | Low–medium | Nofollow | Yes. Requires a LinkedIn company page, and the product page is not indexed until it has a review |
| 5 | SaaSworthy | https://www.saasworthy.com/vendorsportal/index.php?r=site/login | 72 | Free + paid | Medium | Dofollow (IdeaProof) | Yes |
| 6 | SoftwareSuggest | https://www.softwaresuggest.com/vendors | 65 | Free listing | Low–medium | Nofollow | Yes, **work email required** (no Gmail) |
| 7 | Crozdesk | https://vendor.revleads.com/user/signup | 55 | Free listing | Low–medium | Dofollow (IdeaProof) | Yes, vendor application |
| 8 | Indie Hackers | https://www.indiehackers.com/products/new | 80 | Free | Medium (maker community) | Nofollow | Yes (Google or email) |
| 9 | Uneed | https://www.uneed.best | 73 | Free queue (at least 30 days); Fast-track $14.99, Skip line $39.99 (per AIIDE list; check at submission) | Medium | Nofollow by default; dofollow if the launch scores 20+ | Yes |
| 10 | BetaList | https://betalist.com/submit | 74 | **Paid only** (refunded if not selected; price shown at checkout) | High for a beta product | Dofollow | Yes |
| 11 | Launching Next | https://www.launchingnext.com/submit/ | 50 | Free; optional $99 for review within 1 business day | Medium | Dofollow | Not stated |
| 12 | aec+tech tools directory | https://www.aecplustech.com/tools/add | Not measured | Free Core plan (tool page with screenshots and a direct link); paid promotion optional | **High** (AEC-specific; lists site-planning tools such as TestFit and Archistar) | Direct link on the free plan (rel not verified) | Yes |
| 13 | OpenStreetMap Wiki | Add a software page and a line on https://wiki.openstreetmap.org/wiki/DXF_format (similar tools such as OSM2CDR have pages) | Not measured | Free | **High** (OSM users exporting to CAD) | Wiki links are normally nofollow | Yes, OSM account. Follow wiki etiquette and state that you are the maker |
| 14 | Awesome GIS (github.com/sshuair/awesome-gis, about 4.7k stars) | Pull request to the README | Not measured | Free | High (GIS audience) | GitHub README links are nofollow | Yes, GitHub. Maintainers may favour open-source entries; read CONTRIBUTING first |
| 15 | Hacker News "Show HN" | https://news.ycombinator.com/submit (rules: news.ycombinator.com/showhn.html) | Not measured | Free | Medium–high (technical audience; Show HN asks for things people can try easily, and the studio works without sign-up) | Discussion links are nofollow | Yes |

**Checked and dropped.** Architizer's Tech Directory (tech.architizer.com) now redirects to a journal tag page, so it appears to be retired.

**Blockers that recur across these sites:**
- an email address on `@topoluma.com` (G2 validation, SoftwareSuggest, SaaSHub verification);
- a LinkedIn company page (TrustRadius; G2 validation).

---

## 5. Accounts and permissions you must provide

1. **SaaSHub:** you submit it personally (their rule for AI agents). Text is in section 3.
2. **AlternativeTo:** sign in (Google/GitHub/Apple/email) in the Claude browser and tell me. I will fill the "Add app" form and stop before saving or publishing.
3. **Product Hunt:** sign in with your personal account. I will fill a **draft** ("Create draft" only) and stop. Scheduling needs your approval.
4. **An `@topoluma.com` mailbox** (for example `hello@topoluma.com`). This needs inbound email (MX records or a forwarding service) and is a DNS change. You asked earlier not to add the receiving MX record, so this is your decision.
5. **LinkedIn company page for TOPOLUMA:** needed for TrustRadius and helpful for G2.
6. **GitHub and OpenStreetMap accounts:** for the Awesome GIS pull request and the OSM wiki page, if you want those.

---

## 6. Pending approvals

| Item | Status |
|---|---|
| Push the "TopoExport alternative" changes (comparison page title, FAQ with FAQPage markup, home FAQ entry, footer link) | Built and tested locally, unpacked in your repo, **waiting for "ვადასტურებ push-ს"** |
| Publishing on Product Hunt | Not started; needs final approval |
| Redirect `terraslice.vercel.app` → `topoluma.com` | Recommendation (Vercel → Domains). Not done. |
| Fix missing `og:image` on guide, solution and comparison pages | Recommendation (code change). Not done. |
| Inbound email on topoluma.com | Your decision (DNS) |

---

## 7. Technical SEO findings (live site, 15 November 2026)

**Working well:**
- `robots.txt` allows the site, blocks private and app routes and points to the sitemap.
- The sitemap lists 31 URLs. Search Console read it today and found 31 pages.
- Every checked page has one H1 (except `/studio`), a description, a self-referencing canonical, `index, follow`, Open Graph title and a Twitter card.
- Structured data:
  - home page: Organization, WebSite and SoftwareApplication;
  - guides: TechArticle;
  - solution pages: HowTo;
  - breadcrumbs throughout.
- The favicon is live (48 px ICO + 192 px PNG).
- Search Console confirms the home page and the 8 pages inspected yesterday as "URL is on Google". The Page indexing report is still "processing data".

**Problems and fixes, most important first:**

1. **Duplicate site on `terraslice.vercel.app`.** The canonical mitigates it, but a permanent redirect to topoluma.com removes the duplicate and stops anyone linking the old address.
2. **No `og:image` on comparison, guide and solution pages.** These pages define their own Open Graph block, which replaces the site default image, so shares on LinkedIn, Facebook and WhatsApp show no picture. Fix: pass the default image (or a per-page image) in those pages' `openGraph.images`.
3. **The "TopoExport alternative" changes are not live yet** (waiting for push approval). Until then the comparison page keeps its old title.
4. **Thin titles on key pages.** "Features · TOPOLUMA" and "Pricing · TOPOLUMA" waste the title. Suggested:
   - "Features — contours, 3D terrain, site analysis and CAD export · TOPOLUMA";
   - "Pricing — free during the beta · TOPOLUMA".
5. **`/studio` has no H1** and a short description. Add a visually hidden H1 ("TOPOLUMA studio") and a fuller description.
6. **No structured data on /features, /pricing, /data-sources.** Add BreadcrumbList. On /pricing, an Offer for the free beta could be added (no fake ratings).
7. **No backlinks yet.** This is the main reason Google's AI overview could not find the site. The directories in sections 2 and 4 address it.
8. **Search Console:** request indexing for the home page and the new pages when the daily quota resets (a reminder is set for 16 November, 13:05).

---

## 8. Recommended next steps

1. Approve the push, so the TopoExport changes go live.
2. Submit to SaaSHub yourself (5 minutes, text above).
3. Sign in to AlternativeTo and Product Hunt in the Claude browser. I fill the forms and stop before publishing.
4. Decide on a `@topoluma.com` inbox and a LinkedIn company page. Together they unlock G2, SoftwareSuggest, TrustRadius and SaaSHub verification.
5. Approve the `vercel.app` redirect and the `og:image` fix.

---

## 9. 30-day SEO action plan

| Days | Actions | Owner |
|---|---|---|
| 1–2 | Push the TopoExport changes; request indexing for home, comparison and new solution pages; submit SaaSHub; AlternativeTo listing (+ alternative to CADMAPPER) | You (push, SaaSHub, sign-ins), me (forms, GSC) |
| 3–5 | aec+tech free tool page; Indie Hackers product page; OSM wiki page + line on "DXF format"; `vercel.app` redirect and `og:image` fix (after approval) | You (accounts), me (content, code) |
| 6–10 | Set up the `@topoluma.com` inbox and LinkedIn page; then G2, Capterra, SourceForge, SaaSworthy, Crozdesk listings | You (accounts), me (copy) |
| 8–14 | Product Hunt preparation: be active on PH, finalise the draft, pick the date (schedule up to 30 days ahead) | You, me |
| 10–20 | Uneed (free queue, at least 30 days, so submit early); Launching Next; Awesome GIS pull request; Show HN post on a weekday | You |
| 15–25 | Product Hunt launch day; share on Instagram and LinkedIn; answer every comment | You |
| 20–30 | Review Search Console: queries for "topoexport alternative", "cadmapper alternative", "contour line generator"; improve the pages that get impressions but few clicks; consider a "CADMAPPER alternative" comparison page using the same honest format | Me (analysis, page), you (approval) |
| Ongoing | Ask real users for honest reviews on G2/Capterra/AlternativeTo (never write or buy reviews); keep the comparison page's facts dated and current | You |

---

## Sources

- SaaSHub, Submit a Product: https://www.saashub.com/services/submit
- SaaSHub, TopoExport alternatives: https://www.saashub.com/topoexport-alternatives
- AlternativeTo, CADMAPPER: https://alternativeto.net/software/cadmapper/about/
- Product Hunt Help Center, Build your product page: https://help.producthunt.com/en/articles/17834537-4-build-your-product-page
- Product Hunt Help Center, What kind of products get featured: https://help.producthunt.com/en/articles/17734341-2-what-kind-of-products-get-featured
- Product Hunt Help Center, How to promote your launch: https://help.producthunt.com/en/articles/17734384-5-how-to-promote-your-launch-and-what-to-avoid
- G2 seller sign-in: https://www.g2.com/products/new
- Capterra glossary (Basic Listing is free): https://www.capterra.se/legal/glossary
- SaaSCity, software review sites (link check, October 2026): https://saascity.io/software-review-sites
- TrustRadius vendor requirements: https://www.trustradius.com/static/vendor-submission-requirements
- SoftwareSuggest vendor guidelines: https://www.softwaresuggest.com/vendors/guidelines
- BetaList FAQ: https://betalist.com/faq
- Launching Next submit: https://www.launchingnext.com/submit/
- aec+tech pricing (free Core plan): https://www.aecplustech.com/plans/pricing
- Uneed rules (AIIDE list): https://aiidelist.com/product-launch-sites/uneed
- IdeaProof.io directory pages (DR, link type): https://ideaproof.io/launch-directories
- OpenStreetMap Wiki, DXF format: https://wiki.openstreetmap.org/wiki/DXF_format
- All3DP, Cadmapper and alternatives: https://all3dp.com/2/best-cad-mapper-openstreetmap-cadmapper/
- TopoExport plans: https://app.topoexport.com/plans
