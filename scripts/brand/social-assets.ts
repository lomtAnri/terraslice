/**
 * TOPOLUMA social media asset generator.
 *
 *   npx tsx scripts/brand/social-assets.ts
 *
 * Writes every asset in public/brand/social/ as an editable SVG plus a PNG at the platform's size.
 * The mark comes from src/lib/brand.ts and every contour line is traced from a synthetic landscape
 * with the studio's own contour engine (src/lib/geo/contours.ts), so the artwork speaks the same
 * visual language as the product. Text is set in Geist (OFL, https://vercel.com/font); install it
 * before opening the SVGs in Figma, Illustrator or Inkscape. Re-running overwrites the outputs and
 * produces identical files (all randomness is seeded).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import sharp from "sharp";
import { BRAND, markSvg } from "../../src/lib/brand";
import { chaikin, levelsFor, simplify, traceContours } from "../../src/lib/geo/contours";
import type { XY } from "../../src/lib/geo/types";

const ROOT = path.resolve(__dirname, "../..");
const OUT = path.join(ROOT, "public/brand/social");

// ---------------------------------------------------------------- palette and type

export const C = {
  ink: "#0e1011", panel: "#141618", panel2: "#1c2022", rule: "#24292b", rule2: "#353b3d",
  fg: "#ecebe6", muted: "#a3a8a6", subtle: "#6e7472",
  paper: "#f5f4ef", surface: "#fcfbf8", inkText: "#1a1c1e", mutedLight: "#5a5f63", ruleLight: "#e2dfd7",
  green: BRAND.colors.green, greenL: BRAND.colors.greenLight, sand: "#c3a274", sandD: BRAND.colors.sand,
  minorDark: "#3a3530", minorLight: "#d9d3c5",
};
export const SANS = "Geist, 'Geist Sans', Inter, 'Helvetica Neue', Arial, sans-serif";
export const MONO = "'Geist Mono', 'SFMono-Regular', Menlo, Consolas, monospace";

const geistDir = path.join(ROOT, "node_modules/geist/dist/fonts");
const FONTS = {
  semibold: fontkit.create(readFileSync(path.join(geistDir, "geist-sans/Geist-SemiBold.ttf"))),
  regular: fontkit.create(readFileSync(path.join(geistDir, "geist-sans/Geist-Regular.ttf"))),
  mono: fontkit.create(readFileSync(path.join(geistDir, "geist-mono/GeistMono-Regular.ttf"))),
};
type Weight = keyof typeof FONTS;
/** Advance width of a string in px (letter-spacing added per glyph). */
export function measure(s: string, size: number, weight: Weight = "semibold", tracking = 0) {
  const f = FONTS[weight] as unknown as { layout: (t: string) => { advanceWidth: number }; unitsPerEm: number };
  return (f.layout(s).advanceWidth / f.unitsPerEm) * size + tracking * size * s.length;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const n = (v: number) => (Math.round(v * 10) / 10).toString();

// ---------------------------------------------------------------- primitives

export function doc(w: number, h: number, body: string, bg?: string, title = "TOPOLUMA") {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><title>${esc(title)}</title>${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ""}${body}</svg>`;
}

interface TextOpts { size: number; fill: string; weight?: Weight; anchor?: "start" | "middle" | "end"; tracking?: number; opacity?: number }
export function text(x: number, y: number, s: string, o: TextOpts) {
  const fam = o.weight === "mono" ? MONO : SANS;
  const fw = o.weight === "semibold" || o.weight === undefined ? 600 : 400;
  const ls = o.tracking ? ` letter-spacing="${n(o.tracking * o.size)}"` : "";
  return `<text x="${n(x)}" y="${n(y)}" font-family="${fam}" font-size="${o.size}" font-weight="${fw}" fill="${o.fill}"${o.anchor && o.anchor !== "start" ? ` text-anchor="${o.anchor}"` : ""}${ls}${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ""}>${esc(s)}</text>`;
}

/** Multi-line headline; returns svg and the y below the last line. */
export function lines(x: number, y: number, ls: string[], o: TextOpts & { lh: number }) {
  return { svg: ls.map((l, i) => text(x, y + i * o.lh, l, { ...o, tracking: o.tracking ?? -0.03 })).join(""), bottom: y + (ls.length - 1) * o.lh };
}

let clipSeq = 0;
/** The TOPOLUMA mark at (x, y) with side s. */
export function mark(x: number, y: number, s: number, o: { tile?: string; line?: string; summit?: string } = {}) {
  const id = `m${++clipSeq}`;
  const tile = o.tile ?? C.inkText, line = o.line ?? C.paper, summit = o.summit ?? C.greenL;
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s / 32)})"><defs><clipPath id="${id}"><rect width="32" height="32" rx="${BRAND.tileRadius}"/></clipPath></defs><rect width="32" height="32" rx="${BRAND.tileRadius}" fill="${tile}"/><g clip-path="url(#${id})" fill="none" stroke="${line}" stroke-width="${BRAND.strokeWidth}" stroke-linejoin="round">${BRAND.contours.map((d) => `<path d="${d}"/>`).join("")}</g><path d="${BRAND.summit}" fill="${summit}"/></g>`;
}

export const TRACK = 0.18; // --tracking-brand
/** Mark + wordmark; height h = mark side. Returns svg and width. */
export function lockup(x: number, y: number, h: number, theme: "dark" | "light") {
  const size = h * 0.6, gap = h * 0.42;
  const w = h + gap + measure(BRAND.name, size, "semibold", TRACK) - TRACK * size;
  const m = theme === "dark" ? mark(x, y, h, { tile: C.fg, line: C.ink, summit: C.green }) : mark(x, y, h);
  return { svg: m + text(x + h + gap, y + h * 0.5 + size * 0.36, BRAND.name, { size, fill: theme === "dark" ? C.fg : C.inkText, tracking: TRACK }), w };
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- terrain

export type Land = (u: number, v: number) => number;
/** A smooth synthetic landscape; u, v in units of the frame height. */
export function landscape(seed: number, aspect: number, peaks = 6): Land {
  const r = rng(seed);
  const g = Array.from({ length: peaks }, (_, i) => ({ x: (0.1 + r() * 0.8) * aspect, y: 0.1 + r() * 0.8, s: 0.09 + r() * 0.2, h: i === 0 ? 1.2 : r() < 0.18 ? -0.45 : 0.3 + r() * 0.7 }));
  const ph = r() * 6, ph2 = r() * 6;
  return (u, v) => 60 * g.reduce((a, p) => a + p.h * Math.exp(-((u - p.x) ** 2 + (v - p.y) ** 2) / (2 * p.s * p.s)), 0) + 2.2 * Math.sin(u * 8 + ph) * Math.cos(v * 6 + ph2) + 8 * v;
}

export function pathD(pts: XY[], closed: boolean) {
  return pts.map(([x, y], i) => `${i ? "L" : "M"}${n(x)} ${n(y)}`).join("") + (closed ? "Z" : "");
}

export interface Field { minor: string[]; index: string[]; summit: string[]; peak: XY; land: Land; indexLines: { pts: XY[]; k: number; closed: boolean }[] }
/** Contour lines over a w × h frame; ~`levels` lines from lowest to highest point. */
export function field(seed: number, w: number, h: number, o: { levels?: number; cell?: number; peaks?: number; land?: Land } = {}): Field {
  const cell = o.cell ?? Math.max(4, Math.round(Math.max(w, h) / 220));
  const land = o.land ?? landscape(seed, w / h, o.peaks);
  const gw = Math.ceil(w / cell) + 3, gh = Math.ceil(h / cell) + 3;
  const data = new Float32Array(gw * gh);
  let mn = Infinity, mx = -Infinity, peak: XY = [0, 0];
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const v = land(((i - 1) * cell) / h, ((j - 1) * cell) / h);
    data[j * gw + i] = v;
    if (v < mn) mn = v;
    if (v > mx) { mx = v; peak = [(i - 1) * cell, (j - 1) * cell]; }
  }
  const interval = (mx - mn) / (o.levels ?? 26);
  const { base, count } = levelsFor(mn, mx, interval);
  const minor: string[] = [], index: string[] = [], summit: string[] = [];
  const indexLines: Field["indexLines"] = [];
  const levels = traceContours({ z: 0, x0: 0, y0: 0, width: gw, height: gh, data } as never, base, interval, count);
  const top = levels.length ? levels[levels.length - 1].level : 0;
  for (const lvl of levels) {
    const k = Math.round((lvl.level - base) / interval);
    for (const line of lvl.lines) {
      let pts: XY[] = [];
      for (let q = 0; q < line.pts.length; q += 2) pts.push([(line.pts[q] - 1) * cell, (line.pts[q + 1] - 1) * cell]);
      pts = chaikin(simplify(pts, cell * 0.18), line.closed, 2);
      if (pts.length < 4) continue;
      const d = pathD(pts, line.closed);
      if (lvl.level === top && line.closed) summit.push(d);
      else if (k % 5 === 0) { index.push(d); indexLines.push({ pts, k, closed: line.closed }); } else minor.push(d);
    }
  }
  return { minor, index, summit, peak, land, indexLines };
}

export function drawField(f: Field, o: { minor: string; index: string; summit?: string; minorW?: number; indexW?: number; opacity?: number }) {
  const mw = o.minorW ?? 1.2, iw = o.indexW ?? 2.2;
  return `<g fill="none" stroke-linejoin="round" stroke-linecap="round"${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ""}><path d="${f.minor.join("")}" stroke="${o.minor}" stroke-width="${mw}"/><path d="${f.index.join("")}" stroke="${o.index}" stroke-width="${iw}"/></g>${o.summit ? `<path d="${f.summit.join("")}" fill="${o.summit}"/>` : ""}`;
}

export function grid(w: number, h: number, step: number, color: string, x0 = 0, y0 = 0) {
  let d = "";
  for (let x = step; x < w; x += step) d += `M${n(x0 + x)} ${n(y0)}V${n(y0 + h)}`;
  for (let y = step; y < h; y += step) d += `M${n(x0)} ${n(y0 + y)}H${n(x0 + w)}`;
  return `<path d="${d}" stroke="${color}" stroke-width="1" fill="none"/>`;
}

export function chip(x: number, y: number, label: string, o: { size?: number; fill?: string; stroke?: string; color?: string } = {}) {
  const size = o.size ?? 22, padX = size * 0.75, h = size * 1.9;
  const w = measure(label, size, "mono") + padX * 2;
  return { svg: `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(h / 2)}" fill="${o.fill ?? "none"}" stroke="${o.stroke ?? C.rule2}" stroke-width="1.5"/>${text(x + padX, y + h / 2 + size * 0.36, label, { size, fill: o.color ?? C.fg, weight: "mono" })}`, w, h };
}

export function chips(x: number, y: number, labels: string[], maxW: number, o: Parameters<typeof chip>[3] = {}, gap = 14) {
  let cx = x, cy = y, out = "", rowH = 0;
  for (const l of labels) {
    const probe = chip(0, 0, l, o);
    if (cx + probe.w > x + maxW) { cx = x; cy += probe.h + gap; }
    const c = chip(cx, cy, l, o);
    out += c.svg; cx += c.w + gap; rowH = c.h;
  }
  return { svg: out, bottom: cy + rowH };
}

export function clipBox(id: string, x: number, y: number, w: number, h: number, r = 0) {
  return `<clipPath id="${id}"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${r}"/></clipPath>`;
}

// ---------------------------------------------------------------- illustrations (dark theme, inside a box)

export interface Box { x: number; y: number; w: number; h: number }
let illoSeq = 0;
export function panel(b: Box, inner: string, o: { bg?: string; r?: number; border?: boolean } = {}) {
  const id = `p${++illoSeq}`, r = o.r ?? 18;
  return `<defs>${clipBox(id, b.x, b.y, b.w, b.h, r)}</defs><rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${n(b.h)}" rx="${r}" fill="${o.bg ?? C.panel}"/><g clip-path="url(#${id})">${inner}</g>${o.border === false ? "" : `<rect x="${n(b.x + 0.75)}" y="${n(b.y + 0.75)}" width="${n(b.w - 1.5)}" height="${n(b.h - 1.5)}" rx="${r}" fill="none" stroke="${C.rule2}" stroke-width="1.5"/>`}`;
}

export function illoContours(b: Box, seed: number, o: { labels?: boolean; grid?: boolean } = {}) {
  const f = field(seed, b.w, b.h, { levels: 30 });
  let s = `<g transform="translate(${n(b.x)} ${n(b.y)})">`;
  if (o.grid !== false) s += grid(b.w, b.h, Math.round(b.w / 8), "rgba(236,235,230,0.05)");
  s += drawField(f, { minor: C.minorDark, index: C.sand, summit: C.greenL, minorW: 1.3, indexW: 2.2 });
  if (o.labels) {
    const [px, py] = f.peak;
    s += `<circle cx="${n(px)}" cy="${n(py)}" r="5" fill="none" stroke="${C.fg}" stroke-width="1.5"/>`;
    s += text(px + 14, py - 12, "+ 142.0", { size: 18, fill: C.fg, weight: "mono" });
  }
  return panel(b, s + "</g>");
}

export function illoTerrain3D(b: Box, seed: number, o: { context?: boolean } = {}) {
  const land = landscape(seed, 1.3, 7);
  const cols = 44, rows = 32;
  const Z: number[][] = [];
  let zmin = Infinity, zmax = -Infinity;
  for (let j = 0; j <= rows; j++) { Z[j] = []; for (let i = 0; i <= cols; i++) { const z = land((i / cols) * 1.3, j / rows); Z[j][i] = z; zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); } }
  const sx = (b.w * 0.86) / (cols + rows), sy = sx * 0.52;
  const relief = b.h * 0.3, hz = relief / (zmax - zmin || 1);
  const cx = b.x + b.w / 2 - (cols - rows) * sx * 0.5, cy = b.y + b.h * 0.62 - (cols + rows) * sy * 0.5;
  const P = (i: number, j: number): XY => [cx + (i - j) * sx, cy + (i + j) * sy - (Z[j][i] - zmin) * hz];
  // painter's order: far quads first, each filled so hidden lines disappear
  const quads: [number, number][] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) quads.push([i, j]);
  quads.sort((a, b2) => a[0] + a[1] - (b2[0] + b2[1]));
  let s = "";
  // optional context: a road along one grid row and a cluster of buildings in the low ground
  // the road follows the lowest-lying grid row in the middle of the block
  let roadRow = Math.round(rows * 0.72), best = Infinity;
  for (let j = Math.round(rows * 0.3); j < Math.round(rows * 0.85); j++) { const m = Z[j].reduce((a, v) => a + v, 0) / Z[j].length; if (m < best) { best = m; roadRow = j; } }
  const bset = new Map<string, number>();
  if (o.context) {
    const r = rng(seed + 11);
    let lowI = 0, lowJ = 0, lowZ = Infinity;
    for (let j = 4; j < rows - 4; j++) for (let i = 4; i < cols - 4; i++) if (Z[j][i] < lowZ) { lowZ = Z[j][i]; lowI = i; lowJ = j; }
    for (let k = 0; k < 40; k++) {
      const i = Math.max(1, Math.min(cols - 2, lowI + Math.round((r() - 0.5) * 18))), j = Math.max(1, Math.min(rows - 2, lowJ + Math.round((r() - 0.5) * 12)));
      if (j === roadRow || j === roadRow - 1) continue;
      bset.set(`${i},${j}`, 0.6 + r() * 1.6);
    }
  }
  for (const [i, j] of quads) {
    const a = P(i, j), b1 = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    const shade = Math.max(0, Math.min(1, 0.5 + ((Z[j][i] - Z[j + 1][i + 1]) * hz) / (sy * 3)));
    const g = Math.round(20 + shade * 16);
    s += `<path d="M${n(a[0])} ${n(a[1])}L${n(b1[0])} ${n(b1[1])}L${n(c[0])} ${n(c[1])}L${n(d[0])} ${n(d[1])}Z" fill="rgb(${g},${g + 2},${g + 3})" stroke="${C.minorDark}" stroke-width="0.9"/>`;
    if (j % 4 === 0) s += `<path d="M${n(a[0])} ${n(a[1])}L${n(b1[0])} ${n(b1[1])}" stroke="${C.sand}" stroke-width="1.6"/>`;
    if (i % 4 === 0) s += `<path d="M${n(a[0])} ${n(a[1])}L${n(d[0])} ${n(d[1])}" stroke="${C.sand}" stroke-width="1.6"/>`;
    if (o.context && j === roadRow) s += `<path d="M${n(a[0])} ${n(a[1])}L${n(b1[0])} ${n(b1[1])}" stroke="#8b8f92" stroke-width="5" stroke-linecap="round"/>`;
    const bh = bset.get(`${i},${j}`);
    if (bh) {
      const lift = sy * 2.2 * bh, inset = 0.18;
      const L = (p: XY, q: XY, t: number): XY => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      const a2 = L(a, c, inset), c2 = L(c, a, inset), b2 = L(b1, d, inset), d2 = L(d, b1, inset);
      const up = (p: XY): XY => [p[0], p[1] - lift];
      const poly = (pts: XY[], fill: string) => `<path d="${pathD(pts, true)}" fill="${fill}" stroke="${C.ink}" stroke-width="0.8"/>`;
      s += poly([d2, c2, up(c2), up(d2)], "#b9b8b2") + poly([c2, b2, up(b2), up(c2)], "#8f8e89") + poly([up(a2), up(b2), up(c2), up(d2)], C.fg);
    }
  }
  // front skirt of the block
  const drop = b.h * 0.06;
  const fl: XY[] = Array.from({ length: cols + 1 }, (_, i) => P(i, rows));
  const fr: XY[] = Array.from({ length: rows + 1 }, (_, j) => P(cols, rows - j));
  const baseY = (i: number, j: number) => cy + (i + j) * sy + drop;
  const left = pathD([...fl, [cx + (cols - rows) * sx, baseY(cols, rows)], [cx - rows * sx, baseY(0, rows)]], true);
  const right = pathD([...fr, [cx + cols * sx, baseY(cols, 0)], [cx + (cols - rows) * sx, baseY(cols, rows)]], true);
  s += `<path d="${left}" fill="${C.panel2}" stroke="${C.rule2}" stroke-width="1.2"/><path d="${right}" fill="#191c1e" stroke="${C.rule2}" stroke-width="1.2"/>`;
  return panel(b, s);
}

