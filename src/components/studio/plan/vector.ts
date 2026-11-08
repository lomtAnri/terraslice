import {
  PDFDocument, PDFOperator, PDFOperatorNames, appendBezierCurve, closePath, endPath, lineTo, moveTo, popGraphicsState, pushGraphicsState, rectangle,
  rgb, setDashPattern, type PDFName, setFillingRgbColor, setGraphicsState, setLineCap, setLineJoin, setLineWidth, setStrokingRgbColor, LineCapStyle, LineJoinStyle, type PDFPage,
} from "pdf-lib";
import { drawRuns, embedFonts, textWidth, type PdfFonts } from "@/lib/export/fonts";
import type { XY } from "@/lib/geo/types";
import { closed, parkingRow, type Plan, type PlanElement } from "@/lib/plan/model";
import { groupCategory, mmPerMetre, SURROUNDINGS, type SheetGeometry, type Surrounding } from "@/lib/plan/sheet";
import { MATERIAL_COLOR, PX_PER_MM, type PresentExtras, type PresentScene, type UnderlayGroup, type UnderText } from "./render";

/**
 * The site plan sheet as vector primitives in paper millimetres (y down), written three ways:
 * PDF (real paths and selectable text with embedded fonts), SVG (one group per layer), and onto a
 * canvas (for PNG and JPEG). Line weights are true millimetres on paper.
 */

export interface VStyle {
  fill?: string | null;
  fillOpacity?: number;
  stroke?: string | null;
  /** mm */
  width?: number;
  /** mm */
  dash?: number[];
  strokeOpacity?: number;
  evenOdd?: boolean;
  cap?: "round" | "butt";
}

export type VItem =
  | { t: "path"; d: string; s: VStyle; clip?: string }
  | { t: "text"; x: number; y: number; text: string; size: number; angle?: number; color?: string; opacity?: number; bold?: boolean; align?: "left" | "center" | "right" }
  | { t: "image"; x: number; y: number; w: number; h: number; data: Uint8Array; mime: "image/jpeg" | "image/png" };

export interface VLayer { id: string; name: string; clip?: { x: number; y: number; w: number; h: number }; items: VItem[] }
export interface VDoc { W: number; H: number; title: string; background: string | null; layers: VLayer[] }

// --- what can be left off -------------------------------------------------------------------------

/** The plan with omitted layers hidden, and the surroundings without omitted categories. */
export function applyOmit(o: { omit: string[] }, plan: Plan, groups: UnderlayGroup[], texts: UnderText[], scene: PresentScene | null, extras: PresentExtras) {
  const off = new Set(o.omit);
  const u = (c: Surrounding) => off.has(`u:${c}`);
  return {
    plan: { ...plan, layers: plan.layers.map((l) => (off.has(`l:${l.id}`) ? { ...l, visible: false } : l)) },
    groups: groups.filter((g) => !u(groupCategory(g.key))),
    texts: u("files") ? [] : texts,
    scene: scene && {
      areas: scene.areas.filter((a) => !(a.kind === "water" ? u("water") : u("vegetation"))),
      roads: u("roads") ? [] : scene.roads, paths: u("roads") ? [] : scene.paths, rails: u("roads") ? [] : scene.rails,
      rivers: u("water") ? [] : scene.rivers,
      buildings: u("buildings") ? [] : scene.buildings,
      trees: u("trees") ? [] : scene.trees,
    },
    extras: { parcel: u("parcel") ? null : extras.parcel, buildable: u("setbacks") ? [] : extras.buildable, files: u("files") ? [] : extras.files },
  };
}

// --- geometry helpers -----------------------------------------------------------------------------

const f3 = (v: number) => (Math.round(v * 1000) / 1000).toString();

export function ringsPath(rings: XY[][], close: boolean, T: (p: XY) => XY): string {
  let d = "";
  for (const r of rings) {
    if (r.length < 2) continue;
    r.forEach((p, i) => { const [x, y] = T(p); d += `${i ? "L" : "M"}${f3(x)} ${f3(y)}`; });
    if (close) d += "Z";
  }
  return d;
}

