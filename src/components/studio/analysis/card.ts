import { LineCapStyle, LineJoinStyle, PDFDocument, PDFOperator, PDFOperatorNames, appendBezierCurve, clip, closePath, endPath, lineTo, moveTo, popGraphicsState, pushGraphicsState, rgb, setDashPattern, setFillingRgbColor, setLineCap, setLineJoin, setLineWidth, setStrokingRgbColor, stroke, type PDFPage } from "pdf-lib";
import { zipSync } from "fflate";
import type { DPrim, Diagram, LegendItem, Width } from "@/lib/geo/analysis";
import { drawRuns, embedFonts, textWidth } from "@/lib/export/fonts";
import { b64, canvasJpeg, canvasPng, esc, latin, MM, niceLength, PAPER, rasterDpi, rgb01, wrap, type PaperSize } from "@/lib/client/paper";

/**
 * Site analysis cards: one diagram in a circle with a faded context ring, title, notes, legend,
 * north arrow and scale bar — or every diagram on one sheet. Laid out once in millimetres (y down)
 * and written as SVG, PNG or PDF with the same primitives, so the preview is the export.
 */

type Pt = [number, number];
export type PPrim =
  | { t: "path"; rings: Pt[][]; closed: boolean; fill?: string; stroke?: string; width?: number; dash?: number[] }
  | { t: "dots"; xy: Float32Array; color: Uint8Array; palette: string[]; r: number }
  | { t: "circle"; x: number; y: number; r: number; fill?: string; stroke?: string; width?: number }
  | { t: "text"; x: number; y: number; s: string; size: number; color: string; bold?: boolean; align?: "left" | "center" | "right" }
  | { t: "image"; x: number; y: number; w: number; h: number; png: Uint8Array }
  /** clip what follows to a circle (or a square of half-side r), until "unclip" */
  | { t: "clip"; x: number; y: number; r: number; square?: boolean }
  | { t: "unclip" }
  /** white fading in from transparent at r0 to solid at r1, round or square */
  | { t: "fade"; x: number; y: number; r0: number; r1: number; square?: boolean };

export interface Page { W: number; H: number; prims: PPrim[] }
export type Paper = PaperSize;
export type CardFormat = "pdf" | "png" | "jpg" | "svg";

export interface CardInfo {
  site: string;
  lat: number;
  lng: number;
}

const INK = "#1d1f23", GREY = "#5b6068", FAINT = "#8a8f96";
const ATTRIBUTION = "Map data © OpenStreetMap contributors (ODbL) · Elevation © Mapterhorn, Copernicus · Terraslice";
/** context ring: faded map from the circle out to this multiple of the radius */
const RING = 1.25;

// --- world to paper -----------------------------------------------------------------------------

/** `k`: the sheet size against A3, so fixed line weights grow with the paper */
interface Transform { cx: number; cy: number; s: number; cull: number; k?: number }

const widthMm = (w: Width | undefined, s: number, k = 1) => (!w ? 0.1 * k : "mm" in w ? w.mm * k : Math.max(0.05 * k, w.m * s));

function mapRing(r: Pt[], T: Transform, closed: boolean): Pt[] | null {
  const tol = 0.06;
  const out: Pt[] = [];
  let lx = Infinity, ly = Infinity;
  for (let i = 0; i < r.length; i++) {
    const x = T.cx + r[i][0] * T.s, y = T.cy - r[i][1] * T.s;
    if (i && i < r.length - 1 && Math.abs(x - lx) < tol && Math.abs(y - ly) < tol) continue;
    out.push([x, y]); lx = x; ly = y;
  }
  return out.length >= (closed ? 3 : 2) ? out : null;
}

function outside(r: Pt[], cull: number) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < -cull || x0 > cull || y1 < -cull || y0 > cull;
}

