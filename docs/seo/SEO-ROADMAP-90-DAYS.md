# TOPOLUMA — 90-day SEO roadmap

Start: 16 November 2026 (after this release is deployed). End of period: mid-February 2027.

**What to expect, honestly.** Nobody can guarantee a first-place ranking, and this plan does not promise one. A new domain with few links usually needs months before non-brand pages rank on page one for competitive terms. The realistic goals for 90 days are: every public page indexed, impressions growing for the long-tail queries the guides and solution pages answer, first clicks from non-brand searches, and a handful of genuine links and listings.

Items marked **[owner]** need the owner's sign-in or approval. Nothing is bought.

---

## Days 1–7: deploy and get indexed

| Task | Who | Done when |
|---|---|---|
| Deploy this release (after "ვადასტურებ push-ს") and check Vercel shows Ready | Owner approves, Claude runs | Production serves the new pages |
| Verify in production: new guides return 200, sitemap lists 33 URLs, FAQ sections and their markup on solution pages, images load, 404 title | Claude | Checks pass on topoluma.com |
| Rich Results Test on 2 solution pages and 1 guide | Claude | No errors; Breadcrumbs and Articles valid (FAQ and HowTo are no longer reported, as Google no longer shows them) |
| Search Console: resubmit sitemap; Request indexing for the 2 new guides and the 6 most important solution pages (the daily quota is small, so spread them over two days) **[owner's account]** | Claude, in the owner's signed-in browser | "Indexing requested" shown per URL |
| Search Console: remove the mistaken sitemap entry `https://topoluma.com/` (Sitemaps → click the row → ⋮ → Remove sitemap); keep `sitemap.xml` **[owner]** | Owner | Only `sitemap.xml` listed |
| Bing Webmaster Tools: sign in with the Microsoft or Google account and import the site from Search Console (steps below) **[owner]** | Owner | Site verified in Bing |

## Weeks 2–4: complete the weak pages

- Screenshot + FAQ for /solutions/sun-path-analysis-tool and /solutions/architectural-shadow-analysis (the shortest remaining pages).
- FAQ for /solutions/gis-site-analysis-tool and /solutions/cad-site-plan-generator.
- First new guide from the content calendar (SketchUp and Rhino workflows).
- Directory submissions already drafted: owner signs in, Claude fills the forms, owner reviews and submits **[owner]**.
- Weekly check of Search Console → Pages: anything "Discovered – currently not indexed" or "Crawled – currently not indexed" gets reviewed (is the page distinct and useful enough?).

## Weeks 5–8: content and authority

- Two more guides from the calendar (site sections; site analysis diagrams explained).
- Outreach: drafts A–C in CONTENT-STRATEGY.md, sent personally by the owner to 5–10 genuinely relevant contacts **[owner]**.
- Studio performance: load the 3D, sun and analysis code only when its tab is opened, to cut Total Blocking Time (currently about 2.2–2.7 s in lab tests). Must not change how the studio behaves; covered by the existing e2e tests.
- First monthly report (template below).

## Weeks 9–13: let the data steer

- Search Console Performance → Queries: for queries with impressions where the average position is 8–30, improve the page that ranks (clearer answer, missing FAQ, better title) — this is usually the fastest win.
- Titles and descriptions: rewrite only for pages with many impressions and a low click rate, one change at a time, noting the date so the effect can be measured.
- Consider a second comparison page only if a fair one can be written from public facts.
- Second monthly report and a review of this roadmap.

---

## Bing Webmaster Tools — setup steps (owner)

1. Go to https://www.bing.com/webmasters and sign in (a Microsoft, Google or Facebook account works).
2. Choose **Import from Google Search Console**, allow read access, and select `topoluma.com`. This verifies the site and imports the sitemap without any DNS change.
3. If import is not offered, choose **Add site manually** → `https://topoluma.com`, verify with the **DNS TXT** option only after deciding it with whoever manages DNS (no DNS change is made by Claude), then submit `https://topoluma.com/sitemap.xml` under Sitemaps.
4. Bing results also feed some other search engines and AI answer tools, so this step is worth the five minutes.

---

## Monitoring report template

Copy this block once a month. Every figure comes from Search Console, Bing Webmaster Tools or PageSpeed Insights on the date stated; write "no data" rather than estimating.

```markdown
# TOPOLUMA SEO report — [month year]
Data range: [date] to [date]  ·  Source: Google Search Console (web search), Bing Webmaster Tools

## Indexing
| | This month | Last month |
|---|---|---|
| Pages indexed (GSC → Pages → Indexed) | | |
| Not indexed — reasons (count) | | |
| Sitemap: submitted / indexed | | |

## Search performance (GSC → Performance)
| | This month | Last month | Change |
|---|---|---|---|
| Clicks | | | |
| Impressions | | | |
| Average CTR | | | |
| Average position | | | |
| Clicks excluding brand queries (filter: query does not contain "topoluma") | | | |

## Top pages by impressions
| Page | Impressions | Clicks | Avg position | Note |
|---|---|---|---|---|

## Target keywords (from KEYWORD-RESEARCH.md)
| Keyword | Target page | Avg position (GSC) | Impressions | Change vs last month |
|---|---|---|---|---|
| contour line generator | /solutions/contour-line-generator | | | |
| 3d terrain generator | /solutions/3d-terrain-generator | | | |
| terrain to cad | /solutions/cad-terrain-export | | | |
| dem to dxf | /guides/dem-to-dxf-contours | | | |
| terrain stl 3d printing | /guides/3d-print-terrain-model-stl | | | |
| topoexport alternative | /compare/topoluma-vs-topoexport | | | |

## Core Web Vitals (GSC → Core Web Vitals; field data)
| | Mobile | Desktop |
|---|---|---|
| Good / needs improvement / poor URLs | | |

## Links and listings
| Site | Type (directory / mention / guide) | Date live | Link checked |
|---|---|---|---|

## Work done this month
- 

## Next month
- 
```

Rules for the report: positions are averages from Search Console, never a single manual search; a page is "indexed" only if Search Console says so; no change in ranking is attributed to a change on the site unless the dates line up and nothing else changed.