export function illoSection(b: Box, seed: number) {
  const top: Box = { x: b.x, y: b.y, w: b.w, h: b.h * 0.6 };
  const f = field(seed, top.w, top.h, { levels: 24 });
  const cutY = top.h * 0.55;
  let s = `<g transform="translate(${n(top.x)} ${n(top.y)})">${grid(top.w, top.h, Math.round(top.w / 8), "rgba(236,235,230,0.05)")}${drawField(f, { minor: C.minorDark, index: C.sand, summit: C.greenL })}`;
  s += `<path d="M${n(top.w * 0.06)} ${n(cutY)}H${n(top.w * 0.94)}" stroke="${C.greenL}" stroke-width="3" stroke-dasharray="14 8"/>`;
  for (const [x, l] of [[top.w * 0.06, "A"], [top.w * 0.94, "A′"]] as const) s += `<circle cx="${n(x)}" cy="${n(cutY)}" r="16" fill="${C.greenL}"/>` + text(x, cutY + 7, l, { size: 19, fill: C.ink, anchor: "middle" });
  s += "</g>";
  // profile
  const pb: Box = { x: b.x + b.w * 0.07, y: b.y + b.h * 0.66, w: b.w * 0.86, h: b.h * 0.28 };
  const vals = Array.from({ length: 120 }, (_, i) => f.land(((top.w * 0.06 + (i / 119) * top.w * 0.88) / top.h), cutY / top.h));
  const mn = Math.min(...vals), mx = Math.max(...vals);
  const pts: XY[] = vals.map((v, i) => [pb.x + (i / 119) * pb.w, pb.y + pb.h - ((v - mn) / (mx - mn || 1)) * pb.h * 0.85]);
  const area = pathD(pts, false) + `L${n(pb.x + pb.w)} ${n(pb.y + pb.h)}L${n(pb.x)} ${n(pb.y + pb.h)}Z`;
  const hid = `h${++illoSeq}`;
  s += `<defs><pattern id="${hid}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V10" stroke="${C.rule2}" stroke-width="2"/></pattern></defs>`;
  s += `<path d="${area}" fill="url(#${hid})"/><path d="${pathD(pts, false)}" stroke="${C.fg}" stroke-width="2.5" fill="none"/><path d="M${n(pb.x)} ${n(pb.y + pb.h)}H${n(pb.x + pb.w)}" stroke="${C.subtle}" stroke-width="1.5"/>`;
  for (let i = 0; i <= 4; i++) s += `<path d="M${n(pb.x + (i / 4) * pb.w)} ${n(pb.y + pb.h)}v8" stroke="${C.subtle}" stroke-width="1.5"/>` + text(pb.x + (i / 4) * pb.w, pb.y + pb.h + 30, `${i * 50} m`, { size: 16, fill: C.subtle, weight: "mono", anchor: "middle" });
  return panel(b, s);
}

