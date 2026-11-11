import type { XY } from "@/lib/geo/types";
import { planImages } from "./images";
import { buildingLabel, closed, dimGeometry, hatchStrokes, hipRoof, parkingRow, prismShadow, roadEdges, shadowOffset, symbolPrims, type Material, type Plan, type PlanElement, type TreeKind } from "@/lib/plan/model";
import { placeSymbol } from "@/lib/plan/symbols";

/**
 * Drawing the site plan, shared by the editor and the export: the drawing (lines and fills as
 * drawn) and the presentation (textures fixed to the ground, tree canopies, shaded roofs and soft
 * shadows from one light, over a styled copy of the surroundings). Everything is drawn in plan
 * metres through the canvas transform, so textures and shapes stay put as the view moves.
 */

export interface RenderView { cx: number; cy: number; s: number; W: number; H: number }

export interface UnderlayGroup {
  key: string;
  rings: XY[][];
  closed: boolean;
  fill?: string;
  stroke?: string;
  /** line width in screen pixels, or in metres on the ground */
  px?: number;
  m?: number;
  dash?: number[];
  alpha?: number;
}
export interface UnderText { at: XY; text: string; size: number; angle: number; color: string }

/** The surroundings for the presentation view, in plan metres. */
export interface PresentScene {
  areas: { rings: XY[][]; kind: "water" | "green" | "wood" }[];
  roads: { pts: XY[]; w: number }[];
  paths: XY[][];
  rails: XY[][];
  rivers: { pts: XY[]; w: number }[];
  buildings: { rings: XY[][]; h: number }[];
  trees: { p: XY; r: number; h: number }[];
}
export interface PresentExtras {
  parcel: XY[] | null;
  buildable: XY[][];
  /** imported files shown under the plan */
  files: UnderlayGroup[];
}

export const PX_PER_MM = 3.4;

// --- small helpers ------------------------------------------------------------------------------

