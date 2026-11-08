import { z } from "zod";
import type { XY } from "../geo/types";

/**
 * The site plan drawn in the Plan tab: layers and vector elements in metres on a local plane
 * (x east, y north) around a fixed origin, so the drawing keeps its real size and place even when
 * the area moves. Saved with the project settings.
 */

export const PLAN_KINDS = ["line", "polyline", "polygon", "rect", "circle", "text", "tree", "parking", "clear"] as const;
/** what a cleared area takes away from the surroundings under the plan */
export const CLEARS = ["trees", "buildings", "all"] as const;
export type Clears = (typeof CLEARS)[number];
/** ground finishes for closed shapes, drawn as textures in the presentation view */
export const MATERIALS = ["grass", "meadow", "paving", "gravel", "asphalt", "water", "sand", "wood", "soil"] as const;
export type Material = (typeof MATERIALS)[number];
export const TREE_KINDS = ["broadleaf", "round", "conifer", "blossom"] as const;
export type TreeKind = (typeof TREE_KINDS)[number];
export const ROOFS = ["hip", "flat"] as const;
export type PlanKind = (typeof PLAN_KINDS)[number];
export const DASHES = ["solid", "dash", "dot"] as const;
export type Dash = (typeof DASHES)[number];
export const MAX_PLAN_ELEMENTS = 20_000;
export const MAX_ELEMENT_POINTS = 5_000;
/** points in the whole plan, so a project stays small enough to save */
export const MAX_PLAN_POINTS = 300_000;

const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const num = z.number().refine(Number.isFinite, "Not a number");
const pt = z.tuple([num, num]);

export const planLayerSchema = z.object({
  id,
  name: z.string().trim().min(1).max(80),
  visible: z.boolean(),
  locked: z.boolean(),
  opacity: z.number().min(0).max(1),
  /** the stroke colour new elements on the layer get */
  color,
});
export type PlanLayer = z.infer<typeof planLayerSchema>;

export const planElementSchema = z.object({
  id,
  layer: id,
  kind: z.enum(PLAN_KINDS),
  /** vertices; a circle's centre; a text's anchor (bottom left before rotation) */
  pts: z.array(pt).min(1).max(MAX_ELEMENT_POINTS),
  /** circle radius (m) */
  r: z.number().min(0).max(100_000).optional(),
  text: z.string().max(500).optional(),
  /** text height (m) */
  size: z.number().min(0.01).max(1000).optional(),
  /** text rotation, degrees anticlockwise */
  angle: z.number().min(-360).max(360).optional(),
  /** a closed shape that is a building: drawn with a roof and a shadow */
  role: z.enum(["building"]).optional(),
  /** a closed shape's ground finish */
  material: z.enum(MATERIALS).optional(),
  /** building or tree height (m), for shadows */
  height: z.number().min(0).max(1000).optional(),
  roof: z.enum(ROOFS).optional(),
  roofColor: color.optional(),
  /** a tree's kind; its canopy radius is r */
  tree: z.enum(TREE_KINDS).optional(),
  /** a parking row: bay depth and width (m) and the side of the baseline the bays are on */
  depth: z.number().min(0.5).max(50).optional(),
  bay: z.number().min(1).max(20).optional(),
  side: z.union([z.literal(1), z.literal(-1)]).optional(),
  /** a cleared area: the trees, buildings or both of the surroundings inside it are left out */
  clears: z.enum(CLEARS).optional(),
  stroke: color.nullable(),
  /** line weight on paper (mm) */
  width: z.number().min(0).max(10),
  dash: z.enum(DASHES),
  fill: color.nullable(),
  fillOpacity: z.number().min(0).max(1),
  opacity: z.number().min(0).max(1),
});
export type PlanElement = z.infer<typeof planElementSchema>;