/** Hillshade raster on the left, vector linework on the right, a swipe handle between them. */
export function illoCompare(b: Box, seed: number) {
  const f = field(seed, b.w, b.h, { levels: 22 });
  const cell = Math.max(4, Math.round(b.w / 160));
  const r = rng(seed + 3);
  // gradient range for a normalised hillshade
  let gmax = 1e-6;
  for (let y = 0; y < b.h; y += cell * 4) for (let x = 0; x < b.w * 0.5; x += cell * 4) gmax = Math.max(gmax, Math.abs(f.land(x / b.h, y / b.h) - f.land((x + cell) / b.h, (y + cell) / b.h)));
  // field parcels: rotated rectangles of slightly different crops
  const parcels = Array.from({ length: 26 }, () => ({ x: r() * b.w * 0.5, y: r() * b.h, w: 30 + r() * 90, h: 20 + r() * 70, t: r() }));
  const tint = (x: number, y: number) => { for (const p of parcels) if (x > p.x && x < p.x + p.w && y > p.y && y < p.y + p.h) return p.t; return -1; };
  let raster = "";
  for (let y = 0; y < b.h; y += cell) for (let x = 0; x < b.w * 0.5 + cell; x += cell) {
    const z = f.land(x / b.h, y / b.h), zd = f.land((x + cell) / b.h, (y + cell) / b.h);
    const shade = Math.max(0, Math.min(1, 0.5 + ((z - zd) / gmax) * 0.5));
    const hgt = Math.max(0, Math.min(1, (z - 5) / 70));
    const pt = tint(x, y), noise = (r() - 0.5) * 14;
    let rr = 52 + 40 * hgt, gg = 66 + 30 * hgt, bb = 44 + 14 * hgt;
    if (pt >= 0) { rr = pt < 0.4 ? 112 : pt < 0.7 ? 86 : 132; gg = pt < 0.4 ? 116 : pt < 0.7 ? 104 : 118; bb = pt < 0.4 ? 70 : pt < 0.7 ? 58 : 86; }
    const k = 0.55 + shade * 0.75;
    raster += `<rect x="${x}" y="${y}" width="${cell + 0.6}" height="${cell + 0.6}" fill="rgb(${Math.round(Math.min(255, rr * k + noise))},${Math.round(Math.min(255, gg * k + noise))},${Math.round(Math.min(255, bb * k + noise))})"/>`;
  }
  const half = b.w * 0.5;
  const cid = `c${++illoSeq}`;
  let s = `<g transform="translate(${n(b.x)} ${n(b.y)})"><defs>${clipBox(cid, half, 0, half, b.h)}</defs>${raster}<g clip-path="url(#${cid})"><rect x="${n(half)}" width="${n(half)}" height="${n(b.h)}" fill="${C.panel}"/>${grid(b.w, b.h, Math.round(b.w / 8), "rgba(236,235,230,0.05)")}${drawField(f, { minor: C.minorDark, index: C.sand, summit: C.greenL })}</g>`;
  s += `<path d="M${n(half)} 0V${n(b.h)}" stroke="${C.fg}" stroke-width="3"/><circle cx="${n(half)}" cy="${n(b.h / 2)}" r="26" fill="${C.fg}"/><path d="M${n(half - 9)} ${n(b.h / 2 - 8)}l-8 8 8 8M${n(half + 9)} ${n(b.h / 2 - 8)}l8 8-8 8" stroke="${C.ink}" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  const lab = (x: number, l: string) => { const w = measure(l, 17, "mono") + 26; return `<rect x="${n(x)}" y="22" width="${n(w)}" height="36" rx="8" fill="rgba(14,16,17,0.78)"/>` + text(x + 13, 46, l, { size: 17, fill: C.fg, weight: "mono" }); };
  s += lab(22, "IMAGERY A") + lab(half + 22, "IMAGERY B") + "</g>";
  return panel(b, s);
}

export function illoExport(b: Box) {
  const layers: [string, string][] = [["CONTOUR_INDEX", C.sand], ["CONTOUR_MINOR", C.minorDark], ["CONTOUR_LABELS", C.muted], ["BUILDINGS", C.fg], ["ROADS_MAJOR", "#8b8f92"], ["ROADS_MINOR", "#5b6064"], ["WATER", "#6f9fb8"], ["VEGETATION", C.greenL], ["TREES", C.green], ["AREA_BOUNDARY", C.greenL]];
  const pad = b.w * 0.06, rowH = Math.min(52, (b.h - pad * 2 - 70) / layers.length);
  let s = text(b.x + pad, b.y + pad + 26, "site_plan.dxf", { size: 26, fill: C.fg, weight: "mono" }) + text(b.x + b.w - pad, b.y + pad + 26, "LAYERS", { size: 18, fill: C.subtle, weight: "mono", anchor: "end", tracking: 0.12 });
  s += `<path d="M${n(b.x + pad)} ${n(b.y + pad + 48)}H${n(b.x + b.w - pad)}" stroke="${C.rule2}" stroke-width="1.5"/>`;
  layers.forEach(([name, col], i) => {
    const y = b.y + pad + 70 + i * rowH;
    s += `<rect x="${n(b.x + pad)}" y="${n(y + rowH * 0.22)}" width="${n(rowH * 0.56)}" height="${n(rowH * 0.56)}" rx="4" fill="${col}"/>`;
    s += text(b.x + pad + rowH * 0.95, y + rowH * 0.66, name, { size: Math.min(22, rowH * 0.46), fill: C.fg, weight: "mono" });
    s += `<path d="M${n(b.x + b.w - pad - 40)} ${n(y + rowH * 0.5)}h16M${n(b.x + b.w - pad - 32)} ${n(y + rowH * 0.5 - 8)}v16" stroke="${C.subtle}" stroke-width="0"/>`;
    s += `<circle cx="${n(b.x + b.w - pad - 10)}" cy="${n(y + rowH * 0.5)}" r="5" fill="${C.greenL}"/>`;
  });
  return panel(b, s);
}

/** A street grid with buildings set back inside each block; some blocks stay green. */
export function urban(b: Box, seed: number, o: { angle?: number; block?: number; fill?: string; opacity?: number; parks?: boolean } = {}) {
  const r = rng(seed);
  const ang = o.angle ?? -8, blk = o.block ?? Math.min(b.w, b.h) / 5, street = blk * 0.16;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, span = Math.hypot(b.w, b.h);
  let bld = "", park = "";
  for (let gy = -span / 2; gy < span / 2; gy += blk) for (let gx = -span / 2; gx < span / 2; gx += blk) {
    const bx = gx + street / 2, by = gy + street / 2, bw = blk - street, bh = blk - street;
    const roll = r();
    if (o.parks !== false && roll < 0.08) { park += `M${n(bx)} ${n(by)}h${n(bw)}v${n(bh)}h${n(-bw)}z`; continue; }
    if (roll < 0.14) continue;
    // split the block into 1-3 plots along a random direction; each plot gets a building with a setback
    const parts = 1 + Math.floor(r() * 3), vertical = r() < 0.5;
    for (let k = 0; k < parts; k++) {
      const pw = vertical ? bw / parts : bw, ph = vertical ? bh : bh / parts;
      const ox = bx + (vertical ? k * pw : 0), oy = by + (vertical ? 0 : k * ph);
      const sb = Math.min(pw, ph) * (0.1 + r() * 0.1);
      const w = (pw - sb * 2) * (0.7 + r() * 0.3), h = (ph - sb * 2) * (0.6 + r() * 0.4);
      if (parts === 1 && r() < 0.5) {
        // perimeter block with a courtyard
        const t2 = Math.min(w, h) * 0.28;
        bld += `M${n(ox + sb)} ${n(oy + sb)}h${n(w)}v${n(h)}h${n(-w)}z M${n(ox + sb + t2)} ${n(oy + sb + t2)}v${n(h - t2 * 2)}h${n(w - t2 * 2)}v${n(-(h - t2 * 2))}z`;
      } else bld += `M${n(ox + sb)} ${n(oy + sb)}h${n(w)}v${n(h)}h${n(-w)}z`;
    }
  }
  const t = `rotate(${ang} ${n(cx)} ${n(cy)}) translate(${n(cx)} ${n(cy)})`;
  return `<g transform="${t}"${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ""}><path d="${park}" fill="rgba(134,173,143,0.22)"/><path d="${bld}" fill="${o.fill ?? C.fg}" fill-rule="evenodd"/></g>`;
}

export function sunPath(cx: number, cy: number, r: number) {
  let s = `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="none" stroke="${C.rule2}" stroke-width="1.5"/>`;
  for (const k of [0.33, 0.66]) s += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r * k)}" fill="none" stroke="${C.rule}" stroke-width="1.2"/>`;
  s += `<path d="M${n(cx - r)} ${n(cy)}H${n(cx + r)}M${n(cx)} ${n(cy - r)}V${n(cy + r)}" stroke="${C.rule}" stroke-width="1.2"/>`;
  const arcs: [number, string, number][] = [[0.78, C.sand, 2.6], [0.52, C.sandD, 2], [0.26, C.minorDark, 2]];
  for (const [k, col, w] of arcs) {
    const pts: XY[] = Array.from({ length: 40 }, (_, i) => { const a = Math.PI * (0.08 + 0.84 * (i / 39)); return [cx - Math.cos(a) * r * 0.92, cy + r * 0.25 - Math.sin(a) * r * k]; });
    s += `<path d="${pathD(pts, false)}" stroke="${col}" stroke-width="${w}" fill="none"/>`;
    const m = pts[20];
    if (k === 0.78) s += `<circle cx="${n(m[0])}" cy="${n(m[1])}" r="${n(r * 0.07)}" fill="${C.greenL}"/>`;
  }
  for (const [l, dx, dy] of [["N", 0, -1], ["E", 1, 0], ["S", 0, 1], ["W", -1, 0]] as const) s += text(cx + dx * (r + 24), cy + dy * (r + 24) + 7, l, { size: 20, fill: C.subtle, weight: "mono", anchor: "middle" });
  return s;
}

