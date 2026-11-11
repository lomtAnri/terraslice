import { canvasJpeg, canvasPng, slug } from "@/lib/client/paper";
import type { LngLat } from "@/lib/geo/types";
import type { Box, Plan } from "@/lib/plan/model";
import { maxRasterDpi, mmPerMetre, sheetContent, sheetGeometry, type SheetGeometry } from "@/lib/plan/sheet";
import { drawPresentation, type PresentExtras, type PresentScene, type UnderlayGroup, type UnderText } from "./render";
import { applyOmit, chromeLayer, drawingLayers, paintCanvas, toPdf, toSvg, type AssetLookup, type SheetText, type VDoc, type VLayer } from "./vector";

/**
 * The site plan on a sheet. The drawing view is vector in PDF and SVG (paths in true millimetres,
 * selectable text); PNG and JPEG paint the same vector content at the chosen dpi. The presentation
 * view is an image by nature (textures, shadows) at the chosen dpi, with the frame, title strip,
 * scale bar and north arrow kept as vector in PDF and SVG.
 */

export interface SheetInput {
  plan: Plan;
  groups: UnderlayGroup[];
  texts: UnderText[];
  scene: PresentScene | null;
  extras: PresentExtras;
  /** the underlay's frame (parcel or area), used when the plan is empty */
  fit: Box | null;
  title: string;
  site: string;
  /** coordinate note for the title strip */
  crs: string;
  /** OpenStreetMap layers are on the sheet */
  osm: boolean;
  /** pictures placed in the plan */
  assets?: AssetLookup;
  /** where the plan's origin is on the map (DXF in UTM), or null */
  origin?: LngLat | null;
}

export interface SheetFile {
  name: string;
  mime: string;
  data: Uint8Array;
  scale: number;
  /** dpi of raster content, or null when the file is entirely vector */
  dpi: number | null;
  /** the dpi asked for was more than the browser can draw at this size */
  dpiCapped: boolean;
  fits: boolean;
  /** DXF: the coordinate system of the file */
  crs?: string;
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}

/** The presentation inside the frame, as pixels at `dpi`. */
function presentationRaster(g: SheetGeometry, dpi: number, plan: Plan, scene: PresentScene | null, extras: PresentExtras) {
  const pxmm = dpi / 25.4;
  const c = canvas(g.frame.w * pxmm, g.frame.h * pxmm);
  const view = { cx: g.center[0], cy: g.center[1], s: mmPerMetre(g.scale) * pxmm, W: c.width, H: c.height };
  drawPresentation(c.getContext("2d")!, view, 1, plan, scene, extras);
  return c;
}

export async function renderPlanSheet(inp: SheetInput): Promise<SheetFile> {
  const o = inp.plan.sheet;
  const f = applyOmit(o, inp.plan, inp.groups, inp.texts, inp.scene, inp.extras);
  const g = sheetGeometry(o, sheetContent(inp.plan, inp.fit));
  const presentation = inp.plan.style.view === "presentation";
  const base = `${slug(inp.title || "site")}_site-plan`;
  const text: SheetText = { title: inp.title || "Site plan", site: inp.site, crs: inp.crs, number: o.number, date: new Date().toISOString().slice(0, 10), osm: inp.osm, vector: !presentation };
  const done = (name: string, mime: string, data: Uint8Array, dpi: number | null, dpiCapped: boolean): SheetFile => ({ name, mime, data, scale: g.scale, dpi, dpiCapped, fits: g.fits });

  if (o.format === "dxf") {
    // the drawing itself in real-world metres, not a sheet
    const { planToDxf } = await import("./plan-dxf");
    const d = planToDxf(f.plan, f.groups, f.texts, inp.origin ?? null, text.title);
    return { ...done(`${base}.dxf`, "application/dxf", d.data, null, false), scale: 1, fits: true, crs: d.crs };
  }

  if (o.format === "pdf" || o.format === "svg") {
    const layers: VLayer[] = [];
    let dpi: number | null = null, capped = false;
    if (presentation) {
      const max = maxRasterDpi(g.frame.w, g.frame.h);
      dpi = Math.min(o.dpi, max); capped = o.dpi > max;
      const c = presentationRaster(g, dpi, f.plan, f.scene, f.extras);
      const jpg = await canvasJpeg(c, o.format === "pdf" ? 0.92 : o.jpegQuality);
      layers.push({ id: "presentation", name: "Presentation (image)", items: [{ t: "image", x: g.frame.x, y: g.frame.y, w: g.frame.w, h: g.frame.h, data: jpg, mime: "image/jpeg" }] });
    } else layers.push(...drawingLayers(g, f.plan, f.groups, f.texts, inp.assets));
    layers.push(chromeLayer(g, text));
    const doc: VDoc = { W: g.W, H: g.H, title: `${text.title} - site plan`, background: "#ffffff", layers };
    if (o.format === "pdf") return done(`${base}.pdf`, "application/pdf", await toPdf(doc), dpi, capped);
    return done(`${base}.svg`, "image/svg+xml", new TextEncoder().encode(toSvg(doc)), dpi, capped);
  }

  // PNG and JPEG: the whole page as pixels
  const max = maxRasterDpi(g.W, g.H);
  const dpi = Math.min(o.dpi, max);
  const pxmm = dpi / 25.4;
  const page = canvas(g.W * pxmm, g.H * pxmm);
  const pg = page.getContext("2d")!;
  const transparent = o.format === "png" && o.transparent;
  if (!transparent) { pg.fillStyle = "#ffffff"; pg.fillRect(0, 0, page.width, page.height); }
  if (presentation) pg.drawImage(presentationRaster(g, dpi, f.plan, f.scene, f.extras), Math.round(g.frame.x * pxmm), Math.round(g.frame.y * pxmm));
  const vector: VDoc = { W: g.W, H: g.H, title: text.title, background: null, layers: [...(presentation ? [] : drawingLayers(g, f.plan, f.groups, f.texts, inp.assets)), chromeLayer(g, text)] };
  paintCanvas(pg, vector, pxmm);
  if (o.format === "png") return done(`${base}.png`, "image/png", await canvasPng(page), dpi, o.dpi > max);
  return done(`${base}.jpg`, "image/jpeg", await canvasJpeg(page, o.jpegQuality), dpi, o.dpi > max);
}