export const planSchema = z.object({
  /** longitude and latitude of the plan's 0,0; set when the first element is drawn */
  origin: z.tuple([z.number().min(-180).max(180), z.number().min(-85).max(85)]).nullable(),
  layers: z.array(planLayerSchema).min(1).max(200),
  elements: z.array(planElementSchema).max(MAX_PLAN_ELEMENTS),
  /** the layer new elements go on */
  active: id,
  /** what is drawn under the plan */
  show: z.object({ context: z.boolean(), contours: z.boolean(), parcel: z.boolean(), files: z.boolean(), grid: z.boolean() }),
  snap: z.object({ point: z.boolean(), mid: z.boolean(), edge: z.boolean(), grid: z.boolean(), gridStep: z.number().min(0.01).max(1000) }),
  /** imported files left out from under the plan (for example once copied into it) */
  hiddenFiles: z.array(id).max(100),
  /** the presentation view: light, shadows, textures and finish */
  style: z.object({
    view: z.enum(["drawing", "presentation"]),
    /** where the light comes from (degrees clockwise from north) and how high it is */
    light: z.number().min(0).max(360),
    sunHeight: z.number().min(5).max(85),
    shadows: z.boolean(),
    textures: z.boolean(),
    grain: z.boolean(),
    saturation: z.number().min(0).max(2),
    brightness: z.number().min(0.5).max(1.5),
  }),
  /** the downloaded sheet: paper, scale (1:n, null fits the drawing), resolution and format */
  sheet: z.object({
    paper: z.enum(["A4", "A3", "A2", "A1", "A0"]),
    orientation: z.enum(["landscape", "portrait", "auto"]),
    scale: z.number().int().min(50).max(50_000).nullable(),
    /** resolution of raster content (the presentation, PNG, JPEG); vector lines and text do not depend on it */
    dpi: z.number().int().min(72).max(600),
    format: z.enum(["pdf", "svg", "png", "jpg"]),
    /** JPEG quality, 0.5–1 */
    jpegQuality: z.number().min(0.5).max(1),
    /** PNG with a transparent background instead of white paper */
    transparent: z.boolean(),
    /** what is left off the sheet: surroundings categories ("u:buildings", …) and plan layers ("l:<id>") */
    omit: z.array(z.string().max(80)).max(200),
    /** drawing number in the title strip */
    number: z.string().max(40),
  }),
  /** the sizes the tools start with */
  tools: z.object({
    treeR: z.number().min(0.3).max(30),
    tree: z.enum(TREE_KINDS),
    spacing: z.number().min(1).max(100),
    bay: z.number().min(1.5).max(10),
    depth: z.number().min(2).max(20),
    height: z.number().min(1).max(300),
    roof: z.enum(ROOFS),
    clears: z.enum(CLEARS),
  }),
});
export type Plan = z.infer<typeof planSchema>;

export const DEFAULT_LAYERS: PlanLayer[] = [
  { id: "buildings", name: "Proposed buildings", visible: true, locked: false, opacity: 1, color: "#1f2328" },
  { id: "roads", name: "Roads and paths", visible: true, locked: false, opacity: 1, color: "#6b6f76" },
  { id: "landscape", name: "Landscape", visible: true, locked: false, opacity: 1, color: "#3f8f4a" },
  { id: "notes", name: "Text and dimensions", visible: true, locked: false, opacity: 1, color: "#1d4ed8" },
];

export const DEFAULT_PLAN: Plan = {
  origin: null,
  layers: DEFAULT_LAYERS,
  elements: [],
  active: "buildings",
  show: { context: true, contours: false, parcel: true, files: true, grid: true },
  snap: { point: true, mid: true, edge: true, grid: false, gridStep: 1 },
  hiddenFiles: [],
  style: { view: "drawing", light: 315, sunHeight: 40, shadows: true, textures: true, grain: true, saturation: 1, brightness: 1 },
  tools: { treeR: 3.5, tree: "broadleaf", spacing: 8, bay: 2.5, depth: 5, height: 9, roof: "hip", clears: "trees" },
  sheet: { paper: "A3", orientation: "landscape", scale: null, dpi: 300, format: "pdf", jpegQuality: 0.9, transparent: false, omit: [], number: "" },
};

