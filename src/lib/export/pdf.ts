import { BRAND } from "../brand";
import { PDFDocument, type PDFPage, rgb, degrees, LineCapStyle } from "pdf-lib";
import type { Scene } from "../geo/scene";
import { orient } from "../geo/clip";
import { drawScene, layoutSheet, scaleBarMetres, type Drawing, type SheetLayout, type SheetOptions } from "./drawing";
import { drawRuns, embedFonts, latin1, textWidth, type PdfFonts } from "./fonts";
import { ATTRIBUTION, STYLE } from "./style";

export const MM = 72 / 25.4;

export function hexColor(hex: string) {
  const v = parseInt(hex.slice(1), 16);
  return rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}

/** Latin-1 only, for PDF metadata and the fallback fonts. Page text uses `Sheet.text`, which embeds Unicode fonts. */
export const pdfSafe = latin1;

/** A title for the page: kept as typed when Unicode fonts are embedded, otherwise a fallback if most of it cannot be shown. */
export function safeTitle(s: string, fallback: string, unicode = false): string {
  if (unicode) return s.trim() || fallback;
  const t = pdfSafe(s).trim();
  const q = (t.match(/\?/g) || []).length;
  return !t || q > t.length / 3 ? fallback : t;
}

export class Sheet {
  readonly page: PDFPage;
  constructor(page: PDFPage, readonly H: number, readonly fonts: PdfFonts) { this.page = page; }

  /** Draw an SVG-style path given in sheet millimetres (y down). */
  path(d: string, o: { stroke?: string; width?: number; fill?: string; dash?: number[] }) {
    if (!d) return;
    this.page.drawSvgPath(d, {
      x: 0, y: this.H, scale: MM,
      color: o.fill ? hexColor(o.fill) : undefined,
      borderColor: o.stroke && o.width ? hexColor(o.stroke) : undefined,
      borderWidth: o.stroke && o.width ? o.width : 0,
      borderDashArray: o.dash,
      borderLineCap: LineCapStyle.Round,
    });
  }

  /** The TOPOLUMA mark, `size` mm square, top-left corner at (x, y) in sheet mm. */
  mark(x: number, y: number, size: number) {
    const k = size / 32, at = { x: x * MM, y: this.H - y * MM, scale: k * MM };
    const r = BRAND.tileRadius;
    this.page.drawSvgPath(`M${r} 0H${32 - r}A${r} ${r} 0 0 1 32 ${r}V${32 - r}A${r} ${r} 0 0 1 ${32 - r} 32H${r}A${r} ${r} 0 0 1 0 ${32 - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`, { ...at, color: hexColor(BRAND.colors.graphite) });
    // the outer line runs off the tile and needs clipping, which a PDF path cannot do here: draw the inner two
    for (const d of BRAND.contours.slice(1)) this.page.drawSvgPath(d, { ...at, borderColor: hexColor(BRAND.colors.paper), borderWidth: BRAND.strokeWidth * k * MM });
    this.page.drawSvgPath(BRAND.summit, { ...at, color: hexColor(BRAND.colors.green) });
  }

  rect(x: number, y: number, w: number, h: number, o: { stroke?: string; width?: number; fill?: string }) {
    this.page.drawRectangle({
      x: x * MM, y: this.H - (y + h) * MM, width: w * MM, height: h * MM,
      color: o.fill ? hexColor(o.fill) : undefined,
      borderColor: o.stroke ? hexColor(o.stroke) : undefined,
      borderWidth: o.stroke ? (o.width ?? 0.25) * MM : 0,
    });
  }

  line(x1: number, y1: number, x2: number, y2: number, width = 0.25, color = "#1d1f23") {
    this.page.drawLine({ start: { x: x1 * MM, y: this.H - y1 * MM }, end: { x: x2 * MM, y: this.H - y2 * MM }, thickness: width * MM, color: hexColor(color), lineCap: LineCapStyle.Butt });
  }