/** Diagram primitives (metres around the centre) as paper primitives, dropping what lies outside. */
export function toPaper(prims: DPrim[], T: Transform, out: PPrim[]) {
  for (const p of prims) {
    if (p.t === "poly") {
      if (!p.rings.length || outside(p.rings[0], T.cull)) continue;
      const rings = p.rings.map((r) => mapRing(r, T, true)).filter((r): r is Pt[] => !!r);
      if (rings.length) out.push({ t: "path", rings, closed: true, fill: p.fill, stroke: p.stroke, width: p.stroke ? widthMm(p.width, T.s, T.k) : undefined, dash: p.dash?.map((v) => v * (T.k ?? 1)) });
    } else if (p.t === "line") {
      const rings = p.pts.filter((l) => l.length > 1 && !outside(l, T.cull)).map((l) => mapRing(l, T, false)).filter((r): r is Pt[] => !!r);
      if (rings.length) out.push({ t: "path", rings, closed: false, stroke: p.stroke, width: widthMm(p.width, T.s, T.k), dash: p.dash?.map((v) => v * (T.k ?? 1)) });
    } else if (p.t === "dots") {
      const xy = new Float32Array(p.xy.length);
      for (let i = 0; i < p.xy.length; i += 2) { xy[i] = T.cx + p.xy[i] * T.s; xy[i + 1] = T.cy - p.xy[i + 1] * T.s; }
      out.push({ t: "dots", xy, color: p.color, palette: p.palette, r: widthMm(p.r, T.s, T.k) });
    } else {
      const k = T.k ?? 1;
      out.push({ t: "circle", x: T.cx + p.x * T.s, y: T.cy - p.y * T.s, r: 1.3 * k, fill: p.color, stroke: "#ffffff", width: 0.45 * k });
    }
  }
}

// --- page furniture -----------------------------------------------------------------------------

function swatch(out: PPrim[], it: LegendItem, x: number, y: number, w: number, h: number) {
  const my = y + h / 2;
  if (it.kind === "fill") out.push({ t: "path", rings: [[[x, y], [x + w, y], [x + w, y + h], [x, y + h]]], closed: true, fill: it.color, stroke: it.outline ?? darker(it.color), width: 0.15 });
  else if (it.kind === "dot") out.push({ t: "circle", x: x + w / 2, y: my, r: h * 0.36, fill: it.color });
  else if (it.kind === "dash") out.push({ t: "path", rings: [[[x, my], [x + w, my]]], closed: false, stroke: it.color, width: h * 0.16, dash: [h * 0.35, h * 0.22] });
  else {
    if (it.outline) out.push({ t: "path", rings: [[[x, my], [x + w, my]]], closed: false, stroke: it.outline, width: h * 0.62 });
    out.push({ t: "path", rings: [[[x, my], [x + w, my]]], closed: false, stroke: it.color, width: it.outline ? h * 0.4 : h * 0.3 });
  }
}

/** A slightly darker edge for light fills, so white swatches still show. */
function darker(c: string) {
  const [r, g, b] = rgb01(c);
  const f = (v: number) => Math.round(v * 255 * 0.82).toString(16).padStart(2, "0");
  return `#${f(r)}${f(g)}${f(b)}`;
}

function northArrow(out: PPrim[], x: number, y: number, size: number) {
  // a split arrowhead: left half dark, right half white with a dark edge
  const h = size, w = size * 0.42;
  out.push({ t: "path", rings: [[[x, y], [x - w / 2, y + h], [x, y + h * 0.78]]], closed: true, fill: INK, stroke: INK, width: 0.2 });
  out.push({ t: "path", rings: [[[x, y], [x + w / 2, y + h], [x, y + h * 0.78]]], closed: true, fill: "#ffffff", stroke: INK, width: 0.2 });
  out.push({ t: "text", x, y: y - size * 0.18, s: "N", size: size * 0.32, color: INK, bold: true, align: "center" });
}

/** Scale bar in four alternating segments, no longer than `maxW` mm on paper. */
function scaleBar(out: PPrim[], x: number, y: number, maxW: number, s: number, size: number) {
  const L = niceLength(maxW / s);
  const w = L * s, h = size * 0.38;
  for (let i = 0; i < 4; i++) {
    const x0 = x + (w * i) / 4;
    out.push({ t: "path", rings: [[[x0, y], [x0 + w / 4, y], [x0 + w / 4, y + h], [x0, y + h]]], closed: true, fill: i % 2 ? "#ffffff" : INK, stroke: INK, width: 0.18 });
  }
  const label = (m: number) => (L >= 2000 ? `${(m / 1000).toLocaleString("en-US")}` : `${m}`);
  out.push({ t: "text", x, y: y + h + size * 1.05, s: "0", size, color: INK, align: "center" });
  out.push({ t: "text", x: x + w / 2, y: y + h + size * 1.05, s: label(L / 2), size, color: INK, align: "center" });
  out.push({ t: "text", x: x + w, y: y + h + size * 1.05, s: `${label(L)} ${L >= 2000 ? "km" : "m"}`, size, color: INK, align: "left" });
}

