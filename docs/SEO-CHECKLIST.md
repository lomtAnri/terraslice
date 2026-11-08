# Terraslice — SEO checklist

Status as of 9 November 2026. "Done" means implemented in the code and checked by the end-to-end tests; nothing has been verified on a public domain yet, and the site is **not indexed** until Search Console confirms it.

## Technical

| Item | Status | Where |
| --- | --- | --- |
| Unique title and description on every public page | Done | each `page.tsx` `metadata`; e2e checks title, description and canonical on the main pages |
| Canonical URLs | Done | `alternates.canonical` |
| `sitemap.xml` with all public pages, including the nine task pages | Done | `src/app/sitemap.ts` |
| `robots.txt` (app, account, billing, API and token pages excluded) | Done | `src/app/robots.ts` |
| Open Graph and Twitter/X cards | Done | root `metadata` + generated `opengraph-image` |
| Structured data | Done | `SoftwareApplication` on the landing page, `HowTo` on task pages |
| Semantic HTML, one H1 per page, labelled navigation and landmarks | Done | e2e checks one H1 and the navigation/footer landmarks |
| `noindex` on sign-in-only and token pages | Done | dashboard, account, billing, forgot/reset/verify |
| Images | The site uses inline SVG illustrations and icons; no large raster images. Real product screenshots should be added once the design is final (use `next/image` with width/height and alt text) |
| Speed | Not measured on production. Measure with PageSpeed Insights after deploying; budget: LCP under 2.5 s on mobile for the landing page |
| HTTPS and HSTS | In code; depends on the host |
| `NEXT_PUBLIC_SITE_URL` set to the real domain before building | To do at deployment (canonical URLs and the sitemap use it) |

## Content

Task pages under `/solutions/…`, one per search intent, each with its own copy, steps and limits (no duplicated text, no invented figures):

- Architectural site analysis software
- GIS site analysis tool for designers
- Terrain analysis software for building sites
- Topographic map generator
- CAD site plan generator
- Sun path analysis tool
- Architectural shadow analysis
- DXF site plan export
- 3D terrain model export

Also: `/features`, `/pricing`, `/help` (user guide), `/data-sources` (accuracy and licences).

Ideas for later: one page per CAD program ("Terraslice to Revit", "to ArchiCAD"), worked examples of real sites with real exports, a Georgian-language version of the main pages (with `hreflang`).

## Google Search Console (owner)

1. Open https://search.google.com/search-console and add a **Domain** property for the production domain.
2. Verify it with the DNS TXT record Google shows (at your domain registrar).
3. Sitemaps → submit `https://your-domain/sitemap.xml`.
4. URL inspection → test the landing page and one task page; request indexing.
5. After a few days check Pages (indexed/not indexed and why) and Core Web Vitals.
6. Optionally add the site to Bing Webmaster Tools (it can import from Search Console).

Do not claim the site is indexed until the Pages report shows it.