/** A circle as four Bézier arcs. */
export function circlePath(cx: number, cy: number, r: number): string {
  const k = 0.5522847498 * r;
  return `M${f3(cx + r)} ${f3(cy)}C${f3(cx + r)} ${f3(cy + k)} ${f3(cx + k)} ${f3(cy + r)} ${f3(cx)} ${f3(cy + r)}C${f3(cx - k)} ${f3(cy + r)} ${f3(cx - r)} ${f3(cy + k)} ${f3(cx - r)} ${f3(cy)}C${f3(cx - r)} ${f3(cy - k)} ${f3(cx - k)} ${f3(cy - r)} ${f3(cx)} ${f3(cy - r)}C${f3(cx + k)} ${f3(cy - r)} ${f3(cx + r)} ${f3(cy - k)} ${f3(cx + r)} ${f3(cy)}Z`;
}

const rectPath = (x: number, y: number, w: number, h: number) => `M${f3(x)} ${f3(y)}L${f3(x + w)} ${f3(y)}L${f3(x + w)} ${f3(y + h)}L${f3(x)} ${f3(y + h)}Z`;

/** Screen pixels (as used by the on-screen underlay) to paper millimetres. */
const pxMm = (px: number) => px / PX_PER_MM;

function dashMm(d: PlanElement["dash"], w: number): number[] | undefined {
  return d === "dash" ? [Math.max(1.8, w * 4), Math.max(1.2, w * 2.5)] : d === "dot" ? [0.01, Math.max(0.9, w * 2.4)] : undefined;
}

const TREE_FILL = (k: PlanElement["tree"]) => (k === "blossom" ? "#efc5d3" : k === "conifer" ? "#7fa57a" : "#a8c98f");

// --- building the sheet ---------------------------------------------------------------------------

export interface SheetText { title: string; site: string; crs: string; number: string; date: string; osm: boolean; vector: boolean }

/** Frame, title strip, scale bar and north arrow (the "chrome" around the drawing). */
export function chromeLayer(g: SheetGeometry, t: SheetText): VLayer {
  const { k, margin: M, frame, W } = g;
  const items: VItem[] = [];
  items.push({ t: "path", d: rectPath(frame.x, frame.y, frame.w, frame.h), s: { stroke: "#1d1f23", width: 0.35 } });
  const ty = frame.y + frame.h + 7 * k;
  items.push({ t: "text", x: M, y: ty + 2 * k, text: t.title || "Site plan", size: 5.2 * k, bold: true });
  const line2 = [t.site, `Scale 1:${g.scale.toLocaleString("en-US")} at ${g.paper}`, t.date, t.number && `Drawing ${t.number}`].filter(Boolean).join(" · ");
  items.push({ t: "text", x: M, y: ty + 8 * k, text: line2, size: 3 * k, color: "#5b6068" });
  const credits = [t.crs, t.osm ? "Surroundings © OpenStreetMap contributors (ODbL)" : "", "Terraslice"].filter(Boolean).join(" · ");
  items.push({ t: "text", x: M, y: ty + 12 * k, text: credits, size: 2.2 * k, color: "#8a8f96" });
  // scale bar: four segments, a round length about 60 mm (scaled) long
  const L = niceLength((60 * k * g.scale) / 1000);
  const bar = (L * 1000) / g.scale;
  const bx = W - M - bar - 26 * k, by = ty;
  for (let i = 0; i < 4; i++) items.push({ t: "path", d: rectPath(bx + (bar * i) / 4, by, bar / 4, 1.6 * k), s: { fill: i % 2 ? "#ffffff" : "#1d1f23" } });
  items.push({ t: "path", d: rectPath(bx, by, bar, 1.6 * k), s: { stroke: "#1d1f23", width: 0.2 } });
  items.push({ t: "text", x: bx, y: by + 5.4 * k, text: "0", size: 2.6 * k, align: "center" });
  items.push({ t: "text", x: bx + bar / 2, y: by + 5.4 * k, text: `${L / 2}`, size: 2.6 * k, align: "center" });
  items.push({ t: "text", x: bx + bar + 1.5 * k, y: by + 5.4 * k, text: `${L} m`, size: 2.6 * k });
  // north arrow
  const nx = W - M - 8 * k, ny = ty - 3.5 * k, nh = 10 * k;
  items.push({ t: "path", d: `M${f3(nx)} ${f3(ny)}L${f3(nx - nh * 0.22)} ${f3(ny + nh)}L${f3(nx)} ${f3(ny + nh * 0.78)}Z`, s: { fill: "#1d1f23" } });
  items.push({ t: "path", d: `M${f3(nx)} ${f3(ny)}L${f3(nx + nh * 0.22)} ${f3(ny + nh)}L${f3(nx)} ${f3(ny + nh * 0.78)}Z`, s: { fill: "#ffffff", stroke: "#1d1f23", width: 0.2 } });
  items.push({ t: "text", x: nx, y: ny - 1.2 * k, text: "N", size: 3 * k, bold: true, align: "center" });
  return { id: "sheet", name: "Sheet", items };
}