const metres = (r: number) => (r >= 1000 ? `${(r / 1000).toLocaleString("en-US", { maximumFractionDigits: 2 })} km` : `${Math.round(r)} m`);
const coords = (i: CardInfo) => `${Math.abs(i.lat).toFixed(5)}° ${i.lat >= 0 ? "N" : "S"}, ${Math.abs(i.lng).toFixed(5)}° ${i.lng >= 0 ? "E" : "W"}`;

const squareRing = (cx: number, cy: number, r: number): Pt[] => [[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r]];

/** The diagram itself in a circle of radius r (or a square of half-side r) at (cx, cy), in mm: faded context, ground, content, rim. */
function disc(out: PPrim[], d: Diagram, cx: number, cy: number, r: number, ring: number, sketch: Uint8Array | null, overlay: DPrim[] = [], k = 1) {
  const s = r / d.radius;
  if (d.kind === "sketch") {
    if (sketch) out.push({ t: "image", x: cx - r * ring, y: cy - r * ring, w: 2 * r * ring, h: 2 * r * ring, png: sketch });
    return;
  }
  const square = d.shape === "square";
  const r1 = r * ring;
  const rim = Math.max(0.25, r * 0.0032);
  out.push({ t: "clip", x: cx, y: cy, r: r1, square });
  toPaper(d.context, { cx, cy, s, cull: d.radius * ring, k }, out);
  out.push({ t: "unclip" });
  out.push({ t: "fade", x: cx, y: cy, r0: r * 1.01, r1, square });
  if (square) out.push({ t: "path", rings: [squareRing(cx, cy, r)], closed: true, fill: d.ground });
  else out.push({ t: "circle", x: cx, y: cy, r, fill: d.ground });
  out.push({ t: "clip", x: cx, y: cy, r, square });
  toPaper(d.prims, { cx, cy, s, cull: d.radius, k }, out);
  // the user's own files (a parcel, a survey) on top of the diagram
  toPaper(overlay, { cx, cy, s, cull: d.radius, k }, out);
  out.push({ t: "unclip" });
  if (square) out.push({ t: "path", rings: [squareRing(cx, cy, r)], closed: true, stroke: INK, width: rim });
  else out.push({ t: "circle", x: cx, y: cy, r, stroke: INK, width: rim });
}

/** "Radius 320 m" or "Square 640 × 640 m". */
export function frameLabel(shape: Diagram["shape"], radius: number) {
  if (shape !== "square") return `Radius ${metres(radius)}`;
  const [n, unit] = metres(2 * radius).split(" ");
  return `Square ${n} × ${n} ${unit}`;
}

function legend(out: PPrim[], items: LegendItem[], x: number, y: number, o: { cols: number; colW: number; row: number; size: number }) {
  items.forEach((it, i) => {
    const cx = x + (i % o.cols) * o.colW, cy = y + Math.floor(i / o.cols) * o.row;
    const h = o.size * 1.25;
    swatch(out, it, cx, cy - h * 0.82, h * 1.6, h);
    out.push({ t: "text", x: cx + h * 1.6 + o.size * 0.9, y: cy, s: it.label, size: o.size, color: INK });
  });
  return y + Math.ceil(items.length / o.cols) * o.row;
}

