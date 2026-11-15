# TOPOLUMA: domain, Google indexing and SEO audit

Audit date: 15 November 2026 (Asia/Tbilisi). Official domain: **https://topoluma.com**.

- Nothing in DNS, at the registrar, in Vercel settings, in the database, in authentication or in R2 was changed.
- The fixes in section 6 are in the code. They are built and tested, but **not deployed**: deployment waits for your approval.

**Status key:**
- **PASS:** correct.
- **WARNING:** works, but worth improving.
- **FAIL:** a real problem.
- **NEEDS MY ACTION:** only you can do it.

## Summary

The premise "Google does not recognise TOPOLUMA" is not correct.
- **Brand searches:** on google.com (English, US) on 15 November, topoluma.com is the **first result** for "TOPOLUMA", "TOPOLUMA terrain", "TOPOLUMA 3D terrain", "TOPOLUMA alternative" and "TopoExport vs TOPOLUMA".
- **Index:** Search Console confirms the home page and the comparison page as "URL is on Google".
- **Non-brand searches:** "TopoExport alternative" and similar are where TOPOLUMA is still missing. The cause is age and authority (a 2-week-old domain without backlinks), not a technical fault.

The audit found four technical problems, all fixed in code:
1. the old `terraslice.vercel.app` address served a duplicate copy of the site;
2. share tags on most pages described the home page with the old tagline;
3. guide, solution and comparison pages had no share image;
4. a few small text elements failed colour contrast.

---

## 1. Domain status

| Check | Result | Status |
|---|---|---|
| topoluma.com serves the production site | Yes. HTTP/2, the current deployment, canonicals point to itself. | PASS |
| Vercel custom domains | `topoluma.com`: Valid Configuration, Production · `www.topoluma.com`: Valid Configuration, **308 → topoluma.com** · `terraslice.vercel.app`: Valid Configuration, Production (serves the full site) | PASS / see next row |
| Old address `terraslice.vercel.app` | Served every page with HTTP 200 and no redirect (canonical pointed to topoluma.com, which limited the damage) | **FAIL → fixed in code** (section 6) |
| www → non-www | `http://www.topoluma.com/features?x=1` ends at `https://topoluma.com/features?x=1`, with path and query kept | PASS |
| HTTP → HTTPS | Yes (see above). Search Console HTTPS report: 8 HTTPS pages, 0 non-HTTPS | PASS |
| Ownership in Search Console | Domain property `topoluma.com`, verified by DNS TXT | PASS |

## 2. DNS status (public resolvers, 15 November)