function rng(seed: number) {
  let t = seed >>> 0;
  return () => { t = (t + 0x6d2b79f5) >>> 0; let x = Math.imul(t ^ (t >>> 15), 1 | t); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

function rgb(hex: string): [number, number, number] { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
function mix(hex: string, k: number) {
  // k > 1 lightens towards white, k < 1 darkens
  const [r, g, b] = rgb(hex);
  const f = (c: number) => Math.round(k >= 1 ? c + (255 - c) * Math.min(1, k - 1) : c * Math.max(0, k));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

const worldTransform = (g: CanvasRenderingContext2D, v: RenderView, dpr: number) =>
  g.setTransform(v.s * dpr, 0, 0, -v.s * dpr, (v.W / 2 - v.cx * v.s) * dpr, (v.H / 2 + v.cy * v.s) * dpr);
const screenTransform = (g: CanvasRenderingContext2D, dpr: number) => g.setTransform(dpr, 0, 0, dpr, 0, 0);

// --- images placed in the plan -------------------------------------------------------------------


/** Draw an image element through the affine that maps its pixels onto its four corners. */
function drawImageEl(g: CanvasRenderingContext2D, v: RenderView, dpr: number, e: PlanElement, alpha: number) {
  const img = e.asset ? planImages.get(e.asset) : undefined;
  const X = (p: XY) => (v.W / 2 + (p[0] - v.cx) * v.s) * dpr, Y = (p: XY) => (v.H / 2 - (p[1] - v.cy) * v.s) * dpr;
  const [p0, p1, , p3] = e.pts;
  g.save();
  if (img && img.width > 0) {
    const w = img.width, h = img.height;
    g.setTransform((X(p1) - X(p0)) / w, (Y(p1) - Y(p0)) / w, (X(p3) - X(p0)) / h, (Y(p3) - Y(p0)) / h, X(p0), Y(p0));
    g.globalAlpha = alpha;
    g.globalCompositeOperation = e.blend === "multiply" ? "multiply" : "source-over";
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0);
  } else {
    // not loaded (yet): an outlined box with a cross, so the place is still visible
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = alpha; g.strokeStyle = "#8a8f96"; g.lineWidth = 1; g.setLineDash([4, 3]);
    g.beginPath();
    e.pts.forEach((p, i) => (i ? g.lineTo(X(p) / dpr, Y(p) / dpr) : g.moveTo(X(p) / dpr, Y(p) / dpr)));
    g.closePath(); g.moveTo(X(e.pts[0]) / dpr, Y(e.pts[0]) / dpr); g.lineTo(X(e.pts[2]) / dpr, Y(e.pts[2]) / dpr);
    g.moveTo(X(e.pts[1]) / dpr, Y(e.pts[1]) / dpr); g.lineTo(X(e.pts[3]) / dpr, Y(e.pts[3]) / dpr);
    g.stroke();
  }
  g.restore();
}

function trace(g: CanvasRenderingContext2D | Path2D, rings: XY[][], close: boolean) {
  for (const r of rings) {
    if (!r.length) continue;
    g.moveTo(r[0][0], r[0][1]);
    for (let i = 1; i < r.length; i++) g.lineTo(r[i][0], r[i][1]);
    if (close) g.closePath();
  }
}

function dashFor(d: PlanElement["dash"], px: number): number[] {
  return d === "dash" ? [Math.max(6, px * 4), Math.max(4, px * 2.5)] : d === "dot" ? [0.01, Math.max(3, px * 2.4)] : [];
}

/** A path in plan metres for an element, cached per element object (elements are never changed in place). */
const PATHS = new WeakMap<PlanElement, Path2D>();
export function pathOf(e: PlanElement): Path2D {
  let p = PATHS.get(e);
  if (p) return p;
  p = new Path2D();
  if (e.kind === "circle" || e.kind === "tree") p.arc(e.pts[0][0], e.pts[0][1], e.r ?? 0, 0, Math.PI * 2);
  else if (e.kind === "parking") trace(p, [parkingRow(e).outline], true);
  else if (e.kind === "dim") { const d = dimGeometry(e); trace(p, [[d.a2, d.b2]], false); }
  else if (e.kind === "symbol") { for (const q of symbolPrims(e)) trace(p, [q.pts], q.closed); }
  else if (e.kind !== "text") { trace(p, [e.pts], closed(e)); }
  PATHS.set(e, p);
  return p;
}

// --- textures -----------------------------------------------------------------------------------

/** Metres covered by one 256-pixel tile of each texture. */
const TILE_M: Record<Material | "park" | "forest", number> = { grass: 6, meadow: 6, park: 7, forest: 9, paving: 2.4, gravel: 2, asphalt: 5, water: 10, sand: 3, wood: 2, soil: 3 };
const TILES = new Map<string, HTMLCanvasElement>();

function tile(kind: Material | "park" | "forest"): HTMLCanvasElement {
  const hit = TILES.get(kind);
  if (hit) return hit;
  const N = 256, c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d")!;
  const R = rng(hash(kind));
  const fill = (col: string) => { g.fillStyle = col; g.fillRect(0, 0, N, N); };
  /** soft patches of tone, wrapped at the edges so the tile repeats without seams */
  const blotches = (n: number, rMin: number, rMax: number, cols: string[], a: number) => {
    for (let i = 0; i < n; i++) {
      const x = R() * N, y = R() * N, r = rMin + R() * (rMax - rMin), col = cols[Math.floor(R() * cols.length)];
      for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
        const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
        g.globalAlpha = a; g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      }
    }
    g.globalAlpha = 1;
  };
  const specks = (n: number, size: number, cols: string[], a: number) => {
    g.globalAlpha = a;
    for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(R() * cols.length)]; const s = size * (0.5 + R()); g.fillRect(R() * N, R() * N, s, s); }
    g.globalAlpha = 1;
  };
  switch (kind) {
    case "grass": case "park": case "meadow": case "forest": {
      const base = kind === "meadow" ? "#c3cd8c" : kind === "forest" ? "#95b57c" : kind === "park" ? "#b8d29b" : "#aac98a";
      fill(base);
      blotches(10, 40, 110, [mix(base, 1.07), mix(base, 0.94)], 0.4);
      specks(3200, 1.4, [mix(base, 1.12), mix(base, 0.9), mix(base, 0.95)], 0.4);
      if (kind === "meadow") specks(160, 2, ["#f4e9a3", "#ffffff", "#e9c6d7"], 0.7);
      break;
    }
    case "paving": {
      fill("#e4ded3");
      const n = 4, w = N / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = mix("#e4ded3", 0.95 + R() * 0.08); g.fillRect(i * w + 1, j * w + 1, w - 2, w - 2); }
      g.strokeStyle = "#c9c0b2"; g.lineWidth = 2;
      for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * w, 0); g.lineTo(i * w, N); g.moveTo(0, i * w); g.lineTo(N, i * w); g.stroke(); }
      specks(900, 1.2, ["#d6cec1", "#efe9e0"], 0.5);
      break;
    }
    case "gravel": fill("#ddd4c4"); specks(5200, 2, ["#c9bfae", "#ece6da", "#b8ad9b", "#f5f1ea"], 0.8); break;
    case "asphalt": fill("#c2c3c3"); specks(4200, 1.4, ["#b3b4b5", "#d0d1d1"], 0.6); blotches(8, 30, 80, ["#b8b9ba"], 0.3); break;
    case "sand": fill("#ebdcb6"); specks(3600, 1.5, ["#dcc99a", "#f5ead0"], 0.6); blotches(6, 40, 90, ["#e2cf9f"], 0.4); break;
    case "soil": fill("#b99d7c"); specks(3600, 1.8, ["#a68a69", "#ccb294"], 0.6); break;
    case "water": {
      fill("#9fc8e4");
      blotches(10, 40, 110, ["#b5d6ec", "#8dbbdc"], 0.5);
      g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 1.2;
      for (let i = 0; i < 16; i++) { const y = R() * N, x = R() * N, w = 20 + R() * 40; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 3, x + w, y); g.stroke(); }
      break;
    }
    case "wood": {
      fill("#c79d6e");
      const rows = 8, h = N / rows;
      for (let i = 0; i < rows; i++) {
        g.fillStyle = mix("#c79d6e", 0.92 + R() * 0.14); g.fillRect(0, i * h + 1, N, h - 2);
        const cut = R() * N; g.fillStyle = "#9d7650"; g.fillRect(cut, i * h, 2, h);
      }
      g.globalAlpha = 0.25; g.strokeStyle = "#8f6b47"; g.lineWidth = 0.8;
      for (let i = 0; i < 60; i++) { const y = R() * N, x = R() * N; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 30 + R() * 40, y + (R() - 0.5) * 2); g.stroke(); }
      g.globalAlpha = 1;
      break;
    }
  }
  TILES.set(kind, c);
  return c;
}

