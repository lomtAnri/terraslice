# TOPOLUMA — content strategy

Date: 16 November 2026. Audience: architects, landscape architects, urban designers, civil engineers, surveyors doing early studies, GIS users and architecture students, worldwide, in English.

## 1. Principles

1. **One page per distinct intent.** A new page is made only when people search for something no existing page answers. Variations of the same intent ("contour generator", "contour map maker") are served by one strong page.
2. **Nothing invented.** Product statements come from the code and the help page; facts about data come from the providers' own documentation, linked; facts about other tools come only from their public sites, dated.
3. **Useful without TOPOLUMA.** A guide explains the general method (e.g. QGIS, Revit commands) as well as the TOPOLUMA way. That is what makes it worth reading, linking and citing.
4. **Limits on every page.** Data accuracy and what the product cannot do are stated where the claim is made.
5. **Real screenshots only**, with descriptive file names, alt text and the data credit in the caption.
6. **A clear next step.** Every page ends with one call to action: open the studio.
7. **FAQs are for readers.** Google stopped showing FAQ rich results on 7 May 2026 (and HowTo results in 2023). An FAQ earns its place by answering real questions on the page; its markup is kept only because it matches the visible text, never as a ranking tactic.

## 2. Content pillars and current pages

| Pillar | Hub page | Supporting pages |
|---|---|---|
| Contour lines and topographic maps | /solutions/contour-line-generator | /solutions/topographic-map-generator, /guides/export-contour-lines-to-dxf, /guides/choosing-contour-interval |
| 3D terrain and models | /solutions/3d-terrain-generator | /solutions/3d-terrain-model-export, /guides/3d-print-terrain-model-stl |
| CAD and BIM workflows | /solutions/cad-terrain-export | /solutions/dxf-site-plan-export, /solutions/cad-site-plan-generator, /guides/terrain-ifc-revit-archicad |
| Elevation data | /data-sources | /guides/free-dem-elevation-data-sources, /guides/dem-to-dxf-contours, /solutions/terrain-analysis-software |
| Site analysis and climate | /solutions/architectural-site-analysis-software | /solutions/sun-path-analysis-tool, /solutions/architectural-shadow-analysis, /solutions/gis-site-analysis-tool |
| Choosing a tool | /compare | /compare/topoluma-vs-topoexport |

## 3. Internal linking rules

- Each solution page links its closest solution pages (hand-picked) and the guides that go deeper; each guide links related guides, the studio and the comparison page.
- Hubs link to every page in their pillar; supporting pages link back to the hub.
- Anchor text describes the target ("guide to free DEM data"), never "click here".
- New pages must be linked from at least two existing pages on the day they are published, and be in the sitemap automatically (solutions and guides are).

## 4. Editorial calendar (next 90 days)

Each item states why its intent is distinct. Publish only when the facts are checked and a real screenshot exists.

| When | Page | Distinct intent | Notes |
|---|---|---|---|
| Weeks 1–2 | Screenshot + FAQ for /solutions/sun-path-analysis-tool and /solutions/architectural-shadow-analysis | Pages exist but are short | Capture the sun panel and an insolation sheet |
| Weeks 2–3 | Guide: contours and terrain into SketchUp and Rhino | Program-specific workflow questions | Only steps verified in each program |
| Weeks 3–4 | Guide: reading a site section (how to cut, exaggerate and export) | "terrain section / site section drawing" | Uses the section tool |
| Weeks 5–6 | Guide: site analysis diagrams explained (figure-ground, noise, walking distance…) | "site analysis diagrams" informational searches | Gallery of real outputs from one site |
| Weeks 6–8 | DEM to OBJ section or guide | "dem to obj" | Add to the DEM guide unless a separate page is clearly better |
| Weeks 8–10 | Second comparison page, only if a fair one can be written | "X alternative" | From public facts only, dated, with where the other tool wins |
| Every month | Refresh: check every guide's facts and dates; update `updated` only when content changes | Freshness | Never change a date without a real change |