/** One diagram on a landscape sheet: the circle on the left, everything else on the right. */
export function cardPage(d: Diagram, info: CardInfo, paper: Paper, sketch: Uint8Array | null = null, overlay: DPrim[] = []): Page {
  const [W, H] = PAPER[paper];
  const k = W / 420;
  const M = 16 * k;
  const S = H - 2 * M;
  const cx = M + S / 2, cy = M + S / 2, r = S / 2 / RING;
  const out: PPrim[] = [];
  disc(out, d, cx, cy, r, RING, sketch, overlay, k);
  if (d.shape === "square") out.push({ t: "text", x: cx + r, y: cy + r + 6 * k, s: frameLabel(d.shape, d.radius), size: 3 * k, color: GREY, align: "right" });
  else out.push({ t: "text", x: cx + r * 0.72, y: cy + r * 0.72 + 7 * k, s: frameLabel(d.shape, d.radius), size: 3 * k, color: GREY });

  const x0 = M + S + 18 * k, colW = W - M - x0;
  let y = M + 4 * k;
  out.push({ t: "text", x: x0, y, s: "SITE ANALYSIS", size: 3 * k, color: FAINT, bold: true });
  y += 10 * k;
  for (const line of wrap(d.title, 8.5 * k, colW, true)) { out.push({ t: "text", x: x0, y, s: line, size: 8.5 * k, color: INK, bold: true }); y += 9 * k; }
  y += 1 * k;
  for (const line of wrap(info.site, 4 * k, colW)) { out.push({ t: "text", x: x0, y, s: line, size: 4 * k, color: "#3b3f45" }); y += 5.2 * k; }
  out.push({ t: "text", x: x0, y, s: coords(info), size: 3.1 * k, color: GREY });
  y += 9 * k;
  for (const line of wrap(d.note, 3.4 * k, colW)) { out.push({ t: "text", x: x0, y, s: line, size: 3.4 * k, color: GREY }); y += 4.8 * k; }
  y += 9 * k;
  if (d.legend.length) legend(out, d.legend, x0, y, { cols: 1, colW, row: 8.2 * k, size: 4 * k });

  // a 3D view has no single north or scale
  if (d.kind !== "sketch") {
    northArrow(out, x0 + 5 * k, H - M - 44 * k, 13 * k);
    scaleBar(out, x0 + 18 * k, H - M - 34 * k, Math.min(colW - 30 * k, 70 * k), r / d.radius, 3 * k);
  }
  for (const [i, line] of wrap(ATTRIBUTION, 2.4 * k, colW).entries()) out.push({ t: "text", x: x0, y: H - M - 6 * k + i * 3.2 * k, s: line, size: 2.4 * k, color: FAINT });
  return { W, H, prims: out };
}

/** Every diagram on one landscape sheet, four to a row, with shared notes, scale and north. */
export function sheetPage(ds: Diagram[], info: CardInfo, paper: Paper, sketch: Uint8Array | null = null, notes: string[] = [], overlay: DPrim[] = []): Page {
  const [W, H] = PAPER[paper];
  const k = W / 420;
  const M = 12 * k;
  const out: PPrim[] = [];
  const R = ds[0]?.radius ?? 100;
  out.push({ t: "text", x: M, y: M + 7 * k, s: "Site analysis", size: 8 * k, color: INK, bold: true });
  const frame = frameLabel(ds[0]?.shape ?? "circle", R);
  out.push({ t: "text", x: M, y: M + 14 * k, s: `${info.site} · ${coords(info)} · ${frame[0].toLowerCase()}${frame.slice(1)}`, size: 3.4 * k, color: GREY });
  out.push({ t: "text", x: W - M, y: H - M + 3 * k, s: ATTRIBUTION, size: 2.2 * k, color: FAINT, align: "right" });

  const top = M + 22 * k, bottom = H - M - 4 * k;
  const ring = 1.18;
  // the grid that gives the largest circles, with room under each for its title and legend
  const cells = ds.length + 1;
  const legendRows = Math.max(1, ...ds.map((d) => Math.ceil(d.legend.length / 2)));
  const textH = (6 + 5.5 + legendRows * 4.3 + 2) * k;
  let cols = 4, rows = 2, r = 0;
  for (let c = 2; c <= 7; c++) {
    const rr = Math.ceil(cells / c);
    const cand = Math.min(((W - 2 * M) / c) * 0.39, ((bottom - top) / rr - textH) / (2 * ring));
    if (cand > r) { r = cand; cols = c; rows = rr; }
  }
  const cw = (W - 2 * M) / cols, ch = (bottom - top) / rows;
  const s = r / R;
  for (let i = 0; i < Math.min(cells, cols * rows); i++) {
    const x = M + (i % cols) * cw, y = top + Math.floor(i / cols) * ch;
    if (i === ds.length) {
      // the last cell: north, scale and notes
      let ny = y + 6 * k;
      northArrow(out, x + 8 * k, ny + 3 * k, 11 * k);
      scaleBar(out, x + 20 * k, ny + 6 * k, cw - 34 * k, s, 2.6 * k);
      ny += 24 * k;
      for (const n of notes) {
        for (const line of wrap(n, 2.5 * k, cw - 12 * k)) { out.push({ t: "text", x: x + 4 * k, y: ny, s: line, size: 2.5 * k, color: GREY }); ny += 3.5 * k; }
        ny += 1.5 * k;
      }
      continue;
    }
    const d = ds[i];
    const cx = x + cw / 2, cy = y + r * ring + 1 * k;
    disc(out, d, cx, cy, r, ring, d.kind === "sketch" ? sketch : null, overlay, k);
    let ty = cy + r * ring + 6 * k;
    const lx = x + 4 * k;
    out.push({ t: "text", x: lx, y: ty, s: d.title, size: 3.8 * k, color: INK, bold: true });
    ty += 5.5 * k;
    legend(out, d.legend, lx, ty, { cols: 2, colW: (cw - 8 * k) / 2, row: 4.3 * k, size: 2.5 * k });
  }
  return { W, H, prims: out };
}

