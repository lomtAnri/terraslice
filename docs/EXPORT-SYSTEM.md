# Terraslice — export system

Every file is generated in the browser (the Export tab in a Web Worker, the sheets on the main thread). Nothing is uploaded to make an export; the server only records the file name and size in the export history of signed-in users.

## 1. Export tab (site context)

| Format | Content | Units and coordinates | Validation in tests |
| --- | --- | --- | --- |
| DXF R12, 2D | Contours (minor, index, labels), buildings, roads by class, railways, waterways, water, vegetation, trees, boundary, on named layers (`CONTOUR_MINOR`, `CONTOUR_INDEX`, `BUILDINGS`, `ROADS_MAJOR`, …) | Metres. Local SW, local centre or UTM. Contours at their real elevation | Read back with ezdxf: layers, entity counts, closed polylines, no audit errors |
| DXF 3D | 3DFACE terrain, extruded buildings, bridges | Metres, same choice | ezdxf |
| PDF plan | Vector paths, title block, north arrow, scale bar, credits | True scale on A4–A0; scales 1:50 to 1:200,000 or fit | `pdfinfo` page size, `pdftotext` title and scale; Georgian and Cyrillic text checked with embedded fonts |
| SVG plan | Same drawing with one group per layer | Millimetres on paper | Parsed; layer groups present |
| STL | Watertight solid of terrain and buildings, base included | Millimetres for printing (chosen print width) | trimesh `is_watertight` |
| OBJ | Terrain, buildings, trees as named objects | Metres, Z-up or Y-up | trimesh |
| IFC 4 | `IfcSite`, triangulated terrain, extruded buildings, `IfcMapConversion` to UTM | Metres, georeferenced | Read back with web-ifc |
| GeoJSON | Every layer as features with properties | WGS 84 | Parsed; every layer present |
| Sections | DXF, PDF, SVG, CSV per section | Metres; horizontal scale and vertical exaggeration stated | ezdxf, `pdftotext`, CSV row count |

A chosen scale that does not fit the paper is never changed: the panel shows the drawing size, the space available and the largest scale that fits, and the download is refused until the user picks.

## 2. Site plan sheet (Plan tab)

Settings are saved with the project (`settings.plan.sheet`):

| Setting | Values | Default |
| --- | --- | --- |
| Paper | A4, A3, A2, A1, A0 | A3 |
| Orientation | Auto (from the drawing's shape), landscape, portrait | Landscape |
| Scale | Fit, 1:50, 1:100, 1:200, 1:250, 1:500, 1:1000, 1:2000, 1:2500, 1:5000, 1:10,000 | Fit |
| Format | PDF, SVG, PNG, JPEG | PDF |
| Quality (raster content only) | Draft 96, Standard 150, High 300, Ultra 600 dpi, or 72/96/150/200/300/450/600 dpi directly | 300 dpi |
| JPEG quality | 60–100 % | 90 % |
| Transparent background | PNG only | off |
| Drawing number | free text, up to 40 characters | empty |
| On the sheet | Surroundings (buildings; roads, paths and railways; water; parks and woods; trees around the site; contours; parcel; buildable area; imported files) and each visible plan layer | everything visible |

Defaults chosen for this release: A3, fit, PDF, 300 dpi. The brief asked for A1 at 1:200 by default; A1 at 1:200 frames 145 × 99 m, which suits a single building plot but not the 800 m study areas most projects start with, so the default stays "fit". The owner can change the defaults in `DEFAULT_PLAN.sheet` (`src/lib/plan/model.ts`).

### What is vector and what is raster

| View | PDF | SVG | PNG / JPEG |
| --- | --- | --- | --- |
| Drawing | **Fully vector**: paths with true line weights in mm, dashes, fills with opacity, even-odd holes, hatches clipped to their area, selectable text in embedded Noto Sans / Noto Sans Georgian. Resolution does not apply | **Fully vector**, one layer per category and plan layer (Inkscape/Illustrator layers) | The same vector content painted at the chosen dpi |
| Presentation | The presentation (textures, shadows, lit trees) is an image at the chosen dpi; the frame, title strip, scale bar and north arrow are vector | Same, image embedded | Image at the chosen dpi |

Increasing the dpi never changes vector content. The panel says which case applies before downloading.

### Scale accuracy

At 1:n one metre is 1000/n mm on paper (1:200 → 5 mm). The sheet geometry is computed in `src/lib/plan/sheet.ts` and tested: a 20 m rectangle at 1:200 is written 100.000 mm wide in the SVG and PDF.

If the drawing is larger than the frame at the chosen scale, the panel shows a warning with the drawing size and the frame size, and offers the scale that fits and the larger papers on which it fits. The scale is not changed silently; if the user downloads anyway, the edges outside the frame are cut and the download message says so.

### Resolution limits

A browser canvas holds about 16,384 pixels a side and, in practice, about 50 million pixels. A0 at 600 dpi would need 1.5 billion pixels, which no browser can draw. When the chosen dpi is above what the page (PNG/JPEG) or the frame (presentation in PDF/SVG) allows, the panel warns before downloading and the file is made at the highest possible dpi; the download message states the dpi used. The vector drawing view has no such limit.

### Title strip

Title (project name), site, scale and paper, date, drawing number, coordinate note ("Metres from 41.69380° N, 44.80150° E (WGS 84), north up"), OpenStreetMap credit when surroundings are shown, a four-segment scale bar and a north arrow.

## 3. Fonts in PDFs

All PDF writers (Export tab plan, sections, analysis sheets, insolation sheets and the site plan) embed subsets of Noto Sans (Latin, Greek, Cyrillic) and Noto Sans Georgian (SIL Open Font Licence 1.1, `public/fonts/OFL.txt`). Text is real text: it can be selected, searched and copied, including Georgian. If the font files cannot be loaded, the writers fall back to Helvetica and replace unsupported characters with `?`.

The font files were prepared with fontTools (subset, hinting removed) because pdf-lib loses glyphs when subsetting fonts that use the long glyph index; a unit test guards this.

## 4. Not done yet

- PDF optional content groups (layers inside the PDF). SVG has layers; the PDF is flat.
- DWG. DXF R12 opens in every CAD program.
- Dimension lines as CAD dimension entities.
- A DXF export of the site plan editor's drawing (the Export tab DXF covers the site context).