export function niceLength(max: number): number {
  const steps = [1, 2, 2.5, 5];
  let best = 1;
  for (let e = -1; e <= 6; e++) for (const s of steps) { const v = s * 10 ** e; if (v <= max) best = v; }
  return best;
}

/** The drawing view as vector layers: surroundings first, then the plan's layers bottom-up. */
export function drawingLayers(g: SheetGeometry, plan: Plan, groups: UnderlayGroup[], texts: UnderText[]): VLayer[] {
  const s = mmPerMetre(g.scale);
  const cx = g.frame.x + g.frame.w / 2, cy = g.frame.y + g.frame.h / 2;
  const T = ([x, y]: XY): XY => [cx + (x - g.center[0]) * s, cy - (y - g.center[1]) * s];
  const clip = g.frame;
  const out: VLayer[] = [];

  // surroundings, one layer per category in drawing order
  const byCat = new Map<string, VItem[]>();
  for (const u of groups) {
    if (!u.rings.length) continue;
    const cat = groupCategory(u.key);
    const items = byCat.get(cat) ?? [];
    byCat.set(cat, items);
    const d = ringsPath(u.rings, u.closed, T);
    if (!d) continue;
    const width = u.m != null ? u.m * s : pxMm(u.px ?? 1);
    items.push({ t: "path", d, s: { fill: u.fill && u.closed ? u.fill : null, evenOdd: true, stroke: u.stroke ?? null, width, dash: u.dash?.map(pxMm), cap: "round", fillOpacity: u.alpha, strokeOpacity: u.alpha } });
  }
  if (texts.length) {
    const items = byCat.get("files") ?? [];
    byCat.set("files", items);
    for (const t of texts) { const [x, y] = T(t.at); items.push({ t: "text", x, y, text: t.text, size: t.size * s, angle: t.angle, color: t.color, opacity: 0.75 }); }
  }
  const names = Object.fromEntries(SURROUNDINGS) as Record<string, string>;
  for (const [cat, items] of byCat) if (items.length) out.push({ id: `surroundings-${cat}`, name: `Surroundings: ${names[cat] ?? cat}`, clip, items });

  // the plan
  const byLayer = new Map<string, PlanElement[]>();
  for (const e of plan.elements) { const a = byLayer.get(e.layer); if (a) a.push(e); else byLayer.set(e.layer, [e]); }
  for (const layer of plan.layers) {
    if (!layer.visible) continue;
    const items: VItem[] = [];
    for (const e of byLayer.get(layer.id) ?? []) items.push(...elementItems(e, layer.opacity * e.opacity, T, s));
    if (items.length) out.push({ id: `plan-${layer.id}`, name: layer.name, clip, items });
  }
  return out;
}