// --- writers ------------------------------------------------------------------------------------

/** The four side bands of a square fade, each with the line its gradient runs along. */
function squareBands(q: { x: number; y: number; r0: number; r1: number }) {
  const { x, y, r0: a, r1: b } = q;
  return [
    { quad: [[x - a, y - a], [x + a, y - a], [x + b, y - b], [x - b, y - b]] as Pt[], from: [x, y - a] as Pt, to: [x, y - b] as Pt },
    { quad: [[x + a, y - a], [x + a, y + a], [x + b, y + b], [x + b, y - b]] as Pt[], from: [x + a, y] as Pt, to: [x + b, y] as Pt },
    { quad: [[x + a, y + a], [x - a, y + a], [x - b, y + b], [x + b, y + b]] as Pt[], from: [x, y + a] as Pt, to: [x, y + b] as Pt },
    { quad: [[x - a, y + a], [x - a, y - a], [x - b, y - b], [x - b, y + b]] as Pt[], from: [x - a, y] as Pt, to: [x - b, y] as Pt },
  ];
}

const f2 = (v: number) => (Math.round(v * 100) / 100).toString();

function svgPath(rings: Pt[][], closed: boolean) {
  let d = "";
  for (const r of rings) { d += `M${f2(r[0][0])} ${f2(r[0][1])}`; for (let i = 1; i < r.length; i++) d += `L${f2(r[i][0])} ${f2(r[i][1])}`; if (closed) d += "Z"; }
  return d;
}

export function pageSvg(p: Page): string {
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${p.W}mm" height="${p.H}mm" viewBox="0 0 ${p.W} ${p.H}" font-family="Helvetica, Arial, sans-serif">`, `<rect width="${p.W}" height="${p.H}" fill="#ffffff"/>`];
  let n = 0;
  for (const q of p.prims) {
    if (q.t === "path") {
      const fill = q.closed && q.fill ? `fill="${q.fill}" fill-rule="evenodd"` : `fill="none"`;
      const st = q.stroke ? ` stroke="${q.stroke}" stroke-width="${f2(q.width ?? 0.1)}" stroke-linecap="round" stroke-linejoin="round"${q.dash ? ` stroke-dasharray="${q.dash.map(f2).join(" ")}"` : ""}` : "";
      out.push(`<path d="${svgPath(q.rings, q.closed)}" ${fill}${st}/>`);
    } else if (q.t === "dots") {
      // one path per colour: tiny circles as two arcs
      const byColor = q.palette.map(() => "" as string);
      for (let i = 0; i < q.color.length; i++) {
        const x = q.xy[i * 2], y = q.xy[i * 2 + 1];
        byColor[q.color[i]] += `M${f2(x - q.r)} ${f2(y)}a${f2(q.r)} ${f2(q.r)} 0 1 0 ${f2(2 * q.r)} 0a${f2(q.r)} ${f2(q.r)} 0 1 0 ${f2(-2 * q.r)} 0`;
      }
      byColor.forEach((d, i) => { if (d) out.push(`<path d="${d}" fill="${q.palette[i]}"/>`); });
    } else if (q.t === "circle") {
      out.push(`<circle cx="${f2(q.x)}" cy="${f2(q.y)}" r="${f2(q.r)}" fill="${q.fill ?? "none"}"${q.stroke ? ` stroke="${q.stroke}" stroke-width="${f2(q.width ?? 0.2)}"` : ""}/>`);
    } else if (q.t === "text") {
      out.push(`<text x="${f2(q.x)}" y="${f2(q.y)}" font-size="${f2(q.size)}" fill="${q.color}"${q.bold ? ' font-weight="700"' : ""}${q.align === "center" ? ' text-anchor="middle"' : q.align === "right" ? ' text-anchor="end"' : ""}>${esc(q.s)}</text>`);
    } else if (q.t === "image") {
      out.push(`<image x="${f2(q.x)}" y="${f2(q.y)}" width="${f2(q.w)}" height="${f2(q.h)}" href="data:image/png;base64,${b64(q.png)}"/>`);
    } else if (q.t === "clip") {
      n++;
      const shape = q.square ? `<rect x="${f2(q.x - q.r)}" y="${f2(q.y - q.r)}" width="${f2(2 * q.r)}" height="${f2(2 * q.r)}"/>` : `<circle cx="${f2(q.x)}" cy="${f2(q.y)}" r="${f2(q.r)}"/>`;
      out.push(`<clipPath id="c${n}">${shape}</clipPath><g clip-path="url(#c${n})">`);
    } else if (q.t === "unclip") {
      out.push("</g>");
    } else if (q.square) {
      // four bands, each fading across its own side: together a square fade (equal on the diagonals)
      for (const b of squareBands(q)) {
        n++;
        out.push(`<linearGradient id="f${n}" x1="${f2(b.from[0])}" y1="${f2(b.from[1])}" x2="${f2(b.to[0])}" y2="${f2(b.to[1])}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.45" stop-color="#fff" stop-opacity="0.62"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>`);
        out.push(`<path d="${svgPath([b.quad], true)}" fill="url(#f${n})"/>`);
      }
    } else {
      n++;
      const t = q.r0 / q.r1;
      out.push(`<radialGradient id="f${n}" cx="${f2(q.x)}" cy="${f2(q.y)}" r="${f2(q.r1)}" gradientUnits="userSpaceOnUse"><stop offset="${t.toFixed(4)}" stop-color="#fff" stop-opacity="0"/><stop offset="${(t + (1 - t) * 0.45).toFixed(4)}" stop-color="#fff" stop-opacity="0.62"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></radialGradient>`);
      out.push(`<circle cx="${f2(q.x)}" cy="${f2(q.y)}" r="${f2(q.r1 + 0.2)}" fill="url(#f${n})"/>`);
    }
  }
  out.push("</svg>");
  return out.join("\n");
}