/** Stored plans with any broken layer or element dropped on its own; the rest is kept. */
export function normalizePlan(input: unknown): Plan {
  const src = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof Plan, unknown>>;
  const layers = (Array.isArray(src.layers) ? src.layers : []).flatMap((l) => { const r = planLayerSchema.safeParse(l); return r.success ? [r.data] : []; });
  const uniq = layers.filter((l, i) => layers.findIndex((m) => m.id === l.id) === i);
  const ls = uniq.length ? uniq : DEFAULT_LAYERS;
  const ids = new Set(ls.map((l) => l.id));
  let points = 0;
  const elements = (Array.isArray(src.elements) ? src.elements : []).flatMap((e) => {
    const r = planElementSchema.safeParse(e);
    if (!r.success || points + r.data.pts.length > MAX_PLAN_POINTS) return [];
    points += r.data.pts.length;
    return [ids.has(r.data.layer) ? r.data : { ...r.data, layer: ls[0].id }];
  }).slice(0, MAX_PLAN_ELEMENTS);
  const origin = z.tuple([z.number().min(-180).max(180), z.number().min(-85).max(85)]).safeParse(src.origin);
  const show = planSchema.shape.show.safeParse({ ...DEFAULT_PLAN.show, ...(src.show && typeof src.show === "object" ? src.show : {}) });
  const snap = planSchema.shape.snap.safeParse({ ...DEFAULT_PLAN.snap, ...(src.snap && typeof src.snap === "object" ? src.snap : {}) });
  const style = planSchema.shape.style.safeParse({ ...DEFAULT_PLAN.style, ...(src.style && typeof src.style === "object" ? src.style : {}) });
  const tools = planSchema.shape.tools.safeParse({ ...DEFAULT_PLAN.tools, ...(src.tools && typeof src.tools === "object" ? src.tools : {}) });
  const sheet = planSchema.shape.sheet.safeParse({ ...DEFAULT_PLAN.sheet, ...(src.sheet && typeof src.sheet === "object" ? src.sheet : {}) });
  return {
    origin: origin.success ? origin.data : null,
    layers: ls,
    elements,
    active: typeof src.active === "string" && ids.has(src.active) ? src.active : ls[0].id,
    show: show.success ? show.data : DEFAULT_PLAN.show,
    snap: snap.success ? snap.data : DEFAULT_PLAN.snap,
    style: style.success ? style.data : DEFAULT_PLAN.style,
    tools: tools.success ? tools.data : DEFAULT_PLAN.tools,
    sheet: sheet.success ? sheet.data : DEFAULT_PLAN.sheet,
    hiddenFiles: (Array.isArray(src.hiddenFiles) ? src.hiddenFiles : []).filter((x): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(x)).slice(0, 100),
  };
}

export const planPoints = (p: Plan) => p.elements.reduce((s, e) => s + e.pts.length, 0);

let seq = 0;
/** A short id, unique within a plan. */
export function newId(prefix = "e"): string {
  seq = (seq + 1) % 1296;
  return `${prefix}${Date.now().toString(36)}${seq.toString(36).padStart(2, "0")}${Math.floor(Math.random() * 1296).toString(36).padStart(2, "0")}`;
}

/** Millimetre precision for storage. */
export const r3 = (v: number) => Math.round(v * 1000) / 1000;
export const roundPt = ([x, y]: XY): [number, number] => [r3(x), r3(y)];

// --- geometry ------------------------------------------------------------------------------------

export const closed = (e: PlanElement) => e.kind === "polygon" || e.kind === "rect" || e.kind === "clear";