/** A soft, see-through tile of light and dark patches laid over natural surfaces, on a much larger repeat, so the fine tile never shows its pattern. */
function macroTile(): HTMLCanvasElement {
  const hit = TILES.get("macro");
  if (hit) return hit;
  const N = 256, c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d")!, R = rng(99);
  for (let i = 0; i < 22; i++) {
    const x = R() * N, y = R() * N, r = 25 + R() * 70, light = R() > 0.5;
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, light ? "rgba(255,255,240,0.1)" : "rgba(20,40,10,0.07)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
  TILES.set("macro", c);
  return c;
}

/** The same surface without fine grain, for when the view is zoomed far out. */
function farTile(kind: Material | "park" | "forest"): HTMLCanvasElement {
  const key = `far-${kind}`;
  const hit = TILES.get(key);
  if (hit) return hit;
  // the average colour of the detailed tile, so near and far match, with a few soft patches wrapped at the edges (no seams)
  const near = tile(kind), probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const pg = probe.getContext("2d")!;
  pg.drawImage(near, 0, 0, 1, 1);
  const [r0, g0, b0] = pg.getImageData(0, 0, 1, 1).data;
  const N = 128, c = document.createElement("canvas");
  c.width = c.height = N;
  const g = c.getContext("2d")!, R = rng(hash(key));
  g.fillStyle = `rgb(${r0},${g0},${b0})`; g.fillRect(0, 0, N, N);
  for (let i = 0; i < 7; i++) {
    const x = R() * N, y = R() * N, rr = 18 + R() * 30, light = R() > 0.5;
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rr);
      gr.addColorStop(0, light ? "rgba(255,255,240,0.09)" : "rgba(30,40,20,0.07)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(x + dx - rr, y + dy - rr, 2 * rr, 2 * rr);
    }
  }
  TILES.set(key, c);
  return c;
}

const PATTERNS = new WeakMap<CanvasRenderingContext2D, Map<string, CanvasPattern>>();
function cachedPattern(g: CanvasRenderingContext2D, key: string, img: () => HTMLCanvasElement, metres: number): CanvasPattern | null {
  let m = PATTERNS.get(g);
  if (!m) { m = new Map(); PATTERNS.set(g, m); }
  const k = `${key}@${metres}`;
  let p = m.get(k);
  if (!p) {
    const c = img();
    const made = g.createPattern(c, "repeat");
    if (!made) return null;
    made.setTransform(new DOMMatrix([metres / c.width, 0, 0, metres / c.width, 0, 0]));
    p = made;
    m.set(k, p);
  }
  return p;
}

const NATURAL = new Set(["grass", "meadow", "park", "forest", "water", "sand", "soil", "gravel"]);

/** Fill the current path with a surface: the fine tile when it reads, its smooth version when zoomed out, and the large patches over natural ground. */
function fillSurface(g: CanvasRenderingContext2D, kind: Material | "park" | "forest", flat: string, s: number, textures: boolean, rule: CanvasFillRule = "evenodd") {
  if (!textures) { g.fillStyle = flat; g.fill(rule); return; }
  const tilePx = TILE_M[kind] * s;
  if (tilePx >= 70) g.fillStyle = cachedPattern(g, kind, () => tile(kind), TILE_M[kind]) ?? flat;
  else if (NATURAL.has(kind)) { const m = 2 ** Math.ceil(Math.log2(Math.max(TILE_M[kind], 60 / s))); g.fillStyle = cachedPattern(g, `far-${kind}`, () => farTile(kind), m) ?? flat; }
  else g.fillStyle = flat;
  g.fill(rule);
  if (NATURAL.has(kind)) {
    const m = 2 ** Math.ceil(Math.log2(Math.max(37, 220 / s)));
    const macro = cachedPattern(g, "macro", macroTile, m);
    if (macro) { g.fillStyle = macro; g.fill(rule); }
  }
}

/** The flat colour of a texture, for the drawing view and small scales. */
export const MATERIAL_COLOR: Record<Material, string> = { grass: "#aac98a", meadow: "#c3cd8c", paving: "#e4ded3", gravel: "#ddd4c4", asphalt: "#c2c3c3", water: "#9fc8e4", sand: "#ebdcb6", wood: "#c79d6e", soil: "#b99d7c" };

// --- trees --------------------------------------------------------------------------------------

const TREE_GREEN: Record<TreeKind, string[]> = {
  broadleaf: ["#6f9a52", "#7ca55c", "#678f4b", "#86ad63", "#73995a"],
  round: ["#628d4c", "#6d9853", "#78a05c"],
  conifer: ["#4d7552", "#557c57", "#466d4b"],
  blossom: ["#e9bfcd", "#f1d0da", "#ddaabd", "#f4e4ea"],
};

/** A tree seen from above, in screen pixels: lobes lit from one side, a darker rim, highlights. */
function drawTree(g: CanvasRenderingContext2D, x: number, y: number, R: number, kind: TreeKind, seed: number, light: XY) {
  const r = rng(seed);
  const cols = TREE_GREEN[kind];
  const base = cols[Math.floor(r() * cols.length)];
  if (R < 2.5) { g.fillStyle = base; g.beginPath(); g.arc(x, y, Math.max(0.8, R), 0, Math.PI * 2); g.fill(); return; }
  const [lx, ly] = light;
  if (kind === "conifer") {
    const n = 14 + Math.floor(r() * 6);
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 + r() * 0.08, rr = i % 2 ? R * (0.5 + r() * 0.1) : R * (0.92 + r() * 0.08);
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
      if (i) g.lineTo(px, py); else g.moveTo(px, py);
    }
    g.closePath();
    const gr = g.createRadialGradient(x + lx * R * 0.3, y + ly * R * 0.3, R * 0.05, x, y, R);
    gr.addColorStop(0, mix(base, 1.25)); gr.addColorStop(0.6, base); gr.addColorStop(1, mix(base, 0.7));
    g.fillStyle = gr; g.fill();
    g.strokeStyle = "rgba(20,40,20,0.35)"; g.lineWidth = Math.max(0.5, R * 0.03); g.stroke();
    g.fillStyle = mix(base, 0.6); g.beginPath(); g.arc(x, y, R * 0.08, 0, Math.PI * 2); g.fill();
    return;
  }
  // a soft dark base so lobes read as one crown
  g.fillStyle = mix(base, 0.8);
  g.beginPath(); g.arc(x, y, R * 0.94, 0, Math.PI * 2); g.fill();
  const lobes = kind === "round" ? 5 : 7 + Math.floor(r() * 4);
  const lobe = (cx: number, cy: number, lr: number, tone: number) => {
    const gr = g.createRadialGradient(cx + lx * lr * 0.3, cy + ly * lr * 0.3, lr * 0.15, cx, cy, lr);
    gr.addColorStop(0, mix(base, 1.08 * tone)); gr.addColorStop(0.6, mix(base, tone)); gr.addColorStop(1, mix(base, 0.88 * tone));
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, lr, 0, Math.PI * 2); g.fill();
  };
  const order = Array.from({ length: lobes }, (_, i) => i).sort((a, b) => {
    // lobes away from the light first, so lit ones overlap them
    const aa = (a / lobes) * Math.PI * 2, bb = (b / lobes) * Math.PI * 2;
    return (Math.cos(aa) * lx + Math.sin(aa) * ly) - (Math.cos(bb) * lx + Math.sin(bb) * ly);
  });
  for (const i of order) {
    const a = (i / lobes) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const d = R * (kind === "round" ? 0.3 : 0.4) * (0.8 + r() * 0.4);
    const lr = R * (kind === "round" ? 0.62 : 0.48) * (0.85 + r() * 0.3);
    const facing = Math.cos(a) * lx + Math.sin(a) * ly;
    lobe(x + Math.cos(a) * d, y + Math.sin(a) * d, lr, 0.95 + facing * 0.07);
  }
  lobe(x + lx * R * 0.08, y + ly * R * 0.08, R * 0.48, 1.03);
  if (R > 6) {
    const a0 = g.globalAlpha;
    g.globalAlpha = a0 * 0.3;
    for (let i = 0; i < 6; i++) {
      const a = Math.atan2(ly, lx) + (r() - 0.5) * 1.6, d = R * (0.2 + r() * 0.5);
      g.fillStyle = mix(base, 1.22); g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, R * (0.06 + r() * 0.08), 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = a0;
  }
  g.strokeStyle = "rgba(25,45,20,0.18)"; g.lineWidth = Math.max(0.5, R * 0.02);
  g.beginPath(); g.arc(x, y, R * 0.96, 0, Math.PI * 2); g.stroke();
}