export function illoAnalysis(b: Box, seed: number, focus: "board" | "sun" = "board") {
  if (focus === "sun") return panel(b, sunPath(b.x + b.w / 2, b.y + b.h / 2, Math.min(b.w, b.h) * 0.36));
  const half = b.w / 2;
  // left: figure-ground with walk rings
  let s = `<rect x="${n(b.x)}" y="${n(b.y)}" width="${n(half)}" height="${n(b.h)}" fill="${C.panel2}"/>`;
  const lid = `u${++illoSeq}`;
  s += `<defs>${clipBox(lid, b.x, b.y, half, b.h)}</defs><g clip-path="url(#${lid})">${urban({ x: b.x, y: b.y, w: half, h: b.h }, seed, { block: half / 2.6, opacity: 0.9 })}</g>`;
  const cx = b.x + half / 2, cy = b.y + b.h / 2;
  for (const k of [0.16, 0.3, 0.44]) s += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(b.h * k)}" fill="none" stroke="${C.greenL}" stroke-width="2.5" stroke-dasharray="10 7"/>`;
  s += `<circle cx="${n(cx)}" cy="${n(cy)}" r="9" fill="${C.greenL}"/>`;
  // right: sun path
  s += sunPath(b.x + half * 1.5, b.y + b.h / 2, Math.min(half, b.h) * 0.33);
  s += `<path d="M${n(b.x + half)} ${n(b.y)}V${n(b.y + b.h)}" stroke="${C.rule2}" stroke-width="1.5"/>`;
  return panel(b, s);
}

/** Small line glyph for a format kind. */
export function formatGlyph(kind: string, x: number, y: number, s: number) {
  const st = `stroke="${C.muted}" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"`;
  const P = (d: string) => `<path d="${d}" ${st}/>`;
  const u = s / 10;
  const m = (a: number, b: number) => `${n(x + a * u)} ${n(y + b * u)}`;
  switch (kind) {
    case "CAD": return P(`M${m(0, 10)}L${m(4, 2)}L${m(10, 6)}M${m(4, 2)}L${m(4, 10)}M${m(0, 6)}H${n(x + 10 * u)}`);
    case "Sheet": return P(`M${m(0, 0)}H${n(x + 10 * u)}V${n(y + 10 * u)}H${n(x)}Z M${m(5.5, 7)}H${n(x + 10 * u)}M${m(5.5, 7)}V${n(y + 10 * u)}`);
    case "Vector": return P(`M${m(0, 9)}C${m(3, 0)} ${m(7, 10)} ${m(10, 1)}`) + `<circle cx="${n(x)}" cy="${n(y + 9 * u)}" r="${n(u * 0.8)}" fill="${C.muted}"/><circle cx="${n(x + 10 * u)}" cy="${n(y + u)}" r="${n(u * 0.8)}" fill="${C.muted}"/>`;
    case "3D print": case "3D": return P(`M${m(5, 0)}L${m(10, 2.5)}V${n(y + 7.5 * u)}L${m(5, 10)}L${m(0, 7.5)}V${n(y + 2.5 * u)}Z M${m(0, 2.5)}L${m(5, 5)}L${m(10, 2.5)}M${m(5, 5)}V${n(y + 10 * u)}`);
    case "BIM": return P(`M${m(0, 10)}V${n(y + 4 * u)}L${m(5, 0)}L${m(10, 4)}V${n(y + 10 * u)}Z M${m(3.5, 10)}V${n(y + 6.5 * u)}H${n(x + 6.5 * u)}V${n(y + 10 * u)}`);
    case "GIS": return P(`M${m(5, 10)}C${m(1, 6)} ${m(0, 4.5)} ${m(0, 3.5)}C${m(0, 0.5)} ${m(2.5, -0.5)} ${m(5, -0.5)}C${m(7.5, -0.5)} ${m(10, 0.5)} ${m(10, 3.5)}C${m(10, 4.5)} ${m(9, 6)} ${m(5, 10)}Z`) + `<circle cx="${n(x + 5 * u)}" cy="${n(y + 3.5 * u)}" r="${n(u * 1.3)}" ${st}/>`;
    default: return "";
  }
}

