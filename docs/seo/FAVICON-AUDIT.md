# TOPOLUMA — favicon audit (Google Search)

Date: 16 November 2026, 17:25–18:20 (Tbilisi). Site: https://topoluma.com/
Status: **changes made locally and tested; not committed, not pushed, not deployed.** Deployment waits for the owner's approval.

---

## 1. Original problem

Google Search shows the default globe instead of the TOPOLUMA icon next to topoluma.com. Checked again on 16 Nov at about 17:45 on google.com (English, United States): the result for "topoluma" still shows the globe. The page title in the same result is already the new one ("TOPOLUMA — Contour lines, 3D terrain and site analysis for …"), so Google has recrawled the home page, but not yet updated the icon.

## 2. Audit findings (production, before any change)

### Brand assets
- The official mark (dark rounded tile, light contour lines, green summit) is defined once in `src/lib/brand.ts`. The brand kit generator, `scripts/brand/social-assets.ts`, renders the official favicons from it into `public/brand/social/logos/favicon/`: 16, 32, 48, 180, 192 and 512 px PNG, ICO and SVG.
- The icons served by the site were byte-identical to that kit: `favicon.ico`, `icon.svg` and `icon1.png` (192 px).

### Production home page `<head>` (live HTML, and Google's own crawled copy)

```html
<link rel="icon" href="/favicon.ico?favicon.3d-45hc580h_h.ico" sizes="48x48" type="image/x-icon"/>
<link rel="icon" href="/icon.svg?icon.3-j-_sqj2a54q.svg" sizes="any" type="image/svg+xml"/>
<link rel="icon" href="/icon1.png?icon1.0p38af51r5idx.png" sizes="192x192" type="image/png"/>
<link rel="apple-touch-icon" href="/apple-icon?76e9ac8eddfb7de3" type="image/png" sizes="180x180"/>
```

Search Console → URL Inspection → View crawled page shows exactly these four tags in the HTML Google crawled on **16 Nov 2026, 11:50**.

### Production favicon URLs

| URL | HTTP | Type | Size | Pixels |
|---|---|---|---|---|
| /favicon.ico | 200 | image/vnd.microsoft.icon | 15,086 B | 16, 32, 48 (3 images) |
| /icon.svg | 200 | image/svg+xml | 1,590 B | vector (32 viewBox) |
| /icon1.png | 200 | image/png | 11,609 B | 192×192 |
| /apple-icon | 200 | image/png | 9,856 B | 180×180 |

None of them redirects, and none sends `X-Robots-Tag`. The home page returns 200 with `index, follow`.

### robots.txt
`Allow: /`; disallows only `/api/`, `/dashboard`, `/account`, `/billing`, `/studio/`, `/reset-password`, `/verify-email` and `/confirm-email`. No rule matches any icon file, and there is no separate group for Googlebot-Image. **Googlebot and Googlebot-Image can fetch the home page and every icon.**

### Vercel and the domain
- The icons are served from topoluma.com itself, with no authentication. There is no middleware in the project.
- www redirects to the apex with a 308. The favicon is declared on the apex home page, which Google indexes.

### What Google currently has stored
- **Google's favicon service** (`google.com/s2/favicons?domain=topoluma.com`, which redirects to `t3.gstatic.com/faviconV2`) answers **HTTP 404** and returns its 16×16 default globe. Google has no favicon stored for topoluma.com yet.
- **Search Console:** the home page is indexed ("URL is on Google"). Last crawl: 16 Nov, 11:50, as Googlebot smartphone. The canonical is `https://topoluma.com/`, as declared.

## 3. Root cause

1. **Main cause: Google has not processed a favicon for this new domain yet.** The favicon tags have been on the home page since the release of 15 November, and Google crawled them on 16 Nov at 11:50. Google fetches and processes favicons separately from the page, and states that this can take several days to several weeks. Its favicon service still has no entry (404). Nothing on the site blocks it.
2. **Contributing risk 1: an unsupported format declared as the "any size" icon.** Google Search lists BMP, GIF, ICO, PNG, JPEG, PPM and TIFF as supported favicon formats; **SVG is not among them**. The site declared the SVG with `sizes="any"`, next to the ICO and PNG. Google does not document which declared icon it picks.
3. **Contributing risk 2: favicon URLs carried a build-generated query string.** The query string was not derived from the file content alone: identical files got `favicon.2-nv41gipajsj.ico` in a local build and `favicon.3d-45hc580h_h.ico` on Vercel. Google asks for a stable favicon URL. Whether the string changes between Vercel deploys could not be confirmed, so this is a risk rather than a proven cause.
4. Not a cause: format (ICO and PNG are supported), shape (square), size (48 px ICO and 192 px PNG), rel value (`icon`), crawl rules, HTTP status, redirects, or the home page's indexing.

## 4. Changes made (local only)

The brand identity is unchanged. Every new file is the official mark: either byte-identical to the brand kit, or rendered by the brand kit's own pipeline (`markSvg()` → sharp).

