# TOPOLUMA — Social Media Kit

This kit has everything needed to open and run TOPOLUMA's social accounts: handles, bios, the asset files, the first 15 posts, setup steps for each platform, and where the website links are edited.

> **Status (15 November 2026).** No social account has been created by this project. The website has **no live social links**: the footer icons and the homepage "Follow TOPOLUMA" section stay hidden until a real profile URL is entered (see [§7](#7-adding-the-links-to-the-website)).

---

## 1. Brand basics (from the website)

| | |
|---|---|
| Name | **TOPOLUMA** (always in capitals) |
| Tagline | Terrain intelligence for every site |
| Website | https://topoluma.com |
| Mark | Graphite tile with three contour lines of a hill and a terrain‑green summit (`src/lib/brand.ts`) |
| Graphite / ink | `#1a1c1e` (logo tile), `#0e1011` (dark backgrounds), `#141618` (panels) |
| Warm white / paper | `#f5f4ef` (light backgrounds), `#ecebe6` (text on dark) |
| Terrain green | `#3d6b4f` (on light), `#86ad8f` (on dark, accents, summit) |
| Contour sand | `#a7845a` (on light), `#c3a274` (index contours on dark) |
| Type | **Geist** (headings and body; SemiBold for headlines, tracking −2 to −3 %) and **Geist Mono** (labels, coordinates, URLs). Wordmark in Geist SemiBold capitals, letter‑spacing 0.18 em. Both fonts are free (OFL): https://vercel.com/font |

**Visual language.** Survey‑sheet calm: dark graphite fields, real contour lines (sand index lines every fifth contour), thin survey grid, mono labels, one green accent. No gradients on text, no stock 3D blobs, no neon. Every contour in the kit is traced with TOPOLUMA's own contour engine, so the graphics look like the product's output.

**Voice.** Plain, precise, international English. Talk about the site, the drawing and the file. Prefer metres and real format names. No hype words ("revolutionary", "AI‑powered", "game‑changing"). Keep claims to what the product does today; note limits where they matter (for example, a 30 m elevation grid is not a site survey).

---

## 2. Handles and availability

Recommended handle on every platform: **`topoluma`**. Display name: **TOPOLUMA**.

Checked on 15 November 2026 by opening each public profile address in a browser (read‑only, without logging in). A missing profile page means the name *looked* free at that moment. It does **not** guarantee you can register it: platforms reserve some names, and someone can take the name at any time. Register it soon, and confirm in the sign‑up form.

| Platform | Handle | Result of the check | Profile URL once created |
|---|---|---|---|
| Instagram | `topoluma` | "Profile isn't available" → **looked free** | `https://www.instagram.com/topoluma/` |
| X | `topoluma` | "This account doesn't exist" → **looked free** | `https://x.com/topoluma` |
| YouTube | `@topoluma` | HTTP 404 → **looked free** | `https://www.youtube.com/@topoluma` |
| LinkedIn (company page) | `topoluma` | HTTP 404 → **looked free** | `https://www.linkedin.com/company/topoluma/` |
| Pinterest | `topoluma` | profile not found (redirected with an error) → **looked free** | `https://www.pinterest.com/topoluma/` |
| Facebook (Page) | `topoluma` | "This content isn't available right now" → **unclear** (Facebook shows this both for missing and restricted pages) | `https://www.facebook.com/topoluma` |
| TikTok | `@topoluma` | **taken**: an account exists at this address (no bio, 0 followers, 0 likes) | — |

**TikTok.** If the existing `@topoluma` account is yours, use it. If not, alternatives in order of preference: `topoluma.app`, `topolumahq`, `topoluma_studio`. Their availability was **not checked**.

Keep the same display name, profile image and link everywhere so people recognise the brand.

---

## 3. Profile copy

All profiles link to **https://topoluma.com**.

### Instagram
- **Name:** TOPOLUMA
- **Category:** Software (or "Product/service")
- **Bio** (144 / 150 characters):
  > Terrain intelligence for every site. Contours, 3D terrain, sections and site analysis for any place on Earth → DXF, PDF, IFC, STL. Free in beta.
- **Link:** https://topoluma.com
- **Highlights (optional):** Contours · 3D · Sections · Analysis · Exports. For covers, crop the centre of `post-templates/promo/*.png`.

### Facebook Page
- **Page name:** TOPOLUMA
- **Category:** Software
- **Intro / bio** (91 / 101):
  > Terrain intelligence for every site: contours, 3D terrain and site analysis, ready for CAD.
- **About (long):**
  > TOPOLUMA turns any place on Earth into a site base for design. Draw an area in the browser and get contours, terrain, buildings, sections and site analysis diagrams, then export DXF on named layers, true‑scale PDF and SVG, IFC, OBJ, STL and GeoJSON. Built for architects, landscape designers, engineers, surveyors and developers. Free while in beta.
- **Website:** https://topoluma.com · **Button:** "Learn more" or "Sign up" → https://topoluma.com

### LinkedIn (company page)
- **Name:** TOPOLUMA · **URL:** `linkedin.com/company/topoluma`
- **Tagline** (108 / 120):
  > Terrain intelligence for architecture: contours, terrain, sections and site analysis, ready for CAD and BIM.
- **Industry:** Software Development · **Type / size:** fill in what is true for you
- **About:**
  > TOPOLUMA is a browser‑based site‑context tool for architects, landscape architects, engineers, surveyors and developers.
  >
  > Draw an area anywhere on Earth to get:
  > • Contours at any interval from 0.25 m to 100 m, with index lines and labels
  > • A live 2D and 3D terrain preview with buildings, roads, water and vegetation
  > • Terrain sections in two clicks
  > • Site analysis diagrams: figure‑ground, heights, uses, walking distance, noise, sun, shadow and wind
  > • A site plan editor in metres over the real surroundings
  >
  > Exports: DXF (2D and 3D, named layers), PDF, SVG, IFC, OBJ, STL and GeoJSON, in UTM coordinates or a local origin. Elevation from Copernicus GLO‑30 and national models; context from OpenStreetMap.
  >
  > Free while in beta → https://topoluma.com
- **Website:** https://topoluma.com · **Custom button:** "Visit website"

### X
- **Name:** TOPOLUMA
- **Bio** (157 / 160):
  > Terrain intelligence for architecture. Contours, terrain, sections and site analysis for any place on Earth, exported to DXF, PDF, IFC and STL. Free in beta.
- **Website:** topoluma.com · **Location:** leave empty or "Worldwide"

### YouTube
- **Channel name:** TOPOLUMA · **Handle:** `@topoluma`
- **Description:**
  > TOPOLUMA turns any place on Earth into a site base: contours, 3D terrain, sections and site analysis, exported to DXF, PDF, SVG, IFC, OBJ, STL and GeoJSON.
  >
  > On this channel: short tutorials, workflow walkthroughs (from a place name to CAD), and tips for AutoCAD, Revit, ArchiCAD, Rhino, SketchUp, Blender and QGIS users.
  >
  > Free while in beta: https://topoluma.com
- **Links:** "Website" → https://topoluma.com

### TikTok
- **Name:** TOPOLUMA · **Username:** see §2
- **Bio** (79 / 80):
  > Site contours, 3D terrain and CAD exports for any place on Earth. Free in beta.
- **Website:** https://topoluma.com. TikTok shows a website link only on business accounts and above a follower threshold; until then, put "topoluma.com" in the bio.

### Pinterest (business account)
- **Name:** TOPOLUMA · **Username:** `topoluma`
- **About** (187 / 500):
  > Contours, 3D terrain, sections and site analysis diagrams for any place on Earth. Site bases for architects, landscape designers, engineers and planners. Free during beta at topoluma.com.
- **Website:** https://topoluma.com. Claim the website in Pinterest settings: this needs a DNS or HTML tag, so do it only together with a deploy you approve.
- **Suggested boards:** Site analysis diagrams · Contour drawings · Terrain models · Site plans · Architecture presentation boards

---

## 4. Asset files

All assets are in **`public/brand/social/`**. Each graphic comes as a **PNG** at the platform size, and most also as an editable **SVG** with the same name. Text in the SVGs is live, so install Geist and Geist Mono before editing. `manifest.json` lists every PNG with its pixel size.

The assets are rebuilt from code with `npx tsx scripts/brand/social-assets.ts`. All randomness is seeded, so rebuilding gives the same files. Change copy or colours there and re‑run.

> After a deploy these files are public at `https://topoluma.com/brand/social/…`, which can double as a press kit.

### logos/
| File | Size | Use |
|---|---|---|
| `topoluma-mark.png` / `.svg` | 1024×1024, transparent | Main mark (graphite tile) |
| `topoluma-mark-inverse.png` / `.svg` | 1024×1024, transparent | Mark for dark backgrounds |
| `topoluma-logo-horizontal.png` / `.svg` | transparent | Mark + wordmark, for light backgrounds |
| `topoluma-logo-horizontal-inverse.png` / `.svg` | transparent | Mark + wordmark, for dark backgrounds |
| `topoluma-logo-on-dark.png` / `.svg` | 2000×1000 | Logo on graphite |
| `topoluma-logo-on-light.png` / `.svg` | 2000×1000 | Logo on warm white |
| `topoluma-icon-square.png` / `.svg` | 1024×1024 | Full‑bleed square icon (light) |
| `topoluma-icon-square-dark.png` / `.svg` | 1024×1024 | Full‑bleed square icon (dark) |
| `favicon/favicon.ico` | 16, 32, 48 | Favicon (the website already serves its own `src/app/icon.svg`) |
| `favicon/favicon-{16,32,48,180,192,512}.png`, `favicon.svg` | as named | App icons, apple‑touch (180) |

### profile-images/
`profile-master-dark.svg` / `-light.svg` are the 1080×1080 sources. The tile sits inside the circular crop that every platform applies.

| Platform | Dark (recommended) | Light |
|---|---|---|
| Instagram | `dark/instagram-profile-1080.png` | `light/instagram-profile-1080.png` |
| Facebook | `dark/facebook-profile-720.png` | `light/…` |
| LinkedIn | `dark/linkedin-logo-400.png` | `light/…` |
| YouTube | `dark/youtube-profile-800.png` | `light/…` |
| X | `dark/x-profile-400.png` | `light/…` |
| TikTok | `dark/tiktok-profile-720.png` | `light/…` |
| Pinterest | `dark/pinterest-profile-600.png` | `light/…` |

Use the **same variant everywhere**. Dark matches the cover images; light matches the website's default theme.

### banners/
| File | Size | Notes |
|---|---|---|
| `facebook-cover-1640x624.png` | 1640×624 | Content kept in the centre: desktop shows ≈ 820×312, mobile crops the sides |
| `linkedin-cover-1128x191.png` (+ `@2x` 2256×382) | 1128×191 | Text on the right; the logo overlaps the lower left |
| `x-header-1500x500.png` | 1500×500 | Text right of centre; the avatar covers the lower left |
| `youtube-banner-2560x1440.png` | 2560×1440 | Logo and text inside the 1546×423 safe area visible on every device |
| `pinterest-cover-1600x900.png` | 1600×900 | 16:9 profile cover |

### post-templates/
| File | Size | Use |
|---|---|---|
| `template-portrait-1080x1350.svg/.png` | 1080×1350 (4:5) | Instagram, Facebook and LinkedIn feed |
| `template-square-1080x1080.svg/.png` | 1080×1080 | Any feed |
| `template-square-light-1080x1080.svg/.png` | 1080×1080 | Announcements and quotes (light) |
| `linkedin-post-template-1200x627.svg/.png` | 1200×627 | LinkedIn / X landscape |
| `linkedin-post-template-1200x1200.svg/.png` | 1200×1200 | LinkedIn square |
| `posts/portrait/post-01…15-1080x1350.png` (+ `.svg`) | 1080×1350 | The 15 launch posts (§6) |
| `posts/landscape/post-01…15-1200x627.png` | 1200×627 | Same posts for LinkedIn and X |
| `posts/pinterest/pin-01…15-1000x1500.png` | 1000×1500 (2:3) | Same posts as Pinterest pins |
| `promo/promo-overview-1920x1080.png` | 1920×1080 | What TOPOLUMA is, all formats |
| `promo/promo-{contours,3d-terrain,sections,site-analysis,imagery,cad-export}-1920x1080.png` | 1920×1080 | One feature each (X, LinkedIn, YouTube community, slides) |

Instagram shows profile grids in 3:4. A 4:5 post loses about 34 px on each side in the grid only; all text sits inside that margin.

### stories/ (1080×1920)
`story-announcement`, `story-feature` and `story-cta` (SVG + PNG). The top ≈ 250 px and the bottom ≈ 340 px are left free for the platform's interface. Put a **link sticker** to https://topoluma.com in the space below the card on `story-cta`.

### thumbnails/ (1280×720, each under 200 KB)
`youtube-thumbnail-template-1280x720` (edit the headline in the SVG), plus two finished examples: `…-site-to-cad` and `…-sections`.

### Platform size reference
Platforms change their specifications. Check each one at upload time.

| Platform | Profile | Cover / header | Feed | Story / vertical |
|---|---|---|---|---|
| Instagram | 320 shown (upload 1080) | — | 1080×1350 (4:5), 1080×1080 | 1080×1920 |
| Facebook | 720 upload (shown ≈ 176) | 1640×624 upload (shown 820×312 / 640×360 mobile) | 1080×1350, 1200×630 link | 1080×1920 |
| LinkedIn | 400×400 | 1128×191 | 1200×627, 1080×1080, 1080×1350 | — |
| X | 400×400 | 1500×500 | 1600×900 or 1200×675; 1080×1350 also works | — |
| YouTube | 800×800 | 2560×1440 (safe 1546×423) | thumbnail 1280×720, < 2 MB | Shorts 1080×1920 |
| TikTok | ≥ 200×200 | — | — | 1080×1920 video |
| Pinterest | ≥ 165×165 | 16:9 cover | pins 1000×1500 (2:3) | — |

---

## 5. Brand usage rules
- Leave clear space around the mark of at least ¼ of its side. Don't rotate, outline, recolour (except the inverse version), or add shadows.
- Only two backgrounds: graphite `#0e1011` or paper `#f5f4ef`. On photos, use the logo on a solid tile.
- Headlines: Geist SemiBold, sentence case, two lines at most. Labels and URLs: Geist Mono, uppercase eyebrows with 0.14 em tracking.
- Green (`#86ad8f` on dark) is for one accent per graphic: eyebrow, summit or CTA.
- Platform icons on the website come from Simple Icons (CC0). Use each platform's mark only to link to the TOPOLUMA profile.

---

## 6. The first 15 posts

Every post links to **https://topoluma.com**. On Instagram and TikTok, where captions can't hold clickable links, say "link in bio". Visual = file in `public/brand/social/post-templates/posts/`. Suggested rhythm: three posts a week for five weeks (Mon/Wed/Fri), with the same day's post on LinkedIn and X using the landscape version.

**Default hashtag sets:**
- **A (architecture):** #architecture #architect #architecturestudent #sitedesign #siteanalysis #landscapearchitecture #urbandesign
- **B (terrain / mapping):** #topography #contours #terrain #mapping #gis #openstreetmap
- **C (CAD / BIM):** #cad #autocad #revit #archicad #rhino3d #bim #dxf

Use 5–10 hashtags on Instagram and TikTok, 3–5 on LinkedIn and 1–2 on X.

---

**01. Meet TOPOLUMA** · Visual `portrait/post-01` (contours with summit label) · Platforms: all
> Meet TOPOLUMA: terrain intelligence for every site.
>
> Draw an area anywhere on Earth and get contours, terrain, buildings, sections and site analysis diagrams in your browser. Then export them to the file your software expects: DXF, PDF, SVG, IFC, OBJ, STL or GeoJSON.
>
> Free while we're in beta → https://topoluma.com

Hashtags: #architecture #siteanalysis #topography #cad #bim #architecturestudent

---

**02. Terrain visualization** · `post-02` (3D terrain block) · Instagram, LinkedIn
> Read the land before you draw on it.
>
> TOPOLUMA previews your site in 2D and 3D: contours, buildings, roads, water and vegetation over the real terrain, before you export anything. Switch to 3D to see where the slope really falls.
>
> Try it on your next site → https://topoluma.com

Hashtags: #terrain #topography #sitedesign #landscapearchitecture #architecture #3dmodeling

---

**03. Topographic maps** · `post-03` (topographic field) · Instagram, Facebook, Pinterest
> A topographic base for any place on Earth: Tbilisi, Lisbon, Lagos or Lima.
>
> Elevation comes from Copernicus GLO‑30 (about 30 m worldwide) combined with more than a hundred higher‑resolution national models. Buildings, roads, water and trees come from OpenStreetMap. One workspace, no data hunting across ten portals.
>
> Make your first map → https://topoluma.com

Hashtags: #topography #mapping #gis #openstreetmap #architecture #urbandesign

---

**04. Contour lines** · `post-04` (contours with spot height) · Instagram, LinkedIn, Pinterest
> Contours at the interval you need, from 0.25 m to 100 m.
>
> Choose the interval, how often an index line appears, smoothing and labels. TOPOLUMA traces the contours and exports them on their own DXF layers (CONTOUR_MINOR, CONTOUR_INDEX, CONTOUR_LABELS), ready to style in CAD.
>
> Good to know: outside countries with open lidar the grid is about 30 m. Contours show the shape of the land well, but they don't replace a site survey.
>
> → https://topoluma.com

Hashtags: #contours #topography #autocad #dxf #sitedesign #landscapearchitecture

---

**05. 3D terrain** · `post-05` (3D terrain) · Instagram, TikTok (screen recording), Pinterest
> From contours to a 3D site model.
>
> Export terrain and buildings as OBJ for Rhino, Blender or SketchUp, or as a watertight STL that goes straight to the slicer for a physical site model.
>
> Print your site → https://topoluma.com

Hashtags: #3dprinting #architecturemodel #terrain #rhino3d #blender #architecturestudent

---

**06. Sections** · `post-06` (section line A–A′ and profile) · Instagram, LinkedIn, YouTube Shorts
> Cut a section in two clicks.
>
> Draw a line across the site and TOPOLUMA draws the terrain profile with buildings along the cut. Export it as DXF, PDF, SVG or CSV and drop it into your section drawings.
>
> → https://topoluma.com

Hashtags: #architecture #sections #sitedesign #architecturestudent #cad #topography

---

**07. Site analysis** · `post-07` (figure‑ground and sun path) · LinkedIn, Instagram
> Site diagrams, drawn from data.
>
> Figure‑ground, building heights, land use, walking distance, noise, sun, shadow and wind diagrams for your site, with legends and scale bars, ready for a presentation board.
>
> Build your analysis board → https://topoluma.com

Hashtags: #siteanalysis #urbandesign #architecture #architecturediagram #architecturestudent

---

**08. Sun and shadow** · `post-08` (sun path diagram) · Instagram, Pinterest
> Sun path and shadow studies for the real location of your plot.
>
> Pick the dates and the time of day. TOPOLUMA draws sun paths and shadows from the site's latitude, with buildings and trees, and exports the sheet as PDF.
>
> → https://topoluma.com

Hashtags: #sunpath #shadowstudy #sustainabledesign #architecture #siteanalysis

---

**09. Imagery comparison** · `post-09` (swipe between two sources) · Instagram, X, LinkedIn
> Compare imagery side by side.
>
> Swipe between imagery sources over the same site, or view them side by side, to check what changed and which picture is clearer before you start drawing.
>
> → https://topoluma.com

Hashtags: #satelliteimagery #mapping #gis #siteanalysis #architecture

---

**10. CAD export** · `post-10` (DXF layer list) · LinkedIn, X, Instagram
> DXF on named layers, ready for CAD.
>
> Contours, buildings, roads, water, vegetation and trees each arrive on their own layer, so the drawing is easy to style and clean up. Opens in AutoCAD, BricsCAD, ArchiCAD, Revit, Vectorworks, Rhino and SketchUp Pro.
>
> → https://topoluma.com

Hashtags: #autocad #dxf #cad #archicad #revit #bim

---

**11. Eight formats** · `post-11` (format tiles) · LinkedIn, Instagram, X
> Eight formats. One ZIP.
>
> DXF 2D, DXF 3D, PDF, SVG, STL, OBJ, IFC and GeoJSON, with the coordinates and data sources documented in a README. Or keep the export in your account's saved files.
>
> → https://topoluma.com

Hashtags: #bim #ifc #cad #gis #3dprinting #architecture

---

**12. For architects** · `post-12` (contours, context and a plot outline) · Instagram, LinkedIn, Pinterest
> A site base before the first sketch.
>
> Context buildings, terrain and a plot outline in metres, at true scale, in minutes. Draw the proposal in TOPOLUMA's site plan editor, or take everything into your own CAD.
>
> Start your next site → https://topoluma.com

Hashtags: #architecture #architect #sitedesign #architecturestudent #siteplan

---

**13. For engineers and surveyors** · `post-13` (UTM grid and crosshair) · LinkedIn, X
> Georeferenced in UTM, or a clean local origin.
>
> Export in the UTM zone of the site (WGS 84) for survey and GIS work, or with a local origin for modelling. IFC files carry their map conversion, so the model lands in the right place.
>
> → https://topoluma.com

Hashtags: #surveying #civilengineering #gis #ifc #bim

---

**14. For developers** · `post-14` (plot, contours and walking rings) · LinkedIn, Facebook
> Screen a plot before you commit.
>
> Terrain, surrounding buildings, heights and walking distance at a glance, so the first conversation about a site starts from real context instead of a blank map.
>
> → https://topoluma.com

Hashtags: #realestatedevelopment #propertydevelopment #urbanplanning #siteanalysis

---

**15. Get started** · `post-15` (four steps) · all platforms
> From a place name to CAD in four steps:
> 1. Pick the site
> 2. Tune the layers
> 3. Cut and analyse
> 4. Export
>
> No install. TOPOLUMA is free while in beta → https://topoluma.com

Hashtags: #architecture #cad #siteanalysis #topography #architecturestudent

---

**Video ideas** (TikTok, Reels, Shorts, 1080×1920, 20–45 s, screen recording of the studio with captions): "Any address → contours in 30 s", "Section in two clicks", "Site model for the 3D printer", "DXF layers in AutoCAD". End every clip on `stories/story-cta-1080x1920.png`.

---

## 7. Adding the links to the website

**Edit this one file:** `src/lib/social.ts`, the `SOCIAL_PROFILES` list.

```ts
{ id: "instagram", label: "Instagram", url: "", hosts: ["instagram.com"], blurb: "…" },
//                                       ↑ paste the real profile URL here, e.g. "https://www.instagram.com/topoluma/"
```

- Leave `url: ""` for any account that doesn't exist yet. Empty entries are never shown.
- A URL is used only if it is `https://` on the platform's own domain (for example `instagram.com`, `x.com` / `twitter.com`). Anything else is ignored, and `tests/unit/social.test.ts` fails, which catches typos.
- The order of the list is the display order. `blurb` is the line shown under each platform on the homepage.

**What reads this list:**
1. **Footer:** icon row under the logo (`src/components/site/footer.tsx` → `SocialLinks`).
2. **Homepage:** the "Follow TOPOLUMA" section above the final call to action (`src/app/(site)/page.tsx` → `SocialSection`). It appears only when at least one profile is set.
3. **Structured data:** `sameAs` in the Organization JSON‑LD (`src/lib/seo.ts`), which helps search engines connect the profiles to the site.

All links open in a new tab with `rel="noopener noreferrer"` and an accessible label, for example "TOPOLUMA on Instagram (opens in a new tab)".

**After editing:** run `npm run check`, commit, and deploy (deploying only with your approval, as usual).

---

## 8. Setting up each account (manual steps)

Create the accounts yourself; nobody else should hold the passwords. Use a shared brand mailbox if you can (for example a forwarding address on topoluma.com; that needs a DNS change, so do it separately). Turn on two‑factor authentication everywhere.

1. **Instagram:** create the account with username `topoluma`. Settings → Account type → switch to **Professional → Business**, category Software. Edit profile: name, bio (§3), link, and profile image `profile-images/dark/instagram-profile-1080.png`. Post `post-01`, `post-02` and `post-03` first so the grid isn't empty.
2. **Facebook Page:** from your personal Facebook account choose **Pages → Create new Page**, name TOPOLUMA, category Software, bio from §3. Upload `facebook-profile-720.png` and `banners/facebook-cover-1640x624.png`. Set the username to `topoluma` if offered, add the website, and the button "Learn more".
3. **LinkedIn:** **For Business → Create a Company Page → Company**. Name TOPOLUMA, URL `topoluma`, website, industry Software Development, size and type, logo `linkedin-logo-400.png`, tagline. Then add the cover `banners/linkedin-cover-1128x191@2x.png` and the About text.
4. **X:** sign up, choose the handle `topoluma`. Profile: `x-profile-400.png`, header `banners/x-header-1500x500.png`, bio, website. Pin post 01 (landscape version).
5. **YouTube:** in YouTube, choose **Create a channel** with name TOPOLUMA and handle `@topoluma`. Customisation → Branding: picture `youtube-profile-800.png`, banner `banners/youtube-banner-2560x1440.png`. Basic info: description and link. Use the thumbnails in `thumbnails/` (edit the template SVG for new videos).
6. **TikTok:** sign up and pick the username (see §2: `@topoluma` is taken). Switch to a **Business account** (Settings → Account), set the profile photo `tiktok-profile-720.png`, name and bio.
7. **Pinterest:** create a **business account** with username `topoluma`. Profile image, cover `banners/pinterest-cover-1600x900.png`, about text, website. Create the boards in §3 and upload the 15 pins from `posts/pinterest/`, each linking to https://topoluma.com.
8. **Back on the website:** paste each new profile URL into `src/lib/social.ts` (§7), run the checks, and ask for a deploy.

---

## 9. Regenerating or editing the assets
- **Quick edit:** open the SVG in Figma, Illustrator or Inkscape (Geist installed) and export PNG at the size in the file name.
- **Systematic change** (copy, colours, a new post): edit `scripts/brand/social-assets.ts` (the `POSTS` list holds the 15 posts) and run `npx tsx scripts/brand/social-assets.ts`. Then run `npx vitest run tests/unit/social.test.ts`, which checks every PNG against `manifest.json`.