export function illoFormats(b: Box) {
  const items: [string, string][] = [["DXF 2D", "CAD"], ["DXF 3D", "CAD"], ["PDF", "Sheet"], ["SVG", "Vector"], ["STL", "3D print"], ["OBJ", "3D"], ["IFC", "BIM"], ["GeoJSON", "GIS"]];
  const cols = 4, gap = 16, pad = 28;
  const cw = (b.w - pad * 2 - gap * (cols - 1)) / cols, ch = (b.h - pad * 2 - gap) / 2;
  let s = "";
  items.forEach(([f, k], i) => {
    const x = b.x + pad + (i % cols) * (cw + gap), y = b.y + pad + Math.floor(i / cols) * (ch + gap);
    s += `<rect x="${n(x)}" y="${n(y)}" width="${n(cw)}" height="${n(ch)}" rx="14" fill="${C.panel2}" stroke="${C.rule2}" stroke-width="1.5"/>`;
    s += formatGlyph(k, x + 22, y + 24, Math.min(ch * 0.34, cw * 0.32));
    s += text(x + 20, y + ch - 50, f, { size: Math.min(34, cw * 0.17), fill: C.fg });
    s += text(x + 20, y + ch - 20, k.toUpperCase(), { size: 15, fill: i === 6 ? C.greenL : C.subtle, weight: "mono", tracking: 0.12 });
  });
  return panel(b, s, { bg: C.panel });
}

export function illoWorkflow(b: Box) {
  const steps = ["Pick the site", "Tune the layers", "Cut and analyse", "Export"];
  const pad = 30, rowH = (b.h - pad * 2) / steps.length;
  let s = `<path d="M${n(b.x + pad + 26)} ${n(b.y + pad + rowH * 0.5)}V${n(b.y + pad + rowH * 3.5)}" stroke="${C.rule2}" stroke-width="2" stroke-dasharray="6 7"/>`;
  steps.forEach((t, i) => {
    const y = b.y + pad + i * rowH + rowH * 0.5;
    s += `<circle cx="${n(b.x + pad + 26)}" cy="${n(y)}" r="26" fill="${i === 3 ? C.greenL : C.panel2}" stroke="${i === 3 ? C.greenL : C.rule2}" stroke-width="1.5"/>` + text(b.x + pad + 26, y + 8, `${i + 1}`, { size: 22, fill: i === 3 ? C.ink : C.fg, weight: "mono", anchor: "middle" });
    s += text(b.x + pad + 76, y + 11, t, { size: Math.min(34, b.w * 0.06), fill: C.fg });
  });
  return panel(b, s);
}

/** Contours with building footprints and a plot outline (architects, developers). */
export function illoSitePlan(b: Box, seed: number, rings = false) {
  const f = field(seed, b.w, b.h, { levels: 24 });
  let s = `<g transform="translate(${n(b.x)} ${n(b.y)})">${grid(b.w, b.h, Math.round(b.w / 8), "rgba(236,235,230,0.05)")}${drawField(f, { minor: C.minorDark, index: C.sand })}`;
  const px = b.w * 0.36, py = b.h * 0.32, pw = b.w * 0.3, ph = b.h * 0.34;
  const plot = `M${n(px)} ${n(py + ph * 0.1)}L${n(px + pw * 0.86)} ${n(py)}L${n(px + pw)} ${n(py + ph * 0.92)}L${n(px + pw * 0.08)} ${n(py + ph)}Z`;
  const mid = `k${++illoSeq}`;
  s += `<defs><mask id="${mid}" maskUnits="userSpaceOnUse" x="0" y="0" width="${n(b.w)}" height="${n(b.h)}"><rect width="${n(b.w)}" height="${n(b.h)}" fill="#fff"/><path d="${plot}" fill="#000" stroke="#000" stroke-width="${n(b.w * 0.05)}"/></mask></defs>`;
  s += `<g mask="url(#${mid})">${urban({ x: 0, y: 0, w: b.w, h: b.h }, seed, { block: b.w / 4.2, opacity: 0.5, angle: -14, fill: C.muted })}</g>`;
  s += `<path d="${plot}" fill="rgba(134,173,143,0.16)" stroke="${C.greenL}" stroke-width="3"/>`;
  if (rings) for (const k of [0.22, 0.36]) s += `<circle cx="${n(px + pw / 2)}" cy="${n(py + ph / 2)}" r="${n(b.h * k)}" fill="none" stroke="${C.greenL}" stroke-width="2" stroke-dasharray="10 7" opacity="0.8"/>`;
  return panel(b, s + "</g>");
}

/** Coordinate grid with a georeferenced crosshair (engineers, surveyors). */
export function illoCoordinates(b: Box, seed: number) {
  const f = field(seed, b.w, b.h, { levels: 26 });
  const step = Math.round(b.w / 5);
  let s = `<g transform="translate(${n(b.x)} ${n(b.y)})">${drawField(f, { minor: C.minorDark, index: C.sand, opacity: 0.9 })}${grid(b.w, b.h, step, "rgba(236,235,230,0.16)")}`;
  for (let i = 1; i * step < b.w; i++) s += text(i * step + 8, 28, `${484 + i}`, { size: 16, fill: C.muted, weight: "mono" });
  for (let j = 1; j * step < b.h; j++) s += text(10, j * step - 8, `${4618 - j}`, { size: 16, fill: C.muted, weight: "mono" });
  const cx = step * 2, cy = step * 2;
  s += `<circle cx="${cx}" cy="${cy}" r="20" fill="none" stroke="${C.greenL}" stroke-width="3"/><path d="M${cx - 34} ${cy}h68M${cx} ${cy - 34}v68" stroke="${C.greenL}" stroke-width="2.5"/>`;
  const lab = "UTM 38N · WGS 84";
  s += `<rect x="${cx + 34}" y="${cy + 26}" width="${n(measure(lab, 18, "mono") + 28)}" height="40" rx="8" fill="rgba(14,16,17,0.85)" stroke="${C.rule2}"/>` + text(cx + 48, cy + 52, lab, { size: 18, fill: C.fg, weight: "mono" });
  return panel(b, s + "</g>");
}

export function illoAudience(b: Box) {
  const roles: [string, string][] = [["Architects", "Site base, sections, sheets"], ["Engineers", "Terrain, slopes, earthworks"], ["Surveyors", "UTM-referenced linework"], ["Developers", "Plot screening, context"]];
  const pad = 28, gap = 16, ch = (b.h - pad * 2 - gap * 3) / 4;
  let s = "";
  roles.forEach(([t, d], i) => {
    const y = b.y + pad + i * (ch + gap);
    s += `<rect x="${n(b.x + pad)}" y="${n(y)}" width="${n(b.w - pad * 2)}" height="${n(ch)}" rx="14" fill="${C.panel2}" stroke="${C.rule2}" stroke-width="1.5"/>`;
    s += `<rect x="${n(b.x + pad)}" y="${n(y)}" width="6" height="${n(ch)}" rx="3" fill="${C.greenL}"/>`;
    s += text(b.x + pad + 30, y + ch * 0.45, t, { size: Math.min(32, ch * 0.3), fill: C.fg }) + text(b.x + pad + 30, y + ch * 0.45 + Math.min(32, ch * 0.3) * 1.15, d, { size: Math.min(20, ch * 0.19), fill: C.muted, weight: "regular" });
  });
  return panel(b, s);
}

export type Illo = "contours" | "contours-labels" | "terrain3d" | "section" | "compare" | "export" | "analysis" | "sun" | "formats" | "workflow" | "siteplan" | "siteplan-rings" | "coordinates" | "audience";
export function illo(kind: Illo, b: Box, seed: number) {
  switch (kind) {
    case "contours": return illoContours(b, seed);
    case "contours-labels": return illoContours(b, seed, { labels: true });
    case "terrain3d": return illoTerrain3D(b, seed);
    case "section": return illoSection(b, seed);
    case "compare": return illoCompare(b, seed);
    case "export": return illoExport(b);
    case "analysis": return illoAnalysis(b, seed);
    case "sun": return illoAnalysis(b, seed, "sun");
    case "formats": return illoFormats(b);
    case "workflow": return illoWorkflow(b);
    case "siteplan": return illoSitePlan(b, seed);
    case "siteplan-rings": return illoSitePlan(b, seed, true);
    case "coordinates": return illoCoordinates(b, seed);
    case "audience": return illoAudience(b);
  }
}

// ---------------------------------------------------------------- output

const written: { file: string; w: number; h: number }[] = [];
async function save(rel: string, svg: string, w: number, h: number, o: { png?: boolean; svgFile?: boolean } = {}) {
  const base = path.join(OUT, rel);
  mkdirSync(path.dirname(base), { recursive: true });
  if (o.svgFile !== false) writeFileSync(`${base}.svg`, svg);
  if (o.png !== false) {
    await sharp(Buffer.from(svg), { density: 72 }).resize(w, h).png({ compressionLevel: 9 }).toFile(`${base}.png`);
    written.push({ file: `${rel}.png`, w, h });
  }
}