/** Corners of a text's box (rough Helvetica width), anticlockwise from the anchor. */
export function textBox(e: PlanElement): XY[] {
  const h = e.size ?? 1, w = Math.max(h * 0.3, (e.text ?? "").length * h * 0.56);
  const a = ((e.angle ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const [x, y] = e.pts[0];
  return ([[0, 0], [w, 0], [w, h], [0, h]] as XY[]).map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
}

export type Box = [number, number, number, number];

export function bbox(e: PlanElement): Box {
  const pts = e.kind === "text" ? textBox(e) : e.kind === "parking" ? parkingRow(e).outline : e.pts;
  if (e.kind === "circle" || e.kind === "tree") { const [x, y] = e.pts[0], r = e.r ?? 0; return [x - r, y - r, x + r, y + r]; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}

export function unionBox(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  return boxes.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
}

/** The closest point on segment ab to p, and the distance. */
export function nearestOnSegment(p: XY, a: XY, b: XY): { q: XY; d: number } {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  const q: XY = [a[0] + t * dx, a[1] + t * dy];
  return { q, d: Math.hypot(p[0] - q[0], p[1] - q[1]) };
}

/** Segments of an element's outline (closed shapes include the closing side). */
export function segments(e: PlanElement): [XY, XY][] {
  if (e.kind === "parking") { const o = parkingRow(e).outline; return o.map((p, i) => [p, o[(i + 1) % o.length]]); }
  if (e.kind === "circle" || e.kind === "tree") {
    const [x, y] = e.pts[0], r = e.r ?? 0, n = 48;
    const ring: XY[] = Array.from({ length: n }, (_, i) => [x + r * Math.cos((i / n) * 2 * Math.PI), y + r * Math.sin((i / n) * 2 * Math.PI)]);
    return ring.map((p, i) => [p, ring[(i + 1) % n]]);
  }
  const pts = e.kind === "text" ? textBox(e) : e.pts;
  const out: [XY, XY][] = [];
  for (let i = 0; i + 1 < pts.length; i++) out.push([pts[i], pts[i + 1]]);
  if ((closed(e) || e.kind === "text") && pts.length > 2) out.push([pts[pts.length - 1], pts[0]]);
  return out;
}

export function pointInRing(p: XY, r: XY[]) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Whether p (metres) touches the element, within tol metres. Filled shapes are hit inside too. */
export function hits(e: PlanElement, p: XY, tol: number): boolean {
  const [x0, y0, x1, y1] = bbox(e);
  if (p[0] < x0 - tol || p[0] > x1 + tol || p[1] < y0 - tol || p[1] > y1 + tol) return false;
  if (e.kind === "text") return pointInRing(p, textBox(e)) || segments(e).some(([a, b]) => nearestOnSegment(p, a, b).d <= tol);
  if (e.kind === "circle") { const d = Math.hypot(p[0] - e.pts[0][0], p[1] - e.pts[0][1]); return Math.abs(d - (e.r ?? 0)) <= tol || (!!e.fill && d < (e.r ?? 0)); }
  if (e.kind === "tree") return Math.hypot(p[0] - e.pts[0][0], p[1] - e.pts[0][1]) <= (e.r ?? 0) + tol;
  if (e.kind === "parking") return pointInRing(p, parkingRow(e).outline) || segments(e).some(([a, b]) => nearestOnSegment(p, a, b).d <= tol);
  if (closed(e) && (e.fill || e.kind === "clear") && pointInRing(p, e.pts)) return true;
  return segments(e).some(([a, b]) => nearestOnSegment(p, a, b).d <= tol);
}

/** Inside the box (window) or touching it (crossing). */
export function inBox(e: PlanElement, b: Box, crossing: boolean): boolean {
  const [x0, y0, x1, y1] = bbox(e);
  if (!crossing) return x0 >= b[0] && x1 <= b[2] && y0 >= b[1] && y1 <= b[3];
  if (x1 < b[0] || x0 > b[2] || y1 < b[1] || y0 > b[3]) return false;
  const corners: XY[] = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]];
  const inside = (q: XY) => q[0] >= b[0] && q[0] <= b[2] && q[1] >= b[1] && q[1] <= b[3];
  if (e.kind !== "circle" && e.kind !== "text" && e.kind !== "tree" && e.pts.some(inside)) return true;
  if (e.kind === "tree") { const [x, y] = e.pts[0], r = e.r ?? 0; const cx = Math.max(b[0], Math.min(x, b[2])), cy = Math.max(b[1], Math.min(y, b[3])); return Math.hypot(x - cx, y - cy) <= r; }
  if (closed(e) && corners.some((c) => pointInRing(c, e.pts))) return true;
  if (e.kind === "parking" && corners.some((c) => pointInRing(c, parkingRow(e).outline))) return true;
  const edges: [XY, XY][] = corners.map((c, i) => [c, corners[(i + 1) % 4]]);
  return segments(e).some(([a, c]) => inside(a) || edges.some(([p, q]) => segmentsCross(a, c, p, q)));
}

function segmentsCross(a: XY, b: XY, c: XY, d: XY) {
  const o = (p: XY, q: XY, r: XY) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) <= 0 && o(c, d, a) * o(c, d, b) <= 0;
}