export async function pagePng(p: Page, dpi = 200): Promise<Uint8Array> {
  return canvasPng(await pageCanvas(p, dpi));
}

/** The page's paper size from its width (for the raster resolution). */
const paperOf = (p: Page): Paper => (Object.entries(PAPER).find(([, [w]]) => Math.abs(w - p.W) < 1)?.[0] as Paper) ?? "A3";

export async function pageCanvas(p: Page, dpi = 200): Promise<HTMLCanvasElement> {
  const s = dpi / 25.4;
  const c = document.createElement("canvas");
  c.width = Math.round(p.W * s); c.height = Math.round(p.H * s);
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height);
  g.lineCap = "round"; g.lineJoin = "round";
  const trace = (rings: Pt[][], closed: boolean) => {
    g.beginPath();
    for (const r of rings) { g.moveTo(r[0][0] * s, r[0][1] * s); for (let i = 1; i < r.length; i++) g.lineTo(r[i][0] * s, r[i][1] * s); if (closed) g.closePath(); }
  };
  for (const q of p.prims) {
    if (q.t === "path") {
      trace(q.rings, q.closed);
      if (q.closed && q.fill) { g.fillStyle = q.fill; g.fill("evenodd"); }
      if (q.stroke) { g.strokeStyle = q.stroke; g.lineWidth = (q.width ?? 0.1) * s; g.setLineDash(q.dash ? q.dash.map((v) => v * s) : []); g.stroke(); g.setLineDash([]); }
    } else if (q.t === "dots") {
      for (let k = 0; k < q.palette.length; k++) {
        g.beginPath();
        for (let i = 0; i < q.color.length; i++) if (q.color[i] === k) { const x = q.xy[i * 2] * s, y = q.xy[i * 2 + 1] * s; g.moveTo(x + q.r * s, y); g.arc(x, y, q.r * s, 0, Math.PI * 2); }
        g.fillStyle = q.palette[k]; g.fill();
      }
    } else if (q.t === "circle") {
      g.beginPath(); g.arc(q.x * s, q.y * s, q.r * s, 0, Math.PI * 2);
      if (q.fill) { g.fillStyle = q.fill; g.fill(); }
      if (q.stroke) { g.strokeStyle = q.stroke; g.lineWidth = (q.width ?? 0.2) * s; g.stroke(); }
    } else if (q.t === "text") {
      g.font = `${q.bold ? "700 " : ""}${q.size * s}px Helvetica, Arial, sans-serif`;
      g.fillStyle = q.color; g.textAlign = q.align ?? "left"; g.textBaseline = "alphabetic";
      g.fillText(q.s, q.x * s, q.y * s);
    } else if (q.t === "image") {
      const bmp = await createImageBitmap(new Blob([q.png as BlobPart], { type: "image/png" }));
      g.drawImage(bmp, q.x * s, q.y * s, q.w * s, q.h * s);
      bmp.close();
    } else if (q.t === "clip") {
      g.save(); g.beginPath();
      if (q.square) g.rect((q.x - q.r) * s, (q.y - q.r) * s, 2 * q.r * s, 2 * q.r * s); else g.arc(q.x * s, q.y * s, q.r * s, 0, Math.PI * 2);
      g.clip();
    } else if (q.t === "unclip") {
      g.restore();
    } else if (q.square) {
      for (const b of squareBands(q)) {
        const gr = g.createLinearGradient(b.from[0] * s, b.from[1] * s, b.to[0] * s, b.to[1] * s);
        gr.addColorStop(0, "rgba(255,255,255,0)");
        gr.addColorStop(0.45, "rgba(255,255,255,0.62)");
        gr.addColorStop(1, "rgba(255,255,255,1)");
        trace([b.quad], true); g.fillStyle = gr; g.fill();
      }
    } else {
      const t = q.r0 / q.r1;
      const gr = g.createRadialGradient(q.x * s, q.y * s, 0, q.x * s, q.y * s, q.r1 * s);
      gr.addColorStop(t, "rgba(255,255,255,0)");
      gr.addColorStop(t + (1 - t) * 0.45, "rgba(255,255,255,0.62)");
      gr.addColorStop(1, "rgba(255,255,255,1)");
      g.beginPath(); g.arc(q.x * s, q.y * s, (q.r1 + 0.2) * s, 0, Math.PI * 2); g.fillStyle = gr; g.fill();
    }
  }
  return c;
}