// ---------------------------------------------------------------- logos

async function logos() {
  const M = 1024;
  await save("logos/topoluma-mark", markSvg({ size: M }), M, M);
  await save("logos/topoluma-mark-inverse", markSvg({ size: M, tile: C.fg, line: C.ink, summit: C.green }), M, M);
  for (const theme of ["light", "dark"] as const) {
    const h = 200, probe = lockup(0, 0, h, theme), pad = 40;
    const W = Math.ceil(probe.w + pad * 2), H = h + pad * 2;
    await save(`logos/topoluma-logo-horizontal${theme === "dark" ? "-inverse" : ""}`, doc(W, H, lockup(pad, pad, h, theme).svg), W, H);
  }
  for (const [name, bg, theme] of [["topoluma-logo-on-dark", C.ink, "dark"], ["topoluma-logo-on-light", C.paper, "light"]] as const) {
    const W = 2000, H = 1000, h = 220, l = lockup(0, 0, h, theme);
    await save(`logos/${name}`, doc(W, H, lockup((W - l.w) / 2, (H - h) / 2, h, theme).svg, bg), W, H);
  }
  // square icon (full bleed, no transparency) for app stores, directories and avatars
  await save("logos/topoluma-icon-square", doc(M, M, mark(M * 0.19, M * 0.19, M * 0.62), C.paper), M, M);
  await save("logos/topoluma-icon-square-dark", doc(M, M, mark(M * 0.19, M * 0.19, M * 0.62, { tile: C.fg, line: C.ink, summit: C.green }), C.ink), M, M);
  // favicons
  const fav = (s: number) => markSvg({ size: s });
  for (const s of [16, 32, 48, 180, 192, 512]) await save(`logos/favicon/favicon-${s}`, fav(s), s, s, { svgFile: false });
  writeFileSync(path.join(OUT, "logos/favicon/favicon.svg"), markSvg({ size: 32 }));
  execFileSync("convert", ["favicon-16.png", "favicon-32.png", "favicon-48.png", "favicon.ico"], { cwd: path.join(OUT, "logos/favicon") });
}

// ---------------------------------------------------------------- profile images

function profile(S: number, theme: "dark" | "light") {
  const bg = theme === "dark" ? C.ink : C.paper;
  const f = field(11, S, S, { levels: 22 });
  const bgLines = drawField(f, theme === "dark" ? { minor: "#1f2224", index: "#2c2925", minorW: S / 700, indexW: S / 420 } : { minor: "#e8e4da", index: "#ddd5c4", minorW: S / 700, indexW: S / 420 });
  const s = S * 0.6, o = (S - s) / 2;
  const m = theme === "dark" ? mark(o, o, s, { tile: C.fg, line: C.ink, summit: C.green }) : mark(o, o, s);
  return doc(S, S, bgLines + m, bg, "TOPOLUMA profile image");
}

async function profiles() {
  const sizes: [string, number][] = [["instagram-profile", 1080], ["facebook-profile", 720], ["linkedin-logo", 400], ["youtube-profile", 800], ["x-profile", 400], ["tiktok-profile", 720], ["pinterest-profile", 600]];
  for (const theme of ["dark", "light"] as const) {
    await save(`profile-images/profile-master-${theme}`, profile(1080, theme), 1080, 1080);
    for (const [name, s] of sizes) await save(`profile-images/${theme}/${name}-${s}`, profile(s, theme), s, s, { svgFile: false });
  }
}

// ---------------------------------------------------------------- banners

export function bannerBg(W: number, H: number, seed: number, o: { levels?: number } = {}) {
  const f = field(seed, W, H, { levels: o.levels ?? 34, peaks: 8 });
  return grid(W, H, Math.round(H / 4), "rgba(236,235,230,0.035)") + drawField(f, { minor: C.minorDark, index: C.sand, minorW: Math.max(1, H / 500), indexW: Math.max(1.6, H / 280) });
}

/** A darkened band behind text so it stays legible over contour lines. */
export function scrim(x: number, y: number, w: number, h: number, dir: "left" | "center" | "down" = "left") {
  const id = `s${++illoSeq}`;
  if (dir === "center") {
    return `<defs><radialGradient id="${id}" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${C.ink}" stop-opacity="0.95"/><stop offset="0.6" stop-color="${C.ink}" stop-opacity="0.85"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0"/></radialGradient></defs><ellipse cx="${n(x + w / 2)}" cy="${n(y + h / 2)}" rx="${n(w / 2)}" ry="${n(h / 2)}" fill="url(#${id})"/>`;
  }
  const vert = dir === "down";
  const stops = vert ? `<stop offset="0" stop-color="${C.ink}" stop-opacity="0"/><stop offset="0.15" stop-color="${C.ink}" stop-opacity="0.9"/><stop offset="0.85" stop-color="${C.ink}" stop-opacity="0.9"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0"/>` : `<stop offset="0" stop-color="${C.ink}" stop-opacity="0.96"/><stop offset="0.7" stop-color="${C.ink}" stop-opacity="0.85"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0"/>`;
  return `<defs><linearGradient id="${id}" x1="0" x2="${vert ? 0 : 1}" y1="0" y2="${vert ? 1 : 0}">${stops}</linearGradient></defs><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="url(#${id})"/>`;
}

const TAGLINE = "Terrain intelligence for every site";
const SUBLINE = "Contours · terrain · sections · analysis → DXF, PDF, IFC, STL";

/** Centered lockup + tagline + URL inside a safe area. */
function bannerContent(cx: number, cy: number, scale: number) {
  const h = 96 * scale, l = lockup(0, 0, h, "dark");
  const top = cy - h * 1.15;
  let s = lockup(cx - l.w / 2, top, h, "dark").svg;
  s += text(cx, top + h + 70 * scale, TAGLINE, { size: 46 * scale, fill: C.fg, anchor: "middle", tracking: -0.02 });
  s += text(cx, top + h + 118 * scale, "topoluma.com", { size: 26 * scale, fill: C.greenL, weight: "mono", anchor: "middle", tracking: 0.04 });
  return s;
}

async function banners() {
  // Facebook cover: 1640×624; mobile crops to the central ~1230 px, so content stays central.
  {
    const W = 1640, H = 624;
    await save("banners/facebook-cover-1640x624", doc(W, H, bannerBg(W, H, 21) + scrim(W * 0.16, H * 0.06, W * 0.68, H * 0.88, "center") + bannerContent(W / 2, H * 0.56, 1), C.ink), W, H);
  }
  // LinkedIn company cover: 1128×191 (logo overlaps the lower left on mobile); 2x for sharpness.
  for (const k of [1, 2]) {
    const W = 1128 * k, H = 191 * k;
    const tx = W * 0.4;
    let s = bannerBg(W, H, 22, { levels: 18 }) + scrim(tx - 60 * k, 0, W - tx + 60 * k, H, "left");
    s += text(tx, H * 0.47, TAGLINE, { size: 34 * k, fill: C.fg, tracking: -0.02 });
    s += text(tx, H * 0.47 + 40 * k, SUBLINE, { size: 17 * k, fill: C.muted, weight: "mono" });
    await save(`banners/linkedin-cover-1128x191${k === 2 ? "@2x" : ""}`, doc(W, H, s, C.ink), W, H);
  }
  // X header: 1500×500 (avatar covers the lower left), content right of centre.
  {
    const W = 1500, H = 500;
    let s = bannerBg(W, H, 23) + scrim(W * 0.4, 0, W * 0.6, H, "left");
    const l = lockup(W * 0.45, H * 0.26, 70, "dark");
    s += l.svg + text(W * 0.45, H * 0.26 + 140, TAGLINE, { size: 40, fill: C.fg, tracking: -0.02 }) + text(W * 0.45, H * 0.26 + 190, "topoluma.com", { size: 24, fill: C.greenL, weight: "mono" });
    await save("banners/x-header-1500x500", doc(W, H, s, C.ink), W, H);
  }
  // YouTube: 2560×1440, everything essential inside the 1546×423 safe area in the centre.
  {
    const W = 2560, H = 1440;
    // The lockup, tagline and URL block is about 290 px tall at this scale and is centred on the
    // middle of the image, so it sits inside the 1546×423 "all devices" area (y 508–932) with margin.
    await save("banners/youtube-banner-2560x1440", doc(W, H, bannerBg(W, H, 24, { levels: 40 }) + scrim((W - 1900) / 2, (H - 620) / 2, 1900, 620, "center") + bannerContent(W / 2, H / 2, 1.3), C.ink), W, H);
  }
  // Pinterest profile cover: 16:9.
  {
    const W = 1600, H = 900;
    await save("banners/pinterest-cover-1600x900", doc(W, H, bannerBg(W, H, 25) + scrim(W * 0.12, H * 0.2, W * 0.76, H * 0.6, "center") + bannerContent(W / 2, H * 0.53, 1.1), C.ink), W, H);
  }
}

// ---------------------------------------------------------------- posts