export function length(e: PlanElement): number {
  if (e.kind === "circle") return 2 * Math.PI * (e.r ?? 0);
  if (e.kind === "text" || e.kind === "tree") return 0;
  if (e.kind === "parking") return parkingRow(e).length;
  return segments(e).reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
}

export function ringArea(r: XY[]) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(a / 2);
}

export function area(e: PlanElement): number {
  if (e.kind === "circle" || e.kind === "tree") return Math.PI * (e.r ?? 0) ** 2;
  if (e.kind === "parking") { const p = parkingRow(e); return p.length * p.depth; }
  return closed(e) ? ringArea(e.pts) : 0;
}

// --- transforms ----------------------------------------------------------------------------------

export function translate(e: PlanElement, dx: number, dy: number): PlanElement {
  return { ...e, pts: e.pts.map(([x, y]) => roundPt([x + dx, y + dy])) };
}

/** Rotate about c by deg (anticlockwise). */
export function rotate(e: PlanElement, c: XY, deg: number): PlanElement {
  const a = (deg * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
  const pts = e.pts.map(([x, y]) => roundPt([c[0] + (x - c[0]) * co - (y - c[1]) * si, c[1] + (x - c[0]) * si + (y - c[1]) * co]));
  // a rotated rectangle is just a four-cornered shape
  const out: PlanElement = { ...e, pts, ...(e.kind === "rect" ? { kind: "polygon" as const } : {}) };
  if (e.kind === "text") out.angle = ((((e.angle ?? 0) + deg) % 360) + 540) % 360 - 180;
  return out;
}

/** Scale about c by k. */
export function scale(e: PlanElement, c: XY, k: number): PlanElement {
  const out: PlanElement = { ...e, pts: e.pts.map(([x, y]) => roundPt([c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k])) };
  if (e.r !== undefined) out.r = r3(e.r * k);
  if (e.depth !== undefined) out.depth = Math.min(50, Math.max(0.5, r3(e.depth * k)));
  if (e.bay !== undefined) out.bay = Math.min(20, Math.max(1, r3(e.bay * k)));
  if (e.size !== undefined) out.size = Math.max(0.01, r3(e.size * k));
  return out;
}

/** Mirror across the vertical (x) or horizontal (y) line through c. */
export function mirror(e: PlanElement, c: XY, axis: "x" | "y"): PlanElement {
  const pts = e.pts.map(([x, y]) => roundPt(axis === "x" ? [2 * c[0] - x, y] : [x, 2 * c[1] - y]));
  const out: PlanElement = { ...e, pts };
  if (e.kind === "text") out.angle = -(e.angle ?? 0);
  if (e.kind === "parking") out.side = e.side === -1 ? 1 : -1;
  return out;
}

export const boxCenter = (b: Box): XY => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];

