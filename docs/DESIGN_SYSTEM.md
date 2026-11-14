# TOPOLUMA — brand and design system

TOPOLUMA is the product name (formerly Terraslice). Technical identifiers keep the old name so
nothing breaks: the npm package, database, buckets, environment variables, the `terraslice:draft`
localStorage key, the `terraslice` IndexedDB and the `terraslice:projects-changed` event.

## Identity

- **Mark** (`src/lib/brand.ts`, `LogoMark` in `src/components/site/logo.tsx`): a rounded graphite
  tile with three contour lines of a hill whose spur runs off the lower-left edge; the summit is lit
  in terrain green — "topo" + "luma". The lines were traced from a synthetic terrain with the
  studio's own contour engine, so it reads as real topography, not an icon. One geometry is used for
  the header, favicon (`src/app/icon.svg`), app icon (`apple-icon.tsx`), manifest, Open Graph image,
  the loading state (`BrandLoader`, animated contour tracing) and the PDF title block (`Sheet.mark`).
- **Wordmark**: `TOPOLUMA` in Geist Sans semibold, capitals, tracking `0.18em` (`--tracking-brand`),
  like the title of a survey sheet.
- In the UI the tile follows the theme (graphite on light, warm white on dark).

## Colour tokens (`src/app/globals.css`)

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | #f5f4ef | #0e1011 | page background (warm white / deep charcoal) |
| `surface` / `-2` / `-3` | #fcfbf8 / #efede7 / #e4e1d9 | #151819 / #1c2022 / #262b2d | cards, panels, hover, tracks |
| `fg` | #1a1c1e | #ecebe6 | text and the **primary button** (ink) |
| `muted` / `subtle` | #5a5f63 / #898d8f | #a3a8a6 / #6e7472 | secondary text, labels |
| `border` / `border-strong` | #e2dfd7 / #ccc8be | #24292b / #353b3d | hairlines, inputs |
| `accent` | #3d6b4f | #86ad8f | terrain green: selected, active, focus, progress |
| `contour` | #a7845a | #c3a274 | terrain linework only |
| success / warning / danger | | | status, each with a `-soft` background |
| **survey signal** #e5532a | | | on-map interaction only: area, parcel, section lines, handles. Kept orange-red so it stays visible over green parks and satellite imagery. |

No gradients beyond faint masks, no neon, no glass except a light blur on floating map controls.

## Type

Geist Sans for UI, Geist Mono for coordinates, sizes, figures and labels.
Scale (px): 11 · 12 · 13 · 14 · 16 · 18 · 22 · 28 · 36 · 48 · 60 (hero up to 68).
Headings use negative tracking (−0.02 to −0.035em). `eyebrow` utility: mono, 11 px, uppercase,
0.12em tracking — section eyebrows, table heads, stat labels.

## Spacing, radius, shadow

- 4 px base grid (Tailwind spacing). Panels 16 px padding, cards 16–24 px, page sections 96 px.
- Radii: controls 7 px (`rounded-lg`), menus/badges 5 px, cards 10–12 px (`rounded-xl/2xl`), large
  CTA 16 px. No pill shapes except status chips and avatars.
- Shadows: `shadow-soft` (hairline lift) for resting cards, `shadow-float` for menus, dialogs, map
  overlays and hovered cards.

## Components (`src/components/ui`)

- `Button` — `primary` (ink), `secondary` (green), `outline`, `ghost`, `subtle`, `danger`; sizes
  xs 28 · sm 32 · md 36 · lg 44 px. States: hover, active (1 px press), focus ring, disabled 45 %,
  loading (spinner, `aria-busy`).
- `Input`, `Select`, `Textarea`, `Field`, `Switch`, `Segmented` — 36 px, hairline border, green
  focus ring (3 px, 20 %), red when `aria-invalid`.
- `Dialog` (native `<dialog>`, footer bar), `Menu`/`MenuItem`, `Toast` (coloured edge per kind),
  `Spinner`/`Skeleton`.
- `Card`, `SectionHeader`, `Badge`, `EmptyState` (contour motif), `table` classes, `Tip` (CSS
  tooltip) in `card.tsx`.
- Studio kit (`src/components/studio/ui.tsx`): `PanelSection`, `Row`, `Stat`, `smallInput`,
  `smallSelect`.

## Layout patterns

- **Studio**: 48 px app bar (mark, breadcrumb, project name, save state chip, actions); on desktop a
  64 px tool rail plus a 340 px panel with a header (tool name, step n/8) and the generate bar; the
  map takes the rest. Map controls are two compact floating groups top-left; progress is a thin
  card with a bar. On phones the tabs sit above the panel, which collapses.
- **Dashboard**: overview strip (projects, saved-file storage, exports), project cards with a
  generated terrain thumbnail, Saved files and Export history tables.
- **Auth**: form on warm white, a dark contour panel on large screens.

## Breakpoints

Tailwind defaults: `sm` 640, `md` 768 (studio switches to rail + panel), `lg` 1024, `xl` 1280.