function elementItems(e: PlanElement, alpha: number, T: (p: XY) => XY, s: number): VItem[] {
  if (e.kind === "text") {
    const [x, y] = T(e.pts[0]);
    return [{ t: "text", x, y, text: e.text ?? "", size: (e.size ?? 1) * s, angle: e.angle ?? 0, color: e.fill ?? "#1f2328", opacity: alpha }];
  }
  if (e.kind === "tree" || e.kind === "circle") {
    const [x, y] = T(e.pts[0]);
    const r = (e.r ?? 0) * s;
    if (e.kind === "tree") {
      return [
        { t: "path", d: circlePath(x, y, r), s: { fill: TREE_FILL(e.tree), fillOpacity: alpha * 0.85, stroke: "#3f6d3a", width: 0.18, strokeOpacity: alpha } },
        { t: "path", d: circlePath(x, y, Math.min(0.3, r * 0.15)), s: { fill: "#3f6d3a", fillOpacity: alpha } },
      ];
    }
    return [{ t: "path", d: circlePath(x, y, r), s: { fill: e.fill, fillOpacity: alpha * e.fillOpacity, stroke: e.stroke && e.width > 0 ? e.stroke : null, width: Math.max(0.05, e.width), dash: dashMm(e.dash, e.width), strokeOpacity: alpha, cap: "round" } }];
  }
  if (e.kind === "clear") {
    const ring = ringsPath([e.pts], true, T);
    // a light 45° hatch clipped to the area, and a dashed edge
    const pts = e.pts.map(T), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    let hatch = "";
    for (let c = x0 - (y1 - y0); c < x1; c += 2.5) hatch += `M${f3(c)} ${f3(y1)}L${f3(c + (y1 - y0))} ${f3(y0)}`;
    return [
      { t: "path", d: hatch, clip: ring, s: { stroke: "#9aa0a8", width: 0.13, strokeOpacity: alpha * 0.6 } },
      { t: "path", d: ring, s: { stroke: "#6b7078", width: 0.25, dash: [1.5, 1.2], strokeOpacity: alpha } },
    ];
  }
  if (e.kind === "parking") {
    const p = parkingRow(e);
    const kerb = [p.outline[2], p.outline[3]] as XY[];
    let lines = "";
    for (const [a, b] of [...p.dividers, kerb as [XY, XY]]) { const [ax, ay] = T(a), [bx, by] = T(b); lines += `M${f3(ax)} ${f3(ay)}L${f3(bx)} ${f3(by)}`; }
    return [
      { t: "path", d: ringsPath([p.outline], true, T), s: { fill: "#c9cbcd", fillOpacity: alpha * 0.5 } },
      { t: "path", d: lines, s: { stroke: e.stroke ?? "#6b6f76", width: Math.max(0.18, e.width), strokeOpacity: alpha, cap: "round" } },
    ];
  }
  const isClosed = closed(e);
  const fill = e.material ? MATERIAL_COLOR[e.material] : e.role === "building" && !e.fill ? (e.roof === "flat" ? "#e9e6df" : e.roofColor ?? "#d9987a") : e.fill;
  return [{
    t: "path", d: ringsPath([e.pts], isClosed, T),
    s: {
      fill: isClosed ? fill ?? null : null, fillOpacity: alpha * (e.material || e.role === "building" ? 1 : e.fillOpacity), evenOdd: true,
      stroke: e.stroke && e.width > 0 ? e.stroke : null, width: Math.max(0.05, e.width), dash: dashMm(e.dash, e.width), strokeOpacity: alpha, cap: "round",
    },
  }];
}

// --- writers --------------------------------------------------------------------------------------

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const FONT_STACK = "'Noto Sans', 'Noto Sans Georgian', Helvetica, Arial, sans-serif";