// --- the drawing --------------------------------------------------------------------------------

/** Plan elements as drawn: strokes and fills (materials as flat colours), bottom layer first. */
/** Road surface colours by finish. */
export const ROAD_FILL: Record<string, string> = { asphalt: "#d3d4d5", paving: "#e7dfd2", gravel: "#e4dccb" };
const toScreenOf = (v: RenderView) => (p: XY): XY => [v.W / 2 + (p[0] - v.cx) * v.s, v.H / 2 - (p[1] - v.cy) * v.s];

/** A closed shape's ring (circles as 48 corners) for hatching. */
export function hatchRing(e: PlanElement): XY[] {
  if (e.kind === "circle") { const [x, y] = e.pts[0], r = e.r ?? 0; return Array.from({ length: 48 }, (_, i) => [x + r * Math.cos((i / 48) * 2 * Math.PI), y + r * Math.sin((i / 48) * 2 * Math.PI)] as XY); }
  return e.pts;
}

/** A hatch clipped to the shape, in hairlines; left out when its lines would be closer than 2 px. */
function drawHatch(g: CanvasRenderingContext2D, v: RenderView, dpr: number, e: PlanElement, path: Path2D, alpha: number) {
  const sp = e.hatchSpacing ?? 1;
  if (!e.hatch || sp * v.s < 2.5) return;
  const strokes = hatchStrokes(hatchRing(e), e.hatch, sp, e.hatchAngle ?? 45);
  if (!strokes?.length) return;
  worldTransform(g, v, dpr);
  g.save(); g.clip(path, "evenodd");
  g.globalAlpha = alpha; g.strokeStyle = e.stroke ?? "#1f2328"; g.lineWidth = (e.hatch === "dots" ? 2.2 : 0.9) / v.s; g.lineCap = "round";
  g.beginPath(); for (const [a, b] of strokes) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
  g.restore();
}