| File | Change |
|---|---|
| `public/favicon.ico` | Moved from `src/app/favicon.ico`, same bytes (16, 32, 48 px) |
| `public/favicon.svg` | Same SVG as the brand kit `favicon.svg` |
| `public/favicon-48x48.png` | **New**, 48×48. Byte-identical to the brand kit's `favicon-48.png` |
| `public/favicon-96x96.png` | **New**, 96×96, rendered with the same pipeline (that pipeline reproduces the kit's 48 px file byte for byte) |
| `public/apple-touch-icon.png` | **New** static file, 180×180, identical image to the previous `/apple-icon` (full-bleed tile, as iOS expects) |
| `public/icon1.png`, `public/icon.svg` | Moved from `src/app/`, same bytes, so the old URLs and the Organization logo (`/icon1.png`) keep working |
| `src/app/favicon.ico`, `src/app/icon.svg`, `src/app/icon1.png`, `src/app/apple-icon.tsx` | Removed (they generated the hashed tags) |
| `src/app/apple-icon/route.ts` | **New**: permanent redirect (308) from the old `/apple-icon` to `/apple-touch-icon.png` |
| `src/app/layout.tsx` | `metadata.icons`: one explicit set of stable URLs, with supported formats first |
| `src/app/manifest.ts` | Icon list points to the new files |
| `tests/e2e/site.spec.ts` | Favicon test rewritten: every icon is 200 with the right type, the exact six tags are present, no leftover hashed tags, and the old `/apple-icon` redirects |
| `tests/unit/favicon.test.ts` | **New**: square PNG sizes, ICO holds 16, 32 and 48, the files match the brand kit |

New `<head>` (rendered by the production build):

```html
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" type="image/x-icon"/>
<link rel="icon" href="/favicon-48x48.png" sizes="48x48" type="image/png"/>
<link rel="icon" href="/favicon-96x96.png" sizes="96x96" type="image/png"/>
<link rel="icon" href="/icon1.png" sizes="192x192" type="image/png"/>
<link rel="icon" href="/favicon.svg" type="image/svg+xml"/>
<link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" type="image/png"/>
```

## 5. Favicon URLs after the change (local production build)

| URL | HTTP | Type | Bytes | Pixels |
|---|---|---|---|---|
| /favicon.ico | 200 | image/x-icon | 15,086 | 16, 32, 48 |
| /favicon-48x48.png | 200 | image/png | 2,857 | 48×48 |
| /favicon-96x96.png | 200 | image/png | 5,605 | 96×96 |
| /icon1.png | 200 | image/png | 11,609 | 192×192 |
| /favicon.svg | 200 | image/svg+xml | 1,590 | vector, renders 32×32 |
| /apple-touch-icon.png | 200 | image/png | 9,856 | 180×180 |
| /icon.svg (legacy) | 200 | image/svg+xml | 1,590 | vector |
| /apple-icon (legacy) | 308 → /apple-touch-icon.png | — | — | — |
| /manifest.webmanifest | 200 | application/manifest+json | 567 | — |

## 6. Google compatibility (against Google's favicon documentation)

| Requirement | Result |
|---|---|
| Home page crawlable and indexed | ✅ "URL is on Google", crawled 16 Nov 11:50, no robots block |
| Favicon crawlable by Googlebot-Image | ✅ No robots.txt rule matches; 200 without authentication; no X-Robots-Tag |
| Square, at least 8×8, preferably larger than 48×48 | ✅ 48, 96 and 192 px PNG, and an ICO up to 48 |
| Supported format | ✅ ICO and PNG declared first. The SVG is still declared for browsers, but no longer as the only "any size" candidate |
| `rel="icon"` on the home page | ✅ Five `icon` tags and one `apple-touch-icon` tag in the server-rendered `<head>` |
| Stable URL | ✅ Plain file URLs, no build-generated query strings |
| No broken redirects | ✅ Icons are served directly; the only redirect is the legacy `/apple-icon` (308) |
| No conflicting declarations | ✅ One set of six tags, checked by a test |
| Brand representative | ✅ Official mark only. At 16 px the tile and the green summit stay recognisable. On a dark results page the tile edge is low-contrast, but the light contour lines remain visible |

Google does not guarantee that a favicon will be shown even when every guideline is met.

## 7. Build and test results

| Check | Result |
|---|---|
| `next build` (production) | ✅ Success |
| `tsc --noEmit` | ✅ 0 errors |
| ESLint | ✅ 0 errors (2 warnings, only in the git-ignored `.scratch/`) |
| Unit tests | ✅ **289 passed**, 3 skipped (286 before, plus 3 favicon tests) |
| E2E, full suite (desktop and mobile projects) | ✅ **90 passed**, 4 skipped, 0 failed (14.6 min) |
| Every declared icon decoded by a real browser engine: desktop, iPhone 13 and Pixel 7 profiles | ✅ All six decoded at the declared sizes. The "iPhone" profile is Chromium with an iPhone viewport and user agent, not Safari |
| Browser tab appearance | ⚠️ Not visible in headless tests. To check visually after deploy: the tab icon on desktop Chrome and on a phone |
| Existing functionality | ✅ Full e2e suite passes. The Organization logo `/icon1.png`, `/icon.svg` and the manifest still work |

## 8. After approval: deploy and confirm

1. Deploy (needs the owner's explicit approval).
2. On production, confirm that the six URLs return 200 and that the `<head>` matches section 4.
3. In Search Console, request indexing of `https://topoluma.com/` once (owner's authorization). Google suggests this to speed up a favicon refresh.
4. Then wait: Google says several days to several weeks. Check `https://www.google.com/s2/favicons?domain=topoluma.com&sz=64` (today: 404 and globe) and the search result. Keep the favicon URLs unchanged from now on.