function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** SVG in millimetres, one Inkscape/Illustrator layer per sheet layer. */
export function toSvg(doc: VDoc): string {
  const out: string[] = [];
  out.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${f3(doc.W)}mm" height="${f3(doc.H)}mm" viewBox="0 0 ${f3(doc.W)} ${f3(doc.H)}">`);
  out.push(`<title>${esc(doc.title)}</title>`);
  const defs: string[] = [];
  let n = 0;
  const body: string[] = [];
  if (doc.background) body.push(`<rect width="${f3(doc.W)}" height="${f3(doc.H)}" fill="${doc.background}"/>`);
  for (const L of doc.layers) {
    let clipAttr = "";
    if (L.clip) { const id = `c${n++}`; defs.push(`<clipPath id="${id}"><rect x="${f3(L.clip.x)}" y="${f3(L.clip.y)}" width="${f3(L.clip.w)}" height="${f3(L.clip.h)}"/></clipPath>`); clipAttr = ` clip-path="url(#${id})"`; }
    body.push(`<g id="${esc(L.id.replace(/[^A-Za-z0-9_-]/g, "_"))}" inkscape:groupmode="layer" inkscape:label="${esc(L.name)}"${clipAttr}>`);
    for (const it of L.items) {
      if (it.t === "path") {
        const st = it.s;
        const a = [`d="${it.d}"`, `fill="${st.fill ?? "none"}"`];
        if (st.fill && st.fillOpacity != null && st.fillOpacity < 1) a.push(`fill-opacity="${f3(st.fillOpacity)}"`);
        if (st.fill && st.evenOdd) a.push(`fill-rule="evenodd"`);
        if (st.stroke && (st.width ?? 0) > 0) {
          a.push(`stroke="${st.stroke}"`, `stroke-width="${f3(st.width!)}"`, `stroke-linejoin="round"`, `stroke-linecap="${st.cap ?? "butt"}"`);
          if (st.dash?.length) a.push(`stroke-dasharray="${st.dash.map(f3).join(" ")}"`);
          if (st.strokeOpacity != null && st.strokeOpacity < 1) a.push(`stroke-opacity="${f3(st.strokeOpacity)}"`);
        }
        let el = `<path ${a.join(" ")}/>`;
        if (it.clip) { const id = `c${n++}`; defs.push(`<clipPath id="${id}"><path d="${it.clip}" clip-rule="evenodd"/></clipPath>`); el = `<g clip-path="url(#${id})">${el}</g>`; }
        body.push(el);
      } else if (it.t === "text") {
        const anchor = it.align === "center" ? "middle" : it.align === "right" ? "end" : "start";
        const rot = it.angle ? ` transform="rotate(${f3(-it.angle)} ${f3(it.x)} ${f3(it.y)})"` : "";
        body.push(`<text x="${f3(it.x)}" y="${f3(it.y)}" font-family="${FONT_STACK}" font-size="${f3(it.size)}"${it.bold ? ` font-weight="700"` : ""} fill="${it.color ?? "#1d1f23"}"${it.opacity != null && it.opacity < 1 ? ` fill-opacity="${f3(it.opacity)}"` : ""} text-anchor="${anchor}"${rot}>${esc(it.text)}</text>`);
      } else {
        body.push(`<image x="${f3(it.x)}" y="${f3(it.y)}" width="${f3(it.w)}" height="${f3(it.h)}" preserveAspectRatio="none" xlink:href="data:${it.mime};base64,${b64(it.data)}"/>`);
      }
    }
    body.push(`</g>`);
  }
  if (defs.length) out.push(`<defs>${defs.join("")}</defs>`);
  out.push(...body, `</svg>`);
  return out.join("\n");
}

const MM = 72 / 25.4;
function rgbOf(hex: string) {
  const v = parseInt(hex.replace("#", "").slice(0, 6), 16) || 0;
  return rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}