interface Post { id: number; eyebrow: string; head: string[]; sub: string; illo: Illo; seed: number }
export const POSTS: Post[] = [
  { id: 1, eyebrow: "Meet TOPOLUMA", head: ["Terrain intelligence", "for every site."], sub: "Contours, terrain, buildings and analysis for any place on Earth.", illo: "contours-labels", seed: 101 },
  { id: 2, eyebrow: "Terrain visualization", head: ["Read the land before", "you draw on it."], sub: "Live 2D and 3D preview of the site in your browser.", illo: "terrain3d", seed: 102 },
  { id: 3, eyebrow: "Topographic maps", head: ["A topographic base", "for any place on Earth."], sub: "Global elevation and OpenStreetMap, in one workspace.", illo: "contours", seed: 103 },
  { id: 4, eyebrow: "Contour lines", head: ["Contours at the", "interval you need."], sub: "From 0.25 m to 100 m, with index lines and labels.", illo: "contours-labels", seed: 104 },
  { id: 5, eyebrow: "3D terrain", head: ["From contours to", "a 3D site model."], sub: "Terrain and buildings as OBJ, or watertight STL for printing.", illo: "terrain3d", seed: 105 },
  { id: 6, eyebrow: "Sections", head: ["Cut a section", "in two clicks."], sub: "Draw a line across the site, get the terrain profile.", illo: "section", seed: 106 },
  { id: 7, eyebrow: "Site analysis", head: ["Site diagrams,", "drawn from data."], sub: "Figure-ground, heights, uses, walking distance, sun and wind.", illo: "analysis", seed: 107 },
  { id: 8, eyebrow: "Sun and shadow", head: ["Sun path and shadow", "studies for your plot."], sub: "Seasonal sun paths and shadows for the real location.", illo: "sun", seed: 108 },
  { id: 9, eyebrow: "Imagery comparison", head: ["Compare imagery", "side by side."], sub: "Swipe between imagery sources over the same site.", illo: "compare", seed: 109 },
  { id: 10, eyebrow: "CAD export", head: ["DXF on named layers,", "ready for CAD."], sub: "Opens in AutoCAD, BricsCAD, ArchiCAD, Revit and Rhino.", illo: "export", seed: 110 },
  { id: 11, eyebrow: "Export formats", head: ["Eight formats.", "One ZIP."], sub: "With coordinates and data sources documented in a README.", illo: "formats", seed: 111 },
  { id: 12, eyebrow: "For architects", head: ["A site base before", "the first sketch."], sub: "Context, terrain and a plot outline in metres.", illo: "siteplan", seed: 112 },
  { id: 13, eyebrow: "For engineers and surveyors", head: ["Georeferenced in UTM,", "or a local origin."], sub: "IFC files carry their map conversion.", illo: "coordinates", seed: 113 },
  { id: 14, eyebrow: "For developers", head: ["Screen a plot", "before you commit."], sub: "Terrain, context and walking distance at a glance.", illo: "siteplan-rings", seed: 114 },
  { id: 15, eyebrow: "Get started", head: ["From a place name", "to CAD in four steps."], sub: "Free while TOPOLUMA is in beta.", illo: "workflow", seed: 115 },
];

function postHeader(x: number, y: number, W: number, pad: number, idx: string) {
  return lockup(x, y, 44, "dark").svg + text(W - pad, y + 30, idx, { size: 20, fill: C.subtle, weight: "mono", anchor: "end", tracking: 0.08 });
}

function ctaRow(x: number, y: number, w: number) {
  return `<path d="M${n(x)} ${n(y)}H${n(x + w)}" stroke="${C.rule2}" stroke-width="1.5"/>` + text(x, y + 52, "topoluma.com", { size: 26, fill: C.fg, weight: "mono" }) + text(x + w, y + 52, "Free during beta  →", { size: 22, fill: C.greenL, weight: "mono", anchor: "end" });
}

/** 1080×1350 portrait: Instagram, Facebook and LinkedIn feeds. */
function postPortrait(p: Post | null, o: { idx?: string; h?: number } = {}) {
  const W = 1080, H = o.h ?? 1350, pad = 72;
  const eyebrow = p ? p.eyebrow : "Eyebrow text";
  const head = p ? p.head : ["Headline goes here", "on two lines."];
  const sub = p ? p.sub : "One supporting sentence, about 60 characters long.";
  let s = grid(W, H, 90, "rgba(236,235,230,0.03)");
  s += postHeader(pad, pad, W, pad, o.idx ?? (p ? `${String(p.id).padStart(2, "0")} / 15` : "00 / 15"));
  s += text(pad, 250, eyebrow.toUpperCase(), { size: 22, fill: C.greenL, weight: "mono", tracking: 0.14 });
  const hl = lines(pad, 330, head, { size: 68, fill: C.fg, lh: 78 });
  s += hl.svg + text(pad, hl.bottom + 62, sub, { size: 28, fill: C.muted, weight: "regular" });
  const top = hl.bottom + 110;
  s += illo(p ? p.illo : "contours", { x: pad, y: top, w: W - pad * 2, h: H - top - 170 }, p ? p.seed : 100);
  s += ctaRow(pad, H - 128, W - pad * 2);
  return doc(W, H, s, C.ink, p ? `TOPOLUMA post ${p.id}: ${p.eyebrow}` : "TOPOLUMA post template (portrait)");
}

/** 1200×627 landscape: LinkedIn and X link-style posts. */
function postLandscape(p: Post | null) {
  const W = 1200, H = 627, pad = 56;
  const eyebrow = p ? p.eyebrow : "Eyebrow text";
  const head = p ? p.head : ["Headline goes here", "on two lines."];
  const sub = p ? p.sub : "One supporting sentence.";
  let s = lockup(pad, pad, 38, "dark").svg;
  s += text(pad, 210, eyebrow.toUpperCase(), { size: 18, fill: C.greenL, weight: "mono", tracking: 0.14 });
  const size = Math.min(50, 50 * (500 / Math.max(...head.map((l) => measure(l, 50)))));
  const hl = lines(pad, 270, head, { size, fill: C.fg, lh: size * 1.16 });
  s += hl.svg;
  // wrap the sub line to the left column
  const words = sub.split(" "); const subLines: string[] = []; let cur = "";
  for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (measure(t, 22, "regular") > 500) { subLines.push(cur); cur = w; } else cur = t; }
  if (cur) subLines.push(cur);
  subLines.forEach((l, i) => { s += text(pad, hl.bottom + 52 + i * 30, l, { size: 22, fill: C.muted, weight: "regular" }); });
  s += text(pad, H - pad, "topoluma.com  →", { size: 22, fill: C.fg, weight: "mono" });
  s += illo(p ? p.illo : "contours", { x: 620, y: pad, w: W - 620 - pad, h: H - pad * 2 }, p ? p.seed : 100);
  return doc(W, H, s, C.ink, p ? `TOPOLUMA post ${p.id} (landscape)` : "TOPOLUMA post template (landscape)");
}

/** 1080×1080 square (all feeds). */
function postSquare(p: Post | null) {
  const W = 1080, H = 1080, pad = 72;
  const head = p ? p.head : ["Headline goes here", "on two lines."];
  let s = postHeader(pad, pad, W, pad, p ? `${String(p.id).padStart(2, "0")} / 15` : "00 / 15");
  s += text(pad, 230, (p ? p.eyebrow : "Eyebrow text").toUpperCase(), { size: 22, fill: C.greenL, weight: "mono", tracking: 0.14 });
  const hl = lines(pad, 305, head, { size: 60, fill: C.fg, lh: 70 });
  s += hl.svg;
  const top = hl.bottom + 60;
  s += illo(p ? p.illo : "contours", { x: pad, y: top, w: W - pad * 2, h: H - top - 160 }, p ? p.seed : 100);
  s += ctaRow(pad, H - 120, W - pad * 2);
  return doc(W, H, s, C.ink, "TOPOLUMA post template (square)");
}

/** Light variant of the square template, for quotes and announcements. */
function postSquareLight() {
  const W = 1080, H = 1080, pad = 80;
  const f = field(131, W, H, { levels: 28 });
  let s = drawField(f, { minor: "#e3ded3", index: "#d6c8ae", minorW: 1.3, indexW: 2.2 });
  s += `<rect x="${pad}" y="${pad}" width="${W - pad * 2}" height="${H - pad * 2}" rx="24" fill="${C.surface}" stroke="${C.ruleLight}" stroke-width="2"/>`;
  s += lockup(pad + 60, pad + 60, 44, "light").svg;
  s += text(pad + 60, 380, "ANNOUNCEMENT", { size: 22, fill: C.green, weight: "mono", tracking: 0.14 });
  s += lines(pad + 60, 470, ["Your headline", "on up to three", "short lines."], { size: 72, fill: C.inkText, lh: 84 }).svg;
  s += text(pad + 60, H - pad - 60, "topoluma.com", { size: 26, fill: C.inkText, weight: "mono" }) + text(W - pad - 60, H - pad - 60, "→", { size: 30, fill: C.green, weight: "mono", anchor: "end" });
  return doc(W, H, s, C.paper, "TOPOLUMA post template (square, light)");
}