/** Keep a direction to whole steps of `step` degrees from `from` (Shift while drawing). */
export function constrain(from: XY, to: XY, step = 15): XY {
  const dx = to[0] - from[0], dy = to[1] - from[1], L = Math.hypot(dx, dy);
  if (!L) return to;
  const a = Math.round(Math.atan2(dy, dx) / ((step * Math.PI) / 180)) * ((step * Math.PI) / 180);
  return [from[0] + L * Math.cos(a), from[1] + L * Math.sin(a)];
}

/** The point at `dist` from `from` towards `toward` (typed lengths). */
export function atDistance(from: XY, toward: XY, dist: number): XY {
  const dx = toward[0] - from[0], dy = toward[1] - from[1], L = Math.hypot(dx, dy);
  // no direction yet (the mouse has not moved): east
  if (L < 1e-9) return [from[0] + dist, from[1]];
  return [from[0] + (dx / L) * dist, from[1] + (dy / L) * dist];
}

// --- snapping ------------------------------------------------------------------------------------

export type SnapKind = "point" | "mid" | "center" | "edge" | "grid";
export interface Snap { p: XY; kind: SnapKind }

/** Points worth snapping to on an element: vertices, side midpoints, a circle's centre and quarter points. */
export function snapTargets(e: PlanElement): { p: XY; kind: SnapKind }[] {
  if (e.kind === "tree") return [{ p: e.pts[0], kind: "center" }];
  if (e.kind === "parking") {
    const o = parkingRow(e).outline;
    return [...o.map((p) => ({ p, kind: "point" as const })), ...o.map((p, i) => ({ p: [(p[0] + o[(i + 1) % 4][0]) / 2, (p[1] + o[(i + 1) % 4][1]) / 2] as XY, kind: "mid" as const }))];
  }
  if (e.kind === "circle") {
    const [x, y] = e.pts[0], r = e.r ?? 0;
    return [{ p: [x, y], kind: "center" }, ...([[r, 0], [0, r], [-r, 0], [0, -r]] as XY[]).map(([u, v]) => ({ p: [x + u, y + v] as XY, kind: "point" as const }))];
  }
  if (e.kind === "text") return [{ p: e.pts[0], kind: "point" }];
  const out: { p: XY; kind: SnapKind }[] = e.pts.map((p) => ({ p, kind: "point" as const }));
  for (const [a, b] of segments(e)) out.push({ p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], kind: "mid" });
  return out;
}

/** Points sorted by x for quick lookups near the cursor. */
export class PointIndex {
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  readonly kinds: Uint8Array;
  static readonly KINDS: SnapKind[] = ["point", "mid", "center", "edge", "grid"];
  constructor(points: { p: XY; kind: SnapKind }[]) {
    const order = points.map((_, i) => i).sort((a, b) => points[a].p[0] - points[b].p[0]);
    this.xs = new Float64Array(order.map((i) => points[i].p[0]));
    this.ys = new Float64Array(order.map((i) => points[i].p[1]));
    this.kinds = new Uint8Array(order.map((i) => PointIndex.KINDS.indexOf(points[i].kind)));
  }
  get size() { return this.xs.length; }
  /** The nearest point within tol of p whose kind is allowed, or null. */
  nearest(p: XY, tol: number, allow: (k: SnapKind) => boolean): Snap | null {
    const xs = this.xs;
    let lo = 0, hi = xs.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (xs[m] < p[0] - tol) lo = m + 1; else hi = m; }
    let best: Snap | null = null, bd = tol;
    for (let i = lo; i < xs.length && xs[i] <= p[0] + tol; i++) {
      const k = PointIndex.KINDS[this.kinds[i]];
      if (!allow(k)) continue;
      const d = Math.hypot(xs[i] - p[0], this.ys[i] - p[1]);
      if (d <= bd) { bd = d; best = { p: [xs[i], this.ys[i]], kind: k }; }
    }
    return best;
  }
}