| Record | Value | Status |
|---|---|---|
| NS | `launch1.spaceship.net`, `launch2.spaceship.net` (Spaceship) | PASS |
| A `@` | `216.198.79.1` (Vercel) | PASS |
| AAAA `@` | none (Vercel does not need one) | PASS |
| CNAME `www` | `f722b0b8e074c97f.vercel-dns-017.com` (Vercel) | PASS |
| TXT `@` | `google-site-verification=…` present | PASS |
| CAA | none (any certificate authority may issue, which Vercel's automatic certificates need) | PASS |
| Email records (Resend DKIM/SPF/DMARC) | Unchanged; not part of this audit | — |

## 3. SSL status

| Check | Result | Status |
|---|---|---|
| Certificate | Browsers load https://topoluma.com and www without warnings. The certificate is issued and renewed automatically by Vercel. (The certificate-transparency log site refused automated lookup, so issuer and expiry dates were not read.) | PASS |
| HSTS | `Strict-Transport-Security: max-age=63072000; includeSubDomains` | PASS |
| Mixed content | None. PageSpeed Best Practices scores 100 | PASS |

## 4. Google indexing status

| Check | Result | Status |
|---|---|---|
| robots.txt | Allows the site. Blocks `/api/`, `/dashboard`, `/account`, `/billing`, `/studio/`, `/reset-password`, `/verify-email`, `/confirm-email`. Points to the sitemap. | PASS |
| sitemap.xml | 31 URLs. Search Console read it on 15 November and found 31 pages. | PASS |
| Canonicals | Every sitemap page has a self-referencing canonical on topoluma.com (tested automatically) | PASS |
| noindex | Only on sign-in, password and email-link pages; none in the sitemap | PASS |
| JavaScript rendering | Marketing pages are rendered on the server or statically, so their text is in the HTML Google downloads | PASS |
| Duplicate URLs | `terraslice.vercel.app` duplicate (fixed in code); www redirects | FAIL → fixed |
| Redirect chains | http/www end at the apex in one browser navigation with path and query kept; no loops | PASS |
| URL Inspection | Home page and `/compare/topoluma-vs-topoexport`: "URL is on Google". Breadcrumbs: 6 valid, 0 invalid. | PASS |
| Request indexing | "Quota Exceeded" today (daily limit used yesterday); a retry is scheduled for 16 November 13:05 | NEEDS MY ACTION (Claude app open then) |
| Excluded pages | Page indexing report still "Processing data"; no excluded list yet | WARNING (wait) |
| Core Web Vitals (field, Search Console) | "No data" for mobile and desktop: not enough Chrome traffic yet | WARNING (normal for a new site) |
| Core Web Vitals (lab, PageSpeed mobile) | **Performance 100**: FCP 0.9 s, LCP 0.9 s, TBT 10 ms, CLS 0, Speed Index 1.5 s. Accessibility 96 (contrast, fixed). Best Practices 100. SEO 100. | PASS |

### The searches you asked about (google.com, English, US, 15 November)

| Search | TOPOLUMA's position | Notes |
|---|---|---|
| TOPOLUMA | **1** (plus 4 more topoluma.com pages) | Google still shows the old title "Terrain intelligence for architecture" until it re-crawls |
| TOPOLUMA terrain | **1** | Two more topoluma.com pages in the top 7 |
| TOPOLUMA 3D terrain | **1** | `/solutions/3d-terrain-model-export` |
| TOPOLUMA alternative | **1** | Comparison page (old title) |
| TopoExport vs TOPOLUMA | **1** | Comparison page |
| TopoExport alternative | **Not in the top 9** | Ranking: halfmaps.io, cadmapper.com, osm2cdr.com, mantle.place, maps3d.io and others. Three of them have dedicated "TopoExport alternative" pages. |

---

## 5. Technical SEO findings

| # | Finding | Status |
|---|---|---|
| 1 | Old address `terraslice.vercel.app` duplicates the site | FAIL → fixed |
| 2 | `og:title` / `twitter:title` on every page was the home page's old tagline. `og:url` on most pages pointed to the home page. | FAIL → fixed |
| 3 | No `og:image` / `twitter:image` on guide, solution and comparison pages (their own Open Graph block replaced the default) | FAIL → fixed |
| 4 | Colour contrast below 4.5:1 on the home page "STEP 01–04" labels, two small captions and the footer's bottom line | WARNING → fixed |
| 5 | Thin titles: "Features", "Pricing", "User guide", "Studio" | WARNING → fixed |
| 6 | `/studio` had no H1 | WARNING → fixed (visually hidden H1) |
| 7 | Organization logo was an SVG; Google asks for a raster logo of at least 112 px | WARNING → fixed (192 px PNG) |
| 8 | Unique titles and descriptions on every sitemap page | PASS (now also enforced for share tags by a test) |
| 9 | Organization, WebSite and SoftwareApplication schema on the home page; TechArticle and FAQPage on the comparison page; HowTo on solution pages; breadcrumbs | PASS |
| 10 | Heading hierarchy (one H1 per page) | PASS (tested) |
| 11 | Image `alt` attributes | PASS (no `<img>` without alt; tested) |
| 12 | Internal links: footer "Solutions" column, related solution pages, "TopoExport alternative" in footer, guides and home FAQ | PASS |
| 13 | No social profiles in `sameAs` | FAIL → fixed: Instagram (instagram.com/topoluma), YouTube (channel UCEcXJuDyCj4d_jJ7YvO_iZg), Facebook (profile id 61596647638540) and TikTok (@topoluma.com) are now in the Organization `sameAs`, the footer and the home page "Follow TOPOLUMA" section; LinkedIn, X and Pinterest stay hidden until they exist |
| 14 | No backlinks; directories not yet submitted | NEEDS MY ACTION (see `docs/SEO-DIRECTORY-CAMPAIGN-REPORT.md`) |
| 15 | Google shows the site name in lower case ("topoluma") | WARNING. Google chooses site names itself. WebSite schema already gives "TOPOLUMA", and this usually settles after re-crawls. |

**Brand and URL consistency (Phase 3):**
- **Visible to users or search engines:** "TerraSlice" and `terraslice.vercel.app` do not appear in any metadata, canonical, Open Graph URL, structured data, logo or page text. All of these use TOPOLUMA and topoluma.com.
- **What remains is internal and deliberately kept:**
  - browser storage keys `terraslice:draft` and `terraslice:projects-changed`;
  - the IndexedDB name `terraslice`;
  - the web-worker name.
  Renaming them would discard visitors' unsaved drafts.
- **Not public:** the GitHub repo and the Vercel project are still called `terraslice`.
- **Old docs:** `docs/` contains older notes that mention the old name. `docs/R2_SETUP.md` shows an example R2 CORS rule with `terraslice.vercel.app`. Make sure the live R2 CORS rule includes `https://topoluma.com` (I did not open R2).

---

## 6. Fixes implemented (in code, tested, not yet deployed)

1. **Redirect from the old address.** `next.config.ts` now sends every page request on `terraslice.vercel.app` to the same path and query on `NEXT_PUBLIC_SITE_URL` (https://topoluma.com) with a permanent **308**.
   - `/api/*` and `/_next/*` are excluded, so anything that still calls the API there keeps working.
   - Vercel preview addresses are not affected.
   - No DNS or Vercel settings change is needed.
   - People signed in on the old address will need to sign in again on topoluma.com. Their accounts, projects and files are untouched.
2. **Share tags per page.** A new `pageMetadata()` helper (`src/lib/seo.ts`) is used by every public page. It gives each page:
   - its own `og:title`, `og:url`, `og:type`, `og:locale` and `og:site_name`;
   - `og:image` (1200×630);
   - a matching X/Twitter card with image.
   Guides and the comparison page are marked as articles with their real dates. The layout no longer claims the home URL for every page.
3. **Titles and descriptions:**
   - Features: "Features: contours, 3D terrain, site analysis and CAD export"
   - Pricing: "Pricing: free during the beta"
   - User guide: "User guide: from picking a site to CAD files"
   - Studio: "Studio: contours and 3D terrain for any site", with a fuller description
   - The home page gets its own description.
4. **Studio H1:** visually hidden, for screen readers and search engines.
5. **Contrast:** "STEP 0x" labels, two captions and the footer's bottom line meet 4.5:1 in both themes.
6. **Organization logo:** a 192 px PNG instead of the SVG.
7. **Social profiles:** Instagram, YouTube, Facebook and TikTok linked from the footer and the home page (new tab, `noopener noreferrer`) and listed in the Organization `sameAs`, which helps Google connect the name TOPOLUMA to the site.

**Tests run on the final code (15 November):**

| Suite | Result |
|---|---|
| Production build (`next build`) | PASS |
| TypeScript (`tsc --noEmit`) | PASS |
| ESLint | PASS (0 errors; 2 warnings in an untracked scratch file) |
| Unit tests (Vitest) | **282 passed**, 3 skipped, 0 failed (28 files, including new `seo-metadata.test.ts`) |
| End-to-end, site, brand and mobile after adding the social profiles (Playwright) | **45 passed**, 0 failed |
| End-to-end, full suite (18 spec files) | **87 passed**, 4 skipped, 0 failed |

**New tests:**
- the old host gets a 308 to the same page and query, the home page to `/`, and `/api/health` still answers 200;
- every sitemap page's `og:title` and `twitter:title` equal its title, `og:url` matches the page, and `og:image` and `twitter:image` are present;
- the studio has exactly one H1.

---

## 7. Remaining blockers

| Blocker | Status |
|---|---|
| Deploy these fixes | NEEDS MY ACTION (reply "ვადასტურებ push-ს") |
| Request indexing (home, comparison, new solution pages, guide) | NEEDS MY ACTION: daily quota. Retry scheduled 16 November 13:05; the Claude app must be open. |
| Backlinks and directory listings (SaaSHub in progress, AlternativeTo, Product Hunt, aec+tech…) | NEEDS MY ACTION (accounts) |
| `@topoluma.com` inbox (G2, SoftwareSuggest, SaaSHub verification) | NEEDS MY ACTION (DNS MX: your decision) |
| More social profiles (LinkedIn page) for `sameAs` | NEEDS MY ACTION (send the URLs when they exist) |
| Field Core Web Vitals | WARNING: appear once Chrome traffic is large enough |

## 8. Search Console actions taken

1. **Registration:** confirmed, Domain property `topoluma.com`.
2. **Indexing reports:** inspected. Overview: HTTPS 8/0, Breadcrumbs 6 valid; Page indexing "Processing data".
3. **Sitemap:** submitted again today. Read on 15 November, 31 pages discovered.
4. **Home page:** inspected, "URL is on Google".
5. **Comparison page:** inspected, "URL is on Google" (the indexed copy predates today's update).
6. **Request indexing:** tried for the comparison page; **Quota Exceeded**. Nothing was requested successfully today, and no page is reported here as re-indexed.
7. **Excluded pages:** none listed yet ("Processing data").

---

## 9. Competitor keyword strategy

**What competitors offer:**

- **TopoExport** (plans page, checked 14 November):
  - BASIC free: 1 km², 2 exports a day;
  - PRO $39/month: 10 km²;
  - PRO+ $99/month: 50 km²;
  - finer terrain and parcels in its listed countries; Revit and an API on PRO+.
  - Comparison page: https://topoluma.com/compare/topoluma-vs-topoexport (live, with FAQ).
- **CADMAPPER** (cadmapper.com, 15 November):
  - free files up to 1 km² with sign-up;
  - premium up to 100 km² "for a small fee" (academic discount), no subscription;
  - whole-city 2D DXF files free without an account;
  - data from OpenStreetMap, NASA and USGS; building heights and topography "in many locations";
  - works with AutoCAD, SketchUp, Rhino, Illustrator.
- **MAPACAD** (mapacad.com, 15 November):
  - sells ready-made city CAD maps in DWG (437 listed), about €1–15 each;
  - some 3D city models (€20, discounted from €50);
  - no custom areas, topography or data sources stated on the page.

**Keywords and the page that should rank for each:**

| Keyword | Page | Action |
|---|---|---|
| TopoExport alternative / TopoExport vs TOPOLUMA | `/compare/topoluma-vs-topoexport` | Live; deploy fixes; request indexing; earn links (directories) |
| Cadmapper alternative | **new** `/compare/topoluma-vs-cadmapper` | Recommended next page, same honest format: CADMAPPER's free 1 km² with sign-up vs TOPOLUMA's free 150 km² without an account during the beta, formats, analysis, and where CADMAPPER is better (whole-city DXF files, Illustrator/SketchUp-ready files) |
| Mapacad alternative | section on `/compare` or a short page | Pre-made city DWG for a fee vs a custom area anywhere, free in beta; only if it can be kept factual |
| Topographic map generator | `/solutions/topographic-map-generator` | Live |
| Online terrain generator / 3D terrain export | `/solutions/3d-terrain-generator`, `/solutions/3d-terrain-model-export` | Live |
| Terrain data export / DEM export | `/solutions/cad-terrain-export`, `/guides/dem-to-dxf-contours` | Live |
| Contour lines export | `/solutions/contour-line-generator`, `/guides/export-contour-lines-to-dxf` | Live |

---

## 10. 30-day SEO growth plan

| Days | Action | Who |
|---|---|---|
| 1 | Deploy these fixes. Check share previews (LinkedIn Post Inspector, Facebook Sharing Debugger) on a guide and the comparison page. | You (approve), me |
| 2 | Request indexing: home, comparison, 3 new solution pages, contour DXF guide (quota permitting) | Me |
| 1–3 | Finish SaaSHub; AlternativeTo (alternative to CADMAPPER); aec+tech free tool page | You (accounts), me (copy) |
| 4–7 | Build `/compare/topoluma-vs-cadmapper` from verified facts; add it to `/compare`, the footer and the sitemap | Me (approval before deploy) |
| 5–10 | `@topoluma.com` inbox and LinkedIn page, then G2, Capterra, SourceForge, SaaSworthy | You, me (copy) |
| 8–20 | Product Hunt preparation and launch; Show HN; Indie Hackers; OSM wiki page | You, me |
| 10–30 | Weekly Search Console review: queries with impressions but low clicks, so titles and descriptions can be improved where Google shows the page | Me |
| 15–30 | One new guide a week for questions architects actually search (for example "site contours for Revit", "how to make a 3D printed terrain model"); each links to the matching solution page | Me (drafts), you (approve) |
| Ongoing | Ask real users for honest reviews; never buy or write them | You |

---

**Full end-to-end suite (Playwright, all 18 spec files, desktop):** 87 passed, 4 skipped, 0 failed (11.1 min), exit code 0.