async function posts() {
  await save("post-templates/template-portrait-1080x1350", postPortrait(null), 1080, 1350);
  await save("post-templates/template-square-1080x1080", postSquare(null), 1080, 1080);
  await save("post-templates/template-square-light-1080x1080", postSquareLight(), 1080, 1080);
  await save("post-templates/linkedin-post-template-1200x627", postLandscape(null), 1200, 627);
  await save("post-templates/linkedin-post-template-1200x1200", doc(1200, 1200, `<g transform="scale(${1200 / 1080})">${postSquare(null).replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")}</g>`, C.ink), 1200, 1200);
  for (const p of POSTS) {
    const id = String(p.id).padStart(2, "0");
    await save(`post-templates/posts/portrait/post-${id}-1080x1350`, postPortrait(p), 1080, 1350);
    await save(`post-templates/posts/landscape/post-${id}-1200x627`, postLandscape(p), 1200, 627, { svgFile: false });
    // Pinterest pins are 2:3; drawn at 1080×1620 and exported at 1000×1500
    await save(`post-templates/posts/pinterest/pin-${id}-1000x1500`, postPortrait(p, { h: 1620 }).replace('width="1080" height="1620"', 'width="1000" height="1500"'), 1000, 1500, { svgFile: false });
  }
  // promotional feature graphics: 1920×1080 overview + one per key feature (16:9 for web, decks and X)
  const feats: [string, string, string[], Illo, number][] = [
    ["promo-contours", "Contour lines", ["Contours for any", "site on Earth."], "contours-labels", 201],
    ["promo-3d-terrain", "3D terrain", ["A 3D site model", "in your browser."], "terrain3d", 202],
    ["promo-sections", "Sections", ["Terrain sections", "in two clicks."], "section", 203],
    ["promo-site-analysis", "Site analysis", ["Analysis diagrams", "from real data."], "analysis", 204],
    ["promo-imagery", "Imagery comparison", ["Swipe between", "imagery sources."], "compare", 205],
    ["promo-cad-export", "CAD export", ["DXF on named layers,", "ready for CAD."], "export", 206],
  ];
  for (const [name, eb, head, kind, seed] of feats) {
    const W = 1920, H = 1080, pad = 96;
    let s = grid(W, H, 120, "rgba(236,235,230,0.03)") + lockup(pad, pad, 54, "dark").svg;
    s += text(pad, 380, eb.toUpperCase(), { size: 26, fill: C.greenL, weight: "mono", tracking: 0.14 });
    s += lines(pad, 480, head, { size: 84, fill: C.fg, lh: 96 }).svg;
    s += text(pad, H - pad, "topoluma.com  →", { size: 30, fill: C.fg, weight: "mono" });
    s += illo(kind, { x: 960, y: pad, w: W - 960 - pad, h: H - pad * 2 }, seed);
    await save(`post-templates/promo/${name}-1920x1080`, doc(W, H, s, C.ink, `TOPOLUMA — ${eb}`), W, H);
  }
  {
    const W = 1920, H = 1080, pad = 96;
    let s = bannerBg(W, H, 210, { levels: 36 }) + scrim(0, 0, W * 0.62, H, "left") + lockup(pad, pad, 60, "dark").svg;
    s += lines(pad, 420, ["Terrain intelligence", "for every site."], { size: 96, fill: C.fg, lh: 108 }).svg;
    s += text(pad, 640, "Draw an area anywhere on Earth. Get contours, terrain, buildings,", { size: 32, fill: C.muted, weight: "regular" });
    s += text(pad, 684, "sections and analysis — ready for CAD, BIM and 3D printing.", { size: 32, fill: C.muted, weight: "regular" });
    s += chips(pad, 760, ["DXF", "PDF", "SVG", "STL", "OBJ", "IFC", "GeoJSON"], 1000, { size: 24 }).svg;
    s += text(pad, H - pad, "topoluma.com  →", { size: 32, fill: C.greenL, weight: "mono" });
    await save("post-templates/promo/promo-overview-1920x1080", doc(W, H, s, C.ink, "TOPOLUMA overview"), W, H);
  }
}

// ---------------------------------------------------------------- stories (1080×1920; keep text out of the top 250 and bottom 340 px)

async function stories() {
  const W = 1080, H = 1920, pad = 80;
  const base = (seed: number) => bannerBg(W, H, seed, { levels: 40 });
  // 1. announcement
  {
    let s = base(301) + scrim(0, 200, W, 1500, "down");
    s += lockup(pad, 300, 64, "dark").svg;
    s += text(pad, 700, "NEW IN TOPOLUMA", { size: 30, fill: C.greenL, weight: "mono", tracking: 0.14 });
    s += lines(pad, 820, ["Your headline", "on two or three", "short lines."], { size: 96, fill: C.fg, lh: 108 }).svg;
    s += text(pad, 1200, "One supporting sentence about the update.", { size: 36, fill: C.muted, weight: "regular" });
    s += text(pad, 1500, "topoluma.com", { size: 40, fill: C.fg, weight: "mono" });
    await save("stories/story-announcement-1080x1920", doc(W, H, s, C.ink, "TOPOLUMA story — announcement"), W, H);
  }
  // 2. feature spotlight
  {
    let s = grid(W, H, 120, "rgba(236,235,230,0.03)") + lockup(pad, 280, 56, "dark").svg;
    s += text(pad, 470, "FEATURE", { size: 28, fill: C.greenL, weight: "mono", tracking: 0.14 });
    s += lines(pad, 570, ["Cut a section", "in two clicks."], { size: 92, fill: C.fg, lh: 104 }).svg;
    s += illoSection({ x: pad, y: 820, w: W - pad * 2, h: 720 }, 302);
    await save("stories/story-feature-1080x1920", doc(W, H, s, C.ink, "TOPOLUMA story — feature"), W, H);
  }
  // 3. call to action (leave room for a link sticker above the bottom safe zone)
  {
    let s = base(303) + `<rect x="${pad}" y="560" width="${W - pad * 2}" height="760" rx="32" fill="${C.ink}" opacity="0.92" stroke="${C.rule2}" stroke-width="2"/>`;
    s += mark(W / 2 - 80, 650, 160, { tile: C.fg, line: C.ink, summit: C.green });
    s += text(W / 2, 960, "Try TOPOLUMA free", { size: 76, fill: C.fg, anchor: "middle", tracking: -0.03 });
    s += text(W / 2, 1040, "Contours, terrain and CAD exports", { size: 36, fill: C.muted, weight: "regular", anchor: "middle" });
    s += text(W / 2, 1090, "for any place on Earth.", { size: 36, fill: C.muted, weight: "regular", anchor: "middle" });
    s += text(W / 2, 1220, "topoluma.com", { size: 44, fill: C.greenL, weight: "mono", anchor: "middle" });
    await save("stories/story-cta-1080x1920", doc(W, H, s, C.ink, "TOPOLUMA story — call to action"), W, H);
  }
}

// ---------------------------------------------------------------- YouTube thumbnails (1280×720)

function thumb(eyebrow: string, head: string[], kind: Illo, seed: number) {
  const W = 1280, H = 720, pad = 64;
  let s = lockup(pad, pad, 46, "dark").svg;
  s += text(pad, 250, eyebrow.toUpperCase(), { size: 24, fill: C.greenL, weight: "mono", tracking: 0.14 });
  const size = Math.min(78, 78 * (560 / Math.max(...head.map((l) => measure(l, 78)))));
  s += lines(pad, 340, head, { size, fill: C.fg, lh: size * 1.1 }).svg;
  s += illo(kind, { x: 690, y: pad, w: W - 690 - pad, h: H - pad * 2 }, seed);
  return doc(W, H, s, C.ink, `TOPOLUMA thumbnail — ${head.join(" ")}`);
}

async function thumbnails() {
  await save("thumbnails/youtube-thumbnail-template-1280x720", thumb("Tutorial", ["Your video", "title here"], "contours", 401), 1280, 720);
  await save("thumbnails/youtube-thumbnail-site-to-cad-1280x720", thumb("Tutorial", ["Site contours", "to CAD"], "export", 402), 1280, 720);
  await save("thumbnails/youtube-thumbnail-sections-1280x720", thumb("Walkthrough", ["Terrain sections", "in two clicks"], "section", 403), 1280, 720);
}

// ---------------------------------------------------------------- run

async function main() {
  await logos();
  await profiles();
  await banners();
  await posts();
  await stories();
  await thumbnails();
  writeFileSync(path.join(OUT, "manifest.json"), JSON.stringify({ generator: "scripts/brand/social-assets.ts", files: written }, null, 2) + "\n");
  console.log(`${written.length} PNG files in ${path.relative(ROOT, OUT)}`);
}

if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