export interface SnapOptions { point: boolean; mid: boolean; edge: boolean; grid: boolean; gridStep: number }

/**
 * Snap p to the nearest target within tol: points first (vertices, centres), then midpoints, then
 * the nearest point on an edge, then the grid.
 */
export function snapPoint(p: XY, tol: number, o: SnapOptions, index: PointIndex | null, edges: [XY, XY][]): Snap | null {
  if (index && (o.point || o.mid)) {
    const hit = index.nearest(p, tol, (k) => (k === "point" || k === "center" ? o.point : k === "mid" ? o.mid : false));
    if (hit) return hit;
  }
  if (o.edge) {
    let best: Snap | null = null, bd = tol;
    for (const [a, b] of edges) {
      if (Math.min(a[0], b[0]) - tol > p[0] || Math.max(a[0], b[0]) + tol < p[0] || Math.min(a[1], b[1]) - tol > p[1] || Math.max(a[1], b[1]) + tol < p[1]) continue;
      const { q, d } = nearestOnSegment(p, a, b);
      if (d <= bd) { bd = d; best = { p: q, kind: "edge" }; }
    }
    if (best) return best;
  }
  if (o.grid && o.gridStep > 0) return { p: [Math.round(p[0] / o.gridStep) * o.gridStep, Math.round(p[1] / o.gridStep) * o.gridStep], kind: "grid" };
  return null;
}

/** A new element with the layer's colour and the usual defaults. */
export function makeElement(kind: PlanKind, layer: PlanLayer, pts: XY[], extra: Partial<PlanElement> = {}): PlanElement {
  return {
    id: newId(), layer: layer.id, kind, pts: pts.map(roundPt),
    stroke: kind === "text" ? null : layer.color, width: kind === "text" ? 0 : 0.35, dash: "solid",
    fill: kind === "text" ? layer.color : null, fillOpacity: kind === "text" ? 1 : 0.35, opacity: 1,
    ...extra,
  };
}

// --- site elements -------------------------------------------------------------------------------

/** A parking row from its baseline: the outline, the lines between bays, and the number of bays. */
export function parkingRow(e: PlanElement): { outline: XY[]; dividers: [XY, XY][]; count: number; length: number; depth: number } {
  const a = e.pts[0], b = e.pts[1] ?? [e.pts[0][0] + 1, e.pts[0][1]];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  const u: XY = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const side = e.side ?? 1, d = e.depth ?? 5, w = e.bay ?? 2.5;
  const n: XY = [-u[1] * side, u[0] * side];
  const at = (t: number, k: number): XY => [a[0] + u[0] * t + n[0] * k, a[1] + u[1] * t + n[1] * k];
  const count = Math.max(0, Math.floor(L / w + 1e-6));
  const dividers: [XY, XY][] = [];
  for (let i = 0; i <= count; i++) dividers.push([at(i * w, 0), at(i * w, d)]);
  return { outline: [a, b, at(L, d), at(0, d)], dividers, count, length: L, depth: d };
}

/** Points along a path every `spacing` metres, starting at its first point (a row of trees). */
export function alongPath(path: XY[], spacing: number): XY[] {
  if (!path.length || spacing <= 0) return [];
  const out: XY[] = [path[0]];
  let carry = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = spacing - carry;
    while (t <= L + 1e-9) { out.push([a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]); t += spacing; }
    carry = L - (t - spacing);
  }
  return out;
}

const signedRing = (r: XY[]) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return a / 2; };

/** The ring anticlockwise. */
export const ccw = (r: XY[]): XY[] => (signedRing(r) < 0 ? [...r].reverse() : r);