Search Console data decides what moves up: when a query shows impressions but the page answering it ranks beyond position 10, improve that page first.

## 5. Formats that earn attention without paying for it

- **Worked examples:** one real site taken through contours, section, 3D print and analysis, with downloadable sample files (only files generated from open data, with the licence credit).
- **Short screen recordings** for YouTube and the social profiles already linked from the site, each pointing to the matching guide.
- **Original, checkable material** others can cite: e.g. a clear table of free DEM datasets with licences (now in the guide), kept current.

## 6. Authority building (free, legitimate)

What is allowed: real listings in relevant directories (one per directory, accurate details), useful contributions in communities where the person is a genuine member, outreach to people who maintain resource lists, and partnerships with open data projects TOPOLUMA actually uses.

What is never done: buying links, link farms, private blog networks, fake accounts or reviews, mass or automated submissions, posting links in forums for their own sake, or artificial traffic.

### Targets

| Target | Why it is relevant | Action | Who acts |
|---|---|---|---|
| Directories already started (SaaSHub, AlternativeTo, Product Hunt and others listed in docs/DIRECTORY-LISTINGS.md) | Real software listings | Finish the drafts; owner signs in and submits | Owner |
| Mapterhorn (open terrain tiles TOPOLUMA uses) | TOPOLUMA is a real user and credits them | Tell the maintainer TOPOLUMA uses the tiles; ask whether they list projects that use them | Owner sends email (draft A) |
| University library guides and course pages on site analysis, GIS or 3D printing terrain (e.g. the library guide seen ranking for "terrain stl 3d printing") | They list free tools for students | Suggest the relevant guide as a resource, only where it fits the list | Owner sends email (draft B) |
| Architecture and landscape newsletters or blogs that review tools | Relevant audience | Offer a short, factual description and free access during the beta | Owner sends email (draft C) |
| OpenStreetMap community | TOPOLUMA relies on OSM data | Keep the attribution correct; contribute fixes to the map where users report missing buildings | Ongoing |

### Outreach drafts (not sent — the owner sends them personally, from his own address)

**Draft A — open data project**

> Subject: TOPOLUMA uses Mapterhorn terrain — thank you
>
> Hi,
>
> I build TOPOLUMA (https://topoluma.com), a browser tool that turns any area into contours, 3D terrain and CAD/BIM files for architects. Its terrain comes from Mapterhorn, credited on every export and on our data page: https://topoluma.com/data-sources
>
> I wanted to say thank you — the national lidar coverage makes a real difference for our users in Europe. If you keep a list of projects that use the tiles, we would be glad to be on it, and I am happy to share feedback from users about coverage gaps.
>
> Best regards,
> [Name]

**Draft B — library or course resource page**

> Subject: A free guide for your page on [3D printing terrain / site analysis resources]
>
> Hello,
>
> Your guide [page title] lists tools for [topic]. We recently published a free guide that might be useful to your students: [URL]. It explains [one sentence: e.g. how to work out print scale, base thickness and vertical exaggeration for a terrain model], with the same method in general terms, not only in our tool.
>
> TOPOLUMA is free during its beta and needs no account to export. If it does not fit your list, no reply is needed.
>
> Kind regards,
> [Name]

**Draft C — newsletter or blog**

> Subject: Tool for architects: contours, 3D terrain and site analysis for any site
>
> Hi [name],
>
> I read your [newsletter/post] on [topic]. I make TOPOLUMA, a browser tool that draws an area anywhere and exports contours at their elevation (DXF), 3D terrain (OBJ, STL, IFC), sections and site analysis diagrams. It is free during the beta.
>
> If it is of interest for a future issue, I can send a short description, screenshots, or set up a walkthrough. The limits are documented openly here: https://topoluma.com/data-sources
>
> Thanks,
> [Name]

Rules for every message: personal, one at a time, to people whose page is genuinely relevant; no follow-up more than once; no incentives in exchange for links.