  /** Text in sheet mm (y down); anchor left/center/right on the baseline, or vertically centred with `middle`. */
  text(s: string, x: number, y: number, o: { size: number; bold?: boolean; color?: string; align?: "left" | "center" | "right"; angle?: number; middle?: boolean; halo?: boolean }) {
    const t = s;
    const sizePt = o.size * MM;
    const w = textWidth(this.fonts, t, sizePt, o.bold) / MM;
    const ang = ((o.angle ?? 0) * Math.PI) / 180, c = Math.cos(ang), sn = Math.sin(ang);
    const dx = o.align === "center" ? -w / 2 : o.align === "right" ? -w : 0;
    const dy = o.middle ? -o.size * 0.35 : 0;
    // baseline origin in page millimetres (y up), text frame rotated counter-clockwise by `angle`
    const px = x + dx * c - dy * sn;
    const py = this.H / MM - y + dx * sn + dy * c;
    if (o.halo) {
      const pad = o.size * 0.18, a = -pad, b = -(o.size * 0.21 + pad);
      this.page.drawRectangle({
        x: (px + a * c - b * sn) * MM, y: (py + a * sn + b * c) * MM,
        width: (w + 2 * pad) * MM, height: (o.size * 0.93 + 2 * pad) * MM, rotate: degrees(o.angle ?? 0), color: rgb(1, 1, 1),
      });
    }
    drawRuns(this.page, this.fonts, t, { x: px * MM, y: py * MM, sizePt, color: o.color ?? "#1d1f23", angle: o.angle ?? 0, bold: o.bold });
  }
}

export async function newSheet(layout: SheetLayout) {
  const doc = await PDFDocument.create();
  doc.setProducer("TOPOLUMA");
  doc.setCreator("TOPOLUMA");
  const page = doc.addPage([layout.paperW * MM, layout.paperH * MM]);
  const fonts = await embedFonts(doc);
  return { doc, sheet: new Sheet(page, layout.paperH * MM, fonts) };
}

export function drawPlan(sheet: Sheet, d: Drawing) {
  for (const p of d.paths) {
    const s = STYLE[p.style];
    sheet.path(p.d, { stroke: s.stroke, width: s.width, fill: p.fill && "fill" in s ? s.fill : undefined, dash: "dash" in s ? s.dash : undefined });
  }
  for (const c of d.circles) {
    const s = STYLE.trees;
    sheet.page.drawCircle({ x: c.x * MM, y: sheet.H - c.y * MM, size: c.r * MM, color: hexColor(s.fill!), borderColor: hexColor(s.stroke), borderWidth: s.width * MM });
  }
  for (const t of d.texts) sheet.text(t.text, t.x, t.y, { size: t.size, color: STYLE.contourLabel.stroke, align: "center", middle: true, angle: t.angle, halo: true });
}

export function northArrow(sheet: Sheet, cx: number, cy: number, size: number) {
  const h = size / 2;
  sheet.path(`M${cx} ${cy - h}L${cx + h * 0.45} ${cy + h}L${cx} ${cy + h * 0.55}Z`, { fill: "#1d1f23", stroke: "#1d1f23", width: 0.2 });
  sheet.path(`M${cx} ${cy - h}L${cx - h * 0.45} ${cy + h}L${cx} ${cy + h * 0.55}Z`, { fill: "#ffffff", stroke: "#1d1f23", width: 0.2 });
  sheet.text("N", cx, cy - h - 1.5, { size: 3, bold: true, align: "center" });
}

export function scaleBar(sheet: Sheet, x: number, y: number, scale: number, maxMm: number) {
  const m = scaleBarMetres(scale, maxMm);
  const len = (m * 1000) / scale;
  const segs = 4;
  for (let i = 0; i < segs; i++) sheet.rect(x + (len / segs) * i, y, len / segs, 1.6, { fill: i % 2 ? "#ffffff" : "#1d1f23", stroke: "#1d1f23", width: 0.15 });
  sheet.text("0", x, y + 4.6, { size: 2.2, align: "center" });
  sheet.text(`${m >= 1000 ? `${m / 1000} km` : `${m} m`}`, x + len, y + 4.6, { size: 2.2, align: "center" });
}