/** An aligned dimension: extension lines, ticks and the value. */
export function drawDim(g: CanvasRenderingContext2D, v: RenderView, dpr: number, e: PlanElement, alpha: number) {
  const d = dimGeometry(e), color = e.stroke ?? "#1d4ed8";
  worldTransform(g, v, dpr);
  g.globalAlpha = alpha; g.strokeStyle = color; g.lineCap = "butt";
  g.lineWidth = Math.max(0.6, (e.width || 0.18) * PX_PER_MM) / v.s;
  g.beginPath(); for (const [a, b] of [...d.ext, [d.a2, d.b2] as [XY, XY]]) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
  g.lineWidth = Math.max(1.2, (e.width || 0.18) * 2.2 * PX_PER_MM) / v.s;
  g.beginPath(); for (const [a, b] of d.ticks) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
  g.lineCap = "round";
  const h = d.size * v.s;
  if (h >= 4) {
    screenTransform(g, dpr);
    const [x, y] = toScreenOf(v)(d.at);
    g.save(); g.translate(x, y); g.rotate((-d.angle * Math.PI) / 180);
    g.font = `${h}px Helvetica, Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = color;
    g.fillText(d.text, 0, 0); g.restore();
  }
  g.globalAlpha = 1;
}

/** A road: kerb lines and surface along the centre line, and a dashed centre line. */
function drawRoad(g: CanvasRenderingContext2D, v: RenderView, dpr: number, e: PlanElement, alpha: number) {
  if (e.pts.length < 2) return;
  const rw = e.rw ?? 6, edge = Math.max(0.8, (e.width || 0.25) * PX_PER_MM) / v.s;
  worldTransform(g, v, dpr);
  const path = pathOf(e);
  g.globalAlpha = alpha; g.lineJoin = "round"; g.lineCap = "butt";
  g.strokeStyle = e.stroke ?? "#6b6f76"; g.lineWidth = rw; g.stroke(path);
  g.strokeStyle = ROAD_FILL[e.material ?? "asphalt"] ?? ROAD_FILL.asphalt; g.lineWidth = Math.max(rw * 0.2, rw - 2 * edge); g.stroke(path);
  if (e.centre !== false && rw >= 3) {
    g.strokeStyle = e.stroke ?? "#6b6f76"; g.lineWidth = Math.max(0.6, 0.18 * PX_PER_MM) / v.s;
    g.setLineDash([3, 3]); g.stroke(path); g.setLineDash([]);
  }
  g.lineCap = "round"; g.globalAlpha = 1;
}

/** A symbol's outlines, filled and drawn to scale. */
function drawSymbol(g: CanvasRenderingContext2D, v: RenderView, dpr: number, prims: ReturnType<typeof symbolPrims>, alpha: number) {
  worldTransform(g, v, dpr);
  g.lineJoin = "round"; g.lineCap = "round";
  for (const q of prims) {
    g.beginPath(); trace(g, [q.pts], q.closed);
    if (q.fill && q.closed) { g.globalAlpha = alpha; g.fillStyle = q.fill; g.fill(); }
    if (q.stroke && q.w > 0) { g.globalAlpha = alpha; g.strokeStyle = q.stroke; g.lineWidth = Math.max(0.5, q.w * PX_PER_MM) / v.s; g.stroke(); }
  }
  g.globalAlpha = 1;
}

/** Access aisles hatched and the accessible sign in each accessible bay. */
function drawAccessible(g: CanvasRenderingContext2D, v: RenderView, dpr: number, e: PlanElement, alpha: number, line: string) {
  const p = parkingRow(e);
  if (!p.accessible) return;
  worldTransform(g, v, dpr);
  for (const ring of p.aisles) {
    const path = new Path2D(); trace(path, [ring], true);
    g.save(); g.clip(path);
    g.globalAlpha = alpha; g.strokeStyle = line; g.lineWidth = Math.max(0.6, 0.18 * PX_PER_MM) / v.s;
    const strokes = hatchStrokes(ring, "lines", 0.4, 45) ?? [];
    g.beginPath(); for (const [a, b] of strokes) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
    g.restore();
  }
  for (const sg of p.signs) drawSymbol(g, v, dpr, placeSymbol("accessible", sg.at, sg.angle - 90, 1), alpha);
}

/** A building's name and floors at its centre. */
function drawBuildingLabel(g: CanvasRenderingContext2D, v: RenderView, dpr: number, e: PlanElement, alpha: number) {
  const lb = buildingLabel(e);
  if (!lb) return;
  const h = lb.size * v.s;
  if (h < 5) return;
  screenTransform(g, dpr);
  const [x, y] = toScreenOf(v)(lb.at);
  g.globalAlpha = alpha; g.textAlign = "center"; g.textBaseline = "middle";
  lb.lines.forEach((t, i) => {
    const k = i ? 0.7 : 1, dy = (i - (lb.lines.length - 1) / 2) * h * 1.15;
    g.font = `${i ? "" : "600 "}${h * k}px Helvetica, Arial, sans-serif`;
    g.lineWidth = Math.max(2, h * 0.18); g.strokeStyle = "rgba(255,255,255,0.85)"; g.strokeText(t, x, y + dy);
    g.fillStyle = "#2b2f35"; g.fillText(t, x, y + dy);
  });
  g.textAlign = "left"; g.textBaseline = "alphabetic"; g.globalAlpha = 1;
}

export function drawElements(g: CanvasRenderingContext2D, v: RenderView, dpr: number, plan: Plan, overrides?: Map<string, PlanElement>, skip?: (e: PlanElement) => boolean, strokesOnly = false) {
  const byLayer = new Map<string, PlanElement[]>();
  for (const e0 of plan.elements) { const e = overrides?.get(e0.id) ?? e0; const a = byLayer.get(e.layer); if (a) a.push(e); else byLayer.set(e.layer, [e]); }
  g.lineJoin = "round"; g.lineCap = "round";
  for (const layer of plan.layers) {
    if (!layer.visible) continue;
    for (const e of byLayer.get(layer.id) ?? []) {
      if (skip?.(e)) continue;
      const alpha = layer.opacity * e.opacity;
      if (e.kind === "text") { drawText(g, v, dpr, e, alpha); continue; }
      if (e.kind === "image") { if (!strokesOnly) drawImageEl(g, v, dpr, e, alpha); continue; }
      if (e.kind === "dim") { drawDim(g, v, dpr, e, alpha); continue; }
      if (e.kind === "road") { if (!strokesOnly) drawRoad(g, v, dpr, e, alpha); continue; }
      if (e.kind === "symbol") { if (!strokesOnly) drawSymbol(g, v, dpr, symbolPrims(e), alpha); continue; }
      worldTransform(g, v, dpr);
      const path = pathOf(e);
      if (e.kind === "tree") {
        g.globalAlpha = alpha * 0.85; g.fillStyle = e.tree === "blossom" ? "#efc5d3" : e.tree === "conifer" ? "#7fa57a" : "#a8c98f"; g.fill(path);
        g.globalAlpha = alpha; g.strokeStyle = "#3f6d3a"; g.lineWidth = 1 / v.s; g.stroke(path);
        screenTransform(g, dpr);
        const [sx, sy] = [v.W / 2 + (e.pts[0][0] - v.cx) * v.s, v.H / 2 - (e.pts[0][1] - v.cy) * v.s];
        g.fillStyle = "#3f6d3a"; g.fillRect(sx - 1, sy - 1, 2, 2);
        continue;
      }
      if (e.kind === "clear") {
        // a cleared area: a light hatch and a dashed edge, so it can be found and removed
        g.save(); g.clip(path);
        screenTransform(g, dpr);
        g.globalAlpha = alpha * 0.5; g.strokeStyle = "#9aa0a8"; g.lineWidth = 1;
        g.beginPath();
        for (let k = -v.H; k < v.W; k += 9) { g.moveTo(k, v.H); g.lineTo(k + v.H, 0); }
        g.stroke(); g.restore();
        worldTransform(g, v, dpr);
        g.globalAlpha = alpha; g.strokeStyle = "#6b7078"; g.lineWidth = 1.2 / v.s; g.setLineDash([5 / v.s, 4 / v.s]); g.stroke(path); g.setLineDash([]);
        continue;
      }
      if (e.kind === "parking") {
        const p = parkingRow(e);
        g.globalAlpha = alpha * 0.5; g.fillStyle = "#c9cbcd"; g.fill(path);
        g.globalAlpha = alpha; g.strokeStyle = e.stroke ?? "#6b6f76"; g.lineWidth = Math.max(0.75, e.width * PX_PER_MM) / v.s;
        g.beginPath(); for (const [a, b] of p.dividers) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.moveTo(p.outline[2][0], p.outline[2][1]); g.lineTo(p.outline[3][0], p.outline[3][1]); g.stroke();
        drawAccessible(g, v, dpr, e, alpha, e.stroke ?? "#6b6f76");
        continue;
      }
      const fill = strokesOnly ? null : e.material ? MATERIAL_COLOR[e.material] : e.role === "building" && !e.fill ? (e.roof === "flat" ? "#e9e6df" : e.roofColor ?? "#d9987a") : e.fill;
      if (fill && (closed(e) || e.kind === "circle")) { g.globalAlpha = alpha * (e.material || e.role === "building" ? 1 : e.fillOpacity); g.fillStyle = fill; g.fill(path, "evenodd"); }
      if (e.hatch && (closed(e) || e.kind === "circle")) { drawHatch(g, v, dpr, e, path, alpha); worldTransform(g, v, dpr); }
      if (e.stroke && e.width > 0) {
        const px = Math.max(0.75, e.width * PX_PER_MM);
        g.globalAlpha = alpha; g.strokeStyle = e.stroke; g.lineWidth = px / v.s;
        g.setLineDash(dashFor(e.dash, px).map((d) => d / v.s));
        g.stroke(path);
        g.setLineDash([]);
      }
      if (e.role === "building" && !strokesOnly) drawBuildingLabel(g, v, dpr, e, alpha);
    }
  }
  g.globalAlpha = 1;
  screenTransform(g, dpr);
}

function drawText(g: CanvasRenderingContext2D, v: RenderView, dpr: number, e: PlanElement, alpha: number) {
  const [x, y] = e.pts[0], h = (e.size ?? 1) * v.s;
  if (h < 0.6) return;
  screenTransform(g, dpr);
  g.save(); g.translate(v.W / 2 + (x - v.cx) * v.s, v.H / 2 - (y - v.cy) * v.s); g.rotate((-(e.angle ?? 0) * Math.PI) / 180);
  g.globalAlpha = alpha; g.font = `${h}px Helvetica, Arial, sans-serif`; g.fillStyle = e.fill ?? "#1f2328"; g.textBaseline = "alphabetic";
  g.fillText(e.text ?? "", 0, 0);
  g.restore();
}

/** The site underneath in the drawing view (cached paths per group). */
export function drawUnderlay(g: CanvasRenderingContext2D, v: RenderView, dpr: number, groups: { g: UnderlayGroup; p: Path2D }[], texts: UnderText[]) {
  worldTransform(g, v, dpr);
  g.lineJoin = "round"; g.lineCap = "round";
  for (const { g: u, p } of groups) {
    g.globalAlpha = u.alpha ?? 1;
    if (u.fill && u.closed) { g.fillStyle = u.fill; g.fill(p, "evenodd"); }
    if (u.stroke) { g.strokeStyle = u.stroke; g.lineWidth = u.m ?? (u.px ?? 1) / v.s; g.setLineDash(u.dash ? u.dash.map((d) => d / v.s) : []); g.stroke(p); }
  }
  g.setLineDash([]); g.globalAlpha = 1;
  screenTransform(g, dpr);
  for (const t of texts) {
    const h = t.size * v.s;
    if (h < 4) continue;
    const x = v.W / 2 + (t.at[0] - v.cx) * v.s, y = v.H / 2 - (t.at[1] - v.cy) * v.s;
    if (x < -500 || x > v.W + 500 || y < -100 || y > v.H + 100) continue;
    g.save(); g.translate(x, y); g.rotate((-t.angle * Math.PI) / 180);
    g.font = `${h}px Helvetica, Arial, sans-serif`; g.fillStyle = t.color; g.globalAlpha = 0.75; g.fillText(t.text, 0, 0);
    g.restore();
  }
}

// --- the presentation ---------------------------------------------------------------------------

const PAPER = "#f2f1ec";

/**
 * The presentation view into `g` (whose canvas is v.W × v.H CSS pixels at `dpr`): ground, textures,
 * roads, shadows, roofs and trees, the plan's lines and texts, then grain and colour adjustments.
 */
export function drawPresentation(g: CanvasRenderingContext2D, v: RenderView, dpr: number, plan: Plan, scene: PresentScene | null, extras: PresentExtras, overrides?: Map<string, PlanElement>) {
  const st = plan.style;
  const W = Math.round(v.W * dpr), H = Math.round(v.H * dpr);
  // drawn into a buffer, then copied with the colour adjustments
  const buf = document.createElement("canvas"); buf.width = W; buf.height = H;
  const b = buf.getContext("2d")!;
  b.fillStyle = PAPER; b.fillRect(0, 0, W, H);
  const visible = new Set(plan.layers.filter((l) => l.visible).map((l) => l.id));
  const layerAlpha = new Map(plan.layers.map((l) => [l.id, l.opacity]));
  const els = plan.elements.map((e) => overrides?.get(e.id) ?? e).filter((e) => visible.has(e.layer));
  const surface = (k: Material | "park" | "forest", flat: string, rule: CanvasFillRule = "evenodd") => fillSurface(b, k, flat, v.s, st.textures, rule);
  const lightAz = (st.light * Math.PI) / 180;
  const lightScreen: XY = [Math.sin(lightAz), -Math.cos(lightAz)];
  const lightWorld: XY = [Math.sin(lightAz), Math.cos(lightAz)];

  worldTransform(b, v, dpr);
  b.lineJoin = "round"; b.lineCap = "round";
  // surroundings: green, water, roads
  if (scene) {
    for (const a of scene.areas) {
      b.beginPath(); trace(b, a.rings, true);
      if (a.kind === "water") surface("water", MATERIAL_COLOR.water); else if (a.kind === "wood") surface("forest", "#95b57c"); else surface("park", "#b8d29b");
    }
    for (const r of scene.rivers) { b.strokeStyle = MATERIAL_COLOR.water; b.lineWidth = r.w; b.beginPath(); trace(b, [r.pts], false); b.stroke(); }
    for (const pass of [0, 1]) {
      for (const r of scene.roads) {
        b.strokeStyle = pass ? "#e7e5e0" : "#cfccc5";
        b.lineWidth = pass ? r.w : r.w + Math.max(0.6, 1.4 / v.s);
        b.beginPath(); trace(b, [r.pts], false); b.stroke();
      }
    }
    b.strokeStyle = "#e9e3d6"; b.lineWidth = Math.max(1.6, 2.2 / v.s); b.setLineDash([]);
    b.beginPath(); trace(b, scene.paths, false); b.stroke();
    b.strokeStyle = "#a9a7a2"; b.lineWidth = 1.4 / v.s; b.setLineDash([6 / v.s, 4 / v.s]);
    b.beginPath(); trace(b, scene.rails, false); b.stroke(); b.setLineDash([]);
  }
  // the plan's ground: materials, filled shapes and parking
  for (const e of els) {
    const alpha = (layerAlpha.get(e.layer) ?? 1) * e.opacity;
    b.globalAlpha = alpha;
    if (e.kind === "image") { drawImageEl(b, v, dpr, e, alpha); worldTransform(b, v, dpr); b.globalAlpha = 1; continue; }
    if (e.kind === "parking") {
      const p = parkingRow(e);
      b.beginPath(); trace(b, [p.outline], true); surface("asphalt", MATERIAL_COLOR.asphalt);
      b.strokeStyle = "#ffffff"; b.lineWidth = Math.max(0.12, 1.2 / v.s);
      b.beginPath(); for (const [q, r] of p.dividers) { b.moveTo(q[0], q[1]); b.lineTo(r[0], r[1]); } b.stroke();
      drawAccessible(b, v, dpr, e, alpha, "#ffffff"); worldTransform(b, v, dpr);
      continue;
    }
    if (e.kind === "road" && e.pts.length >= 2) {
      const [l, r] = roadEdges(e);
      b.beginPath(); trace(b, [[...l, ...[...r].reverse()]], true);
      const m = (e.material ?? "asphalt") as Material;
      surface(m, MATERIAL_COLOR[m] ?? MATERIAL_COLOR.asphalt, "nonzero");
      b.strokeStyle = "#9a9c9e"; b.lineWidth = Math.max(0.1, 1.1 / v.s); b.beginPath(); trace(b, [l, r], false); b.stroke();
      if (e.centre !== false && (e.rw ?? 6) >= 3) { b.strokeStyle = "#ffffff"; b.lineWidth = Math.max(0.1, 1.2 / v.s); b.setLineDash([3, 3]); b.beginPath(); trace(b, [e.pts], false); b.stroke(); b.setLineDash([]); }
      continue;
    }
    if (e.role === "building" || !(closed(e) || e.kind === "circle")) continue;
    if (e.material) {
      b.beginPath();
      if (e.kind === "circle") b.arc(e.pts[0][0], e.pts[0][1], e.r ?? 0, 0, Math.PI * 2); else trace(b, [e.pts], true);
      surface(e.material, MATERIAL_COLOR[e.material]);
    }
    else if (e.fill) { b.globalAlpha = alpha * e.fillOpacity; b.fillStyle = e.fill; b.fill(pathOf(e), "evenodd"); }
  }
  b.globalAlpha = 1;

  // shadows: everything opaque in its own layer, then laid down once, soft and see-through
  const buildings = els.filter((e) => e.role === "building" && closed(e));
  const trees = els.filter((e) => e.kind === "tree");
  if (st.shadows) {
    const sh = document.createElement("canvas"); sh.width = W; sh.height = H;
    const s = sh.getContext("2d")!;
    worldTransform(s, v, dpr);
    s.fillStyle = "#000000";
    // each piece filled on its own: opposite windings must not cancel out
    const prism = (ring: XY[], h: number) => { const off = shadowOffset(h, st.light, st.sunHeight); for (const piece of prismShadow(ring, off)) { s.beginPath(); trace(s, [piece], true); s.fill(); } };
    for (const bl of scene?.buildings ?? []) for (const r of bl.rings.slice(0, 1)) prism(r, bl.h);
    for (const e of buildings) prism(e.pts, e.height ?? plan.tools.height);
    const treeShadow = (p: XY, r: number, h: number) => { const off = shadowOffset(h * 0.75, st.light, st.sunHeight); s.beginPath(); s.arc(p[0] + off[0], p[1] + off[1], r * 0.95, 0, Math.PI * 2); s.fill(); };
    for (const t of scene?.trees ?? []) treeShadow(t.p, t.r, t.h);
    for (const e of trees) treeShadow(e.pts[0], e.r ?? 3, e.height ?? Math.max(4, (e.r ?? 3) * 2.2));
    // shadows fall on the ground, not on the roofs they come from
    s.globalCompositeOperation = "destination-out";
    for (const bl of scene?.buildings ?? []) { s.beginPath(); trace(s, bl.rings, true); s.fill("evenodd"); }
    for (const e of buildings) s.fill(pathOf(e));
    screenTransform(b, 1);
    b.save();
    b.globalAlpha = 0.3;
    b.filter = `blur(${Math.min(14, Math.max(1, 0.35 * v.s * dpr)).toFixed(1)}px)`;
    b.drawImage(sh, 0, 0);
    b.restore();
  }

  // buildings: the surroundings in white, the plan's with roofs
  worldTransform(b, v, dpr);
  if (scene) {
    b.fillStyle = "#fbfaf7"; b.strokeStyle = "#a3a19c"; b.lineWidth = 0.7 / v.s;
    for (const bl of scene.buildings) { b.beginPath(); trace(b, bl.rings, true); b.fill("evenodd"); b.stroke(); }
  }
  for (const e of buildings) {
    b.globalAlpha = (layerAlpha.get(e.layer) ?? 1) * e.opacity;
    const base = e.roofColor ?? (e.roof === "flat" ? "#ebe8e1" : "#c96e43");
    if (e.roof === "flat") {
      b.fillStyle = base; b.fill(pathOf(e));
      b.strokeStyle = mix(base, 0.8); b.lineWidth = Math.max(0.15, 2 / v.s); b.stroke(pathOf(e));
    } else {
      const roof = hipRoof(e.pts);
      for (const f of roof.faces) {
        const lit = f.out[0] * lightWorld[0] + f.out[1] * lightWorld[1];
        b.fillStyle = mix(base, 0.84 + lit * 0.22 + (lit > 0 ? lit * 0.06 : 0));
        b.beginPath(); trace(b, [f.pts], true); b.fill();
        b.strokeStyle = mix(base, 0.62); b.lineWidth = 0.6 / v.s; b.stroke();
      }
      if (roof.top.length > 2) { b.fillStyle = mix(base, 0.95); b.beginPath(); trace(b, [roof.top], true); b.fill(); }
    }
    b.strokeStyle = "#4a3b33"; b.lineWidth = 1.1 / v.s; b.stroke(pathOf(e));
  }
  b.globalAlpha = 1;
  // site furniture over the ground and under the trees
  for (const e of els) if (e.kind === "symbol") drawSymbol(b, v, dpr, symbolPrims(e), (layerAlpha.get(e.layer) ?? 1) * e.opacity);
  worldTransform(b, v, dpr);

  // trees on top, lit from the same side
  screenTransform(b, dpr);
  const toS = (p: XY): XY => [v.W / 2 + (p[0] - v.cx) * v.s, v.H / 2 - (p[1] - v.cy) * v.s];
  const onScreen = (q: XY, R: number) => q[0] > -R && q[0] < v.W + R && q[1] > -R && q[1] < v.H + R;
  for (const t of scene?.trees ?? []) { const q = toS(t.p), R = t.r * v.s; if (onScreen(q, R)) drawTree(b, q[0], q[1], R, "round", hash(`${t.p[0]},${t.p[1]}`), lightScreen); }
  for (const e of trees) {
    const q = toS(e.pts[0]), R = (e.r ?? 3) * v.s;
    if (!onScreen(q, R)) continue;
    b.globalAlpha = (layerAlpha.get(e.layer) ?? 1) * e.opacity;
    drawTree(b, q[0], q[1], R, e.tree ?? "broadleaf", hash(e.id), lightScreen);
  }
  b.globalAlpha = 1;

  // the plan's lines and texts, the parcel and the user's files
  drawElements(b, v, dpr, plan, overrides, (e) => e.kind === "tree" || e.kind === "parking" || e.kind === "clear" || e.role === "building" || e.kind === "road" || e.kind === "symbol", true);
  for (const e of buildings) drawBuildingLabel(b, v, dpr, e, (layerAlpha.get(e.layer) ?? 1) * e.opacity);
  worldTransform(b, v, dpr);
  for (const u of extras.files) {
    if (!u.stroke) continue;
    b.globalAlpha = (u.alpha ?? 1) * 0.7; b.strokeStyle = u.stroke; b.lineWidth = (u.px ?? 1) / v.s;
    b.beginPath(); trace(b, u.rings, u.closed); b.stroke();
  }
  b.globalAlpha = 1;
  if (extras.buildable.length) { b.strokeStyle = "#2f9e44"; b.lineWidth = 1.2 / v.s; b.setLineDash([6 / v.s, 4 / v.s]); b.beginPath(); trace(b, extras.buildable, true); b.stroke(); }
  if (extras.parcel) { b.strokeStyle = "#d1462b"; b.lineWidth = 2 / v.s; b.setLineDash([10 / v.s, 3 / v.s, 2 / v.s, 3 / v.s]); b.beginPath(); trace(b, [extras.parcel], true); b.stroke(); }
  b.setLineDash([]);

  // a light grain, like printed paper
  screenTransform(b, 1);
  if (st.grain) {
    b.save(); b.globalAlpha = 0.06; b.globalCompositeOperation = "multiply";
    b.fillStyle = b.createPattern(grain(), "repeat") ?? "#000"; b.fillRect(0, 0, W, H);
    b.restore();
  }
  // into the target, with the colour adjustments
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.filter = st.saturation !== 1 || st.brightness !== 1 ? `saturate(${st.saturation}) brightness(${st.brightness})` : "none";
  g.drawImage(buf, 0, 0);
  g.restore();
}

let GRAIN: HTMLCanvasElement | null = null;
function grain() {
  if (GRAIN) return GRAIN;
  const c = document.createElement("canvas"); c.width = c.height = 160;
  const g = c.getContext("2d")!, img = g.createImageData(160, 160), r = rng(7);
  for (let i = 0; i < img.data.length; i += 4) { const v = 180 + Math.floor(r() * 75); img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0);
  GRAIN = c;
  return c;
}