const FILL_EVEN_ODD = PDFOperator.of(PDFOperatorNames.FillEvenOdd);
const FILL_EVEN_ODD_STROKE = PDFOperator.of(PDFOperatorNames.FillEvenOddAndStroke);
const FILL = PDFOperator.of(PDFOperatorNames.FillNonZero);

export async function pagePdf(p: Page, title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(latin(title));
  doc.setCreator("Terraslice");
  const page = doc.addPage([p.W * MM, p.H * MM]);
  const fonts = await embedFonts(doc);
  const X = (x: number) => x * MM, Y = (y: number) => (p.H - y) * MM;
  // in chunks: very long paths would overflow the argument list
  const ops = (pg: PDFPage, o: PDFOperator[]) => { for (let i = 0; i < o.length; i += 8000) pg.pushOperators(...o.slice(i, i + 8000)); };
  const circleOps = (x: number, y: number, r: number) => {
    const c = r * 0.5523;
    return [
      moveTo(X(x + r), Y(y)),
      appendBezierCurve(X(x + r), Y(y + c), X(x + c), Y(y + r), X(x), Y(y + r)),
      appendBezierCurve(X(x - c), Y(y + r), X(x - r), Y(y + c), X(x - r), Y(y)),
      appendBezierCurve(X(x - r), Y(y - c), X(x - c), Y(y - r), X(x), Y(y - r)),
      appendBezierCurve(X(x + c), Y(y - r), X(x + r), Y(y - c), X(x + r), Y(y)),
      closePath(),
    ];
  };
  const fillColor = (c: string) => setFillingRgbColor(...rgb01(c));
  const strokeColor = (c: string) => setStrokingRgbColor(...rgb01(c));
  ops(page, [setLineCap(LineCapStyle.Round), setLineJoin(LineJoinStyle.Round)]);
  for (const q of p.prims) {
    if (q.t === "path") {
      const o: PDFOperator[] = [pushGraphicsState()];
      if (q.fill && q.closed) o.push(fillColor(q.fill));
      if (q.stroke) o.push(strokeColor(q.stroke), setLineWidth((q.width ?? 0.1) * MM), setDashPattern(q.dash ? q.dash.map((v) => v * MM) : [], 0));
      for (const r of q.rings) { o.push(moveTo(X(r[0][0]), Y(r[0][1]))); for (let i = 1; i < r.length; i++) o.push(lineTo(X(r[i][0]), Y(r[i][1]))); if (q.closed) o.push(closePath()); }
      const filled = !!(q.fill && q.closed);
      o.push(filled && q.stroke ? FILL_EVEN_ODD_STROKE : filled ? FILL_EVEN_ODD : q.stroke ? stroke() : endPath(), popGraphicsState());
      ops(page, o);
    } else if (q.t === "dots") {
      for (let k = 0; k < q.palette.length; k++) {
        const o: PDFOperator[] = [pushGraphicsState(), fillColor(q.palette[k])];
        for (let i = 0; i < q.color.length; i++) if (q.color[i] === k) o.push(...circleOps(q.xy[i * 2], q.xy[i * 2 + 1], q.r));
        o.push(FILL, popGraphicsState());
        ops(page, o);
      }
    } else if (q.t === "circle") {
      const o: PDFOperator[] = [pushGraphicsState()];
      if (q.fill) o.push(fillColor(q.fill));
      if (q.stroke) o.push(strokeColor(q.stroke), setLineWidth((q.width ?? 0.2) * MM));
      o.push(...circleOps(q.x, q.y, q.r), q.fill && q.stroke ? PDFOperator.of(PDFOperatorNames.FillNonZeroAndStroke) : q.fill ? FILL : stroke(), popGraphicsState());
      ops(page, o);
    } else if (q.t === "text") {
      const s = q.s, size = q.size * MM;
      const w = textWidth(fonts, s, size, q.bold);
      const x = q.align === "center" ? X(q.x) - w / 2 : q.align === "right" ? X(q.x) - w : X(q.x);
      drawRuns(page, fonts, s, { x, y: Y(q.y), sizePt: size, color: q.color, bold: q.bold });
    } else if (q.t === "image") {
      const img = await doc.embedPng(q.png);
      page.drawImage(img, { x: X(q.x), y: Y(q.y + q.h), width: q.w * MM, height: q.h * MM });
    } else if (q.t === "clip") {
      const shape = q.square
        ? [moveTo(X(q.x - q.r), Y(q.y - q.r)), lineTo(X(q.x + q.r), Y(q.y - q.r)), lineTo(X(q.x + q.r), Y(q.y + q.r)), lineTo(X(q.x - q.r), Y(q.y + q.r)), closePath()]
        : circleOps(q.x, q.y, q.r);
      ops(page, [pushGraphicsState(), ...shape, clip(), endPath()]);
    } else if (q.t === "unclip") {
      ops(page, [popGraphicsState()]);
    } else {
      // rings of white with rising opacity: the PDF has no simple radial fade
      const n = 18, w = (q.r1 - q.r0) / n;
      const ringAt = (rr: number, width: number, opacity: number) => {
        if (q.square) page.drawRectangle({ x: X(q.x - rr), y: Y(q.y + rr), width: 2 * rr * MM, height: 2 * rr * MM, borderColor: rgb(1, 1, 1), borderWidth: width * MM, borderOpacity: opacity });
        else page.drawCircle({ x: X(q.x), y: Y(q.y), size: rr * MM, borderColor: rgb(1, 1, 1), borderWidth: width * MM, borderOpacity: opacity });
      };
      for (let i = 0; i < n; i++) {
        const t = (i + 1) / n;
        const a = t < 0.45 ? (t / 0.45) * 0.62 : 0.62 + ((t - 0.45) / 0.55) * 0.38;
        ringAt(q.r0 + (i + 0.5) * w, w * 1.08, Math.min(1, a));
      }
      ringAt(q.r1 + 0.1, 0.4, 1);
    }
  }
  return doc.save();
}

export interface CardFile { name: string; mime: string; data: Uint8Array }

/** A page in the chosen formats (zipped when there is more than one), named `name`.ext. */
export async function writePage(p: Page, name: string, title: string, formats: CardFormat[]): Promise<CardFile> {
  const files: CardFile[] = [];
  for (const f of formats) {
    if (f === "pdf") files.push({ name: `${name}.pdf`, mime: "application/pdf", data: await pagePdf(p, title) });
    if (f === "svg") files.push({ name: `${name}.svg`, mime: "image/svg+xml", data: new TextEncoder().encode(pageSvg(p)) });
    if (f === "png") files.push({ name: `${name}.png`, mime: "image/png", data: await pagePng(p, rasterDpi(paperOf(p))) });
    if (f === "jpg") files.push({ name: `${name}.jpg`, mime: "image/jpeg", data: await canvasJpeg(await pageCanvas(p, rasterDpi(paperOf(p)))) });
  }
  if (files.length === 1) return files[0];
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) entries[f.name] = f.data;
  return { name: `${name}.zip`, mime: "application/zip", data: zipSync(entries, { level: 6 }) };
}