export interface PlanMeta {
  title: string;
  subtitle: string;
  crs: string;
  details: string[];
  date: string;
}

export function titleBlock(sheet: Sheet, layout: SheetLayout, meta: PlanMeta, scaleLabel: string) {
  const t = layout.title!;
  sheet.rect(t.x, t.y, t.w, t.h, { stroke: "#1d1f23", width: 0.3 });
  const col1 = Math.min(150, t.w * 0.42);
  const col3 = 46;
  sheet.line(t.x + col1, t.y, t.x + col1, t.y + t.h, 0.2);
  sheet.line(t.x + t.w - col3, t.y, t.x + t.w - col3, t.y + t.h, 0.2);
  sheet.text(safeTitle(meta.title, "Site plan", sheet.fonts.unicode), t.x + 4, t.y + 8, { size: 5, bold: true });
  sheet.text(meta.subtitle, t.x + 4, t.y + 14, { size: 2.6, color: "#4a4f57" });
  sheet.text(meta.date, t.x + 4, t.y + 19, { size: 2.6, color: "#4a4f57" });
  sheet.text(ATTRIBUTION.length > 118 ? ATTRIBUTION.slice(0, 118) + "…" : ATTRIBUTION, t.x + 4, t.y + t.h - 7, { size: 1.7, color: "#6b7079" });
  sheet.mark(t.x + 4, t.y + t.h - 5.4, 2.8);
  sheet.text("TOPOLUMA", t.x + 7.6, t.y + t.h - 3.2, { size: 1.9, bold: true, color: "#1a1c1e" });
  let yy = t.y + 7;
  const mid = t.x + col1 + 4;
  sheet.text(scaleLabel, mid, yy, { size: 3.6, bold: true }); yy += 6;
  for (const line of [meta.crs, ...meta.details]) {
    for (const part of wrap(line, Math.max(30, Math.floor((t.w - col1 - col3 - 8) / 1.15)))) {
      if (yy > t.y + t.h - 2) break;
      sheet.text(part, mid, yy, { size: 2.3, color: "#30343a" }); yy += 3.4;
    }
  }
  northArrow(sheet, t.x + t.w - col3 + 10, t.y + t.h / 2 - 2, 14);
  scaleBar(sheet, t.x + t.w - col3 + 20, t.y + t.h / 2 - 4, layout.scale, col3 - 26);
}

export function wrap(s: string, max: number): string[] {
  const words = s.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

export async function sceneToPdf(scene: Scene, o: SheetOptions & { boundary: boolean; meta: PlanMeta }): Promise<{ bytes: Uint8Array; scale: number }> {
  const w = scene.bounds.maxX - scene.bounds.minX, h = scene.bounds.maxY - scene.bounds.minY;
  const layout = layoutSheet(w, h, { ...o, titleBlock: true });
  const { doc, sheet } = await newSheet(layout);
  const oriented: Scene = {
    ...scene,
    areas: scene.areas.map((a) => ({ ...a, rings: a.rings.map((r, k) => orient(r, k === 0)) })),
    buildings: scene.buildings.map((b) => ({ ...b, rings: b.rings.map((r, k) => orient(r, k === 0)) })),
  };
  const drawing = drawScene(oriented, layout, { boundary: o.boundary });
  sheet.rect(layout.frame.x, layout.frame.y, layout.frame.w, layout.frame.h, { stroke: "#1d1f23", width: 0.35 });
  drawPlan(sheet, drawing);
  titleBlock(sheet, layout, o.meta, `Scale 1:${layout.scale}  ·  ${o.paper}`);
  doc.setTitle(pdfSafe(o.meta.title));
  const bytes = await doc.save();
  return { bytes, scale: layout.scale };
}