/** PDF operators for a path written with M, L, C and Z in paper mm (y down). */
function pathOps(d: string, H: number): PDFOperator[] {
  const ops: PDFOperator[] = [];
  const re = /([MLCZ])([^MLCZ]*)/g;
  let m: RegExpExecArray | null;
  const X = (v: number) => v * MM, Y = (v: number) => (H - v) * MM;
  while ((m = re.exec(d))) {
    const nums = m[2].trim() ? m[2].trim().split(/[\s,]+/).map(Number) : [];
    if (m[1] === "M") ops.push(moveTo(X(nums[0]), Y(nums[1])));
    else if (m[1] === "L") for (let i = 0; i + 1 < nums.length; i += 2) ops.push(lineTo(X(nums[i]), Y(nums[i + 1])));
    else if (m[1] === "C") for (let i = 0; i + 5 < nums.length; i += 6) ops.push(appendBezierCurve(X(nums[i]), Y(nums[i + 1]), X(nums[i + 2]), Y(nums[i + 3]), X(nums[i + 4]), Y(nums[i + 5])));
    else ops.push(closePath());
  }
  return ops;
}

class PdfPainter {
  private states = new Map<string, PDFName>();
  constructor(private doc: PDFDocument, private page: PDFPage, private H: number, private fonts: PdfFonts) {}
  private gs(fill?: number, stroke?: number): PDFOperator[] {
    if ((fill == null || fill >= 1) && (stroke == null || stroke >= 1)) return [];
    const key = `${fill ?? 1}|${stroke ?? 1}`;
    let name = this.states.get(key);
    if (!name) {
      const obj = this.doc.context.obj({ Type: "ExtGState", ca: fill ?? 1, CA: stroke ?? 1 });
      name = this.page.node.newExtGState("GS", obj);
      this.states.set(key, name);
    }
    return [setGraphicsState(name)];
  }
  private push(ops: PDFOperator[]) { this.page.pushOperators(...ops); }
  clipRect(r: { x: number; y: number; w: number; h: number }) {
    this.push([pushGraphicsState(), rectangle(r.x * MM, (this.H - r.y - r.h) * MM, r.w * MM, r.h * MM), PDFOperator.of(PDFOperatorNames.ClipNonZero), endPath()]);
  }
  restore() { this.push([popGraphicsState()]); }
  path(it: Extract<VItem, { t: "path" }>) {
    const s = it.s;
    const fill = !!s.fill, stroke = !!(s.stroke && (s.width ?? 0) > 0);
    if ((!fill && !stroke) || !it.d) return;
    const ops: PDFOperator[] = [pushGraphicsState()];
    if (it.clip) ops.push(...pathOps(it.clip, this.H), PDFOperator.of(PDFOperatorNames.ClipEvenOdd), endPath());
    ops.push(...this.gs(fill ? s.fillOpacity : undefined, stroke ? s.strokeOpacity : undefined));
    if (fill) { const c = rgbOf(s.fill!); ops.push(setFillingRgbColor(c.red, c.green, c.blue)); }
    if (stroke) {
      const c = rgbOf(s.stroke!);
      ops.push(setStrokingRgbColor(c.red, c.green, c.blue), setLineWidth(s.width! * MM), setLineJoin(LineJoinStyle.Round), setLineCap(s.cap === "round" ? LineCapStyle.Round : LineCapStyle.Butt));
      if (s.dash?.length) ops.push(setDashPattern(s.dash.map((v) => v * MM), 0));
    }
    ops.push(...pathOps(it.d, this.H));
    const N = PDFOperatorNames;
    ops.push(PDFOperator.of(fill && stroke ? (s.evenOdd ? N.FillEvenOddAndStroke : N.FillNonZeroAndStroke) : fill ? (s.evenOdd ? N.FillEvenOdd : N.FillNonZero) : N.StrokePath));
    ops.push(popGraphicsState());
    this.push(ops);
  }
  text(it: Extract<VItem, { t: "text" }>) {
    if (!it.text || it.size <= 0) return;
    const sizePt = it.size * MM;
    const w = textWidth(this.fonts, it.text, sizePt, it.bold);
    const dx = it.align === "center" ? -w / 2 : it.align === "right" ? -w : 0;
    const a = ((it.angle ?? 0) * Math.PI) / 180;
    drawRuns(this.page, this.fonts, it.text, { x: it.x * MM + dx * Math.cos(a), y: (this.H - it.y) * MM + dx * Math.sin(a), sizePt, color: it.color, angle: it.angle ?? 0, bold: it.bold, opacity: it.opacity != null && it.opacity < 1 ? it.opacity : undefined });
  }
  async image(it: Extract<VItem, { t: "image" }>) {
    const img = it.mime === "image/png" ? await this.doc.embedPng(it.data) : await this.doc.embedJpg(it.data);
    this.page.drawImage(img, { x: it.x * MM, y: (this.H - it.y - it.h) * MM, width: it.w * MM, height: it.h * MM });
  }
}