/** Each corner moved inward along its bisector so every side moves in by d (sides keep their direction). */
export function insetRing(r: XY[], d: number): XY[] {
  const n = r.length;
  return r.map((cur, i) => {
    const prev = r[(i - 1 + n) % n], next = r[(i + 1) % n];
    const e1 = [cur[0] - prev[0], cur[1] - prev[1]], e2 = [next[0] - cur[0], next[1] - cur[1]];
    const l1 = Math.hypot(e1[0], e1[1]) || 1, l2 = Math.hypot(e2[0], e2[1]) || 1;
    const n1 = [-e1[1] / l1, e1[0] / l1], n2 = [-e2[1] / l2, e2[0] / l2];
    let bx = n1[0] + n2[0], by = n1[1] + n2[1];
    const bl = Math.hypot(bx, by);
    if (bl < 1e-9) { bx = n1[0]; by = n1[1]; } else { bx /= bl; by /= bl; }
    const cos = Math.max(0.2, bx * n1[0] + by * n1[1]);
    return [cur[0] + (bx * d) / cos, cur[1] + (by * d) / cos] as XY;
  });
}

/**
 * A hipped roof over a footprint: one sloped face per side, up to the inset where the first side
 * would vanish, and the flat top (a ridge line for a rectangle). Faces carry their outward
 * direction for shading.
 */
export function hipRoof(ring: XY[]): { faces: { pts: XY[]; out: XY }[]; top: XY[] } {
  const r = ccw(ring);
  const n = r.length;
  if (n < 3) return { faces: [], top: r };
  const [x0, y0, x1, y1] = r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
  const ok = (d: number) => {
    const q = insetRing(r, d);
    for (let i = 0; i < n; i++) {
      const a = r[i], b = r[(i + 1) % n], c = q[i], e = q[(i + 1) % n];
      if ((b[0] - a[0]) * (e[0] - c[0]) + (b[1] - a[1]) * (e[1] - c[1]) <= 0) return false;
    }
    return signedRing(q) > 0;
  };
  let lo = 0, hi = Math.min(x1 - x0, y1 - y0) / 2;
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; }
  const top = insetRing(r, lo);
  const faces = r.map((a, i) => {
    const b = r[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { pts: [a, b, top[(i + 1) % n], top[i]], out: [(b[1] - a[1]) / L, -(b[0] - a[0]) / L] as XY };
  });
  return { faces, top };
}

/** The ground offset of a shadow for something h metres tall, with light from `light`° (clockwise from north) at `alt`° high. */
export function shadowOffset(h: number, light: number, alt: number): XY {
  const k = h / Math.tan((Math.max(5, alt) * Math.PI) / 180);
  const a = (light * Math.PI) / 180;
  return [-Math.sin(a) * k, -Math.cos(a) * k];
}

/** The shadow of a vertical prism on level ground: the footprint moved by v, joined to it side by side. */
export function prismShadow(ring: XY[], v: XY): XY[][] {
  const moved = ring.map(([x, y]) => [x + v[0], y + v[1]] as XY);
  const out: XY[][] = [moved];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    out.push([a, b, [b[0] + v[0], b[1] + v[1]], [a[0] + v[0], a[1] + v[1]]]);
  }
  return out;
}

/** Areas of the plan that clear the surroundings, and a test for whether a point lies in one. */
export function clearing(elements: PlanElement[], visibleLayers: Set<string>) {
  const zones = elements.filter((e) => e.kind === "clear" && visibleLayers.has(e.layer) && e.pts.length >= 3).map((e) => ({ ring: e.pts, box: bbox(e), what: e.clears ?? "trees" }));
  const inside = (p: XY, what: "trees" | "buildings") => zones.some((z) => (z.what === "all" || z.what === what) && p[0] >= z.box[0] && p[0] <= z.box[2] && p[1] >= z.box[1] && p[1] <= z.box[3] && pointInRing(p, z.ring));
  return { count: zones.length, tree: (p: XY) => inside(p, "trees"), building: (p: XY) => inside(p, "buildings") };
}

/** A ring's average corner, enough to tell which side of a cleared edge a building is on. */
export const ringCenter = (r: XY[]): XY => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length];