/** A one-page PDF with vector paths and real text in embedded fonts. */
export async function toPdf(doc: VDoc): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(doc.title); pdf.setCreator("Terraslice"); pdf.setProducer("Terraslice");
  const page = pdf.addPage([doc.W * MM, doc.H * MM]);
  const fonts = await embedFonts(pdf);
  const P = new PdfPainter(pdf, page, doc.H, fonts);
  if (doc.background) P.path({ t: "path", d: rectPath(0, 0, doc.W, doc.H), s: { fill: doc.background } });
  for (const L of doc.layers) {
    if (L.clip) P.clipRect(L.clip);
    for (const it of L.items) {
      if (it.t === "path") P.path(it);
      else if (it.t === "text") P.text(it);
      else await P.image(it);
    }
    if (L.clip) P.restore();
  }
  // plain objects (no object streams): opens in older readers and keeps the structure inspectable
  return pdf.save({ useObjectStreams: false });
}

/** Paint vector layers onto a canvas at `pxPerMm` (images are skipped: the caller draws raster content itself). */
export function paintCanvas(g: CanvasRenderingContext2D, doc: VDoc, pxPerMm: number) {
  g.save();
  g.setTransform(pxPerMm, 0, 0, pxPerMm, 0, 0);
  for (const L of doc.layers) {
    g.save();
    if (L.clip) { g.beginPath(); g.rect(L.clip.x, L.clip.y, L.clip.w, L.clip.h); g.clip(); }
    for (const it of L.items) {
      if (it.t === "path") {
        if (!it.d) continue;
        const p = new Path2D(it.d), s = it.s;
        g.save();
        if (it.clip) g.clip(new Path2D(it.clip), "evenodd");
        if (s.fill) { g.globalAlpha = s.fillOpacity ?? 1; g.fillStyle = s.fill; g.fill(p, s.evenOdd ? "evenodd" : "nonzero"); }
        if (s.stroke && (s.width ?? 0) > 0) {
          g.globalAlpha = s.strokeOpacity ?? 1; g.strokeStyle = s.stroke; g.lineWidth = Math.max(s.width!, 0.6 / pxPerMm);
          g.lineJoin = "round"; g.lineCap = s.cap ?? "butt"; g.setLineDash(s.dash ?? []);
          g.stroke(p);
        }
        g.restore();
      } else if (it.t === "text") {
        if (!it.text) continue;
        g.save();
        g.translate(it.x, it.y); g.rotate((-(it.angle ?? 0) * Math.PI) / 180);
        g.globalAlpha = it.opacity ?? 1; g.fillStyle = it.color ?? "#1d1f23";
        g.font = `${it.bold ? "700 " : ""}${it.size}px ${FONT_STACK}`; g.textAlign = it.align ?? "left"; g.textBaseline = "alphabetic";
        g.fillText(it.text, 0, 0);
        g.restore();
      }
    }
    g.restore();
  }
  g.restore();
}
