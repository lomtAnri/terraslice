import { DIAGRAM_KINDS, type DiagramKind } from "../settings";
import { BRIDGE_WIDTH } from "./bridges";
import type { Scene } from "./scene";
import type { XY } from "./types";
import { BUILDING_CATEGORIES } from "./building-style";
import { heightField, hoursLabel, sunBand, sunBandLabel, sunHours, sunSamples, SUN_HOUR_COLORS, type Crown } from "./sunlight";
import { bandLabel, DIR_NAMES, roseRings, SEASON_NAMES, WIND_BANDS, WIND_COLORS, WIND_DIRS, windRose, type WindClimate, type WindSeason } from "./wind";

/**
 * Site analysis diagrams, drawn inside a circle or square around the site centre: figure-ground, streets
 * and green space, building heights, walking distance, modelled road noise, shadows. The engine
 * returns world-space drawing primitives (metres, x east, y north, around the area centre) and a
 * legend; the studio lays them out on a card and exports SVG, PNG and PDF.
 */

export const DIAGRAMS = DIAGRAM_KINDS;
export type { DiagramKind };

export const DIAGRAM_INFO: Record<DiagramKind, { title: string; blurb: string }> = {
  figure: { title: "Figure-ground", blurb: "Buildings in black on white: the grain of the built fabric." },
  streets: { title: "Streets and green", blurb: "Roads by class, paths, railways, water, parks and woods." },
  heights: { title: "Building heights", blurb: "Buildings coloured by height, from OpenStreetMap heights and floor counts." },
  walk: { title: "Walking distance", blurb: "How far you can walk from the centre along streets and paths." },
  noise: { title: "Road noise", blurb: "A modelled estimate of road and rail traffic noise, in decibels." },
  landuse: { title: "Land use", blurb: "What the land is used for: housing, business, industry, schools, parks, farmland, from OpenStreetMap." },
  use: { title: "Building use", blurb: "Buildings coloured by what they are used for, where OpenStreetMap says." },
  age: { title: "Building age", blurb: "Buildings coloured by the year they were built, where OpenStreetMap has it." },
  elevation: { title: "Elevation", blurb: "Height bands of the terrain with contour lines." },
  slope: { title: "Slope", blurb: "How steep the ground is, in percent, from the terrain model." },
  aspect: { title: "Aspect", blurb: "Which way the ground faces, from the terrain model." },
  shadow: { title: "Shadows", blurb: "Building shadows on the ground at a date and time." },
  sunhours: { title: "Sun hours", blurb: "Hours of direct sun on the ground in a day, with shadows from terrain, buildings and trees." },
  wind: { title: "Wind", blurb: "How often the wind blows from each direction, and how strongly, from hourly weather records." },
  sketch: { title: "3D sketch", blurb: "The buildings as a line drawing in 3D." },
};

/** A stroke width: metres on the ground, or a fixed line weight on paper (mm). */
export type Width = { m: number } | { mm: number };

export type DPrim =
  | { t: "poly"; rings: XY[][]; fill?: string; stroke?: string; width?: Width; dash?: number[] }
  /** one or more polylines in the same style */
  | { t: "line"; pts: XY[][]; stroke: string; width: Width; dash?: number[] }
  /** many dots of a few colours: xy pairs and a colour index per dot */
  | { t: "dots"; xy: Float32Array; color: Uint8Array; palette: string[]; r: Width }
  | { t: "mark"; x: number; y: number; color: string };

export interface LegendItem { label: string; color: string; kind: "fill" | "line" | "dot" | "dash"; outline?: string }

export interface Diagram {
  kind: DiagramKind;
  shape: FrameShape;
  title: string;
  /** a line under the title: method and data notes */
  note: string;
  radius: number;
  /** ground colour inside the frame */
  ground: string;
  /** drawn inside the frame, in order */
  prims: DPrim[];
  /** drawn faded outside the frame (and under the inside) */
  context: DPrim[];
  legend: LegendItem[];
}

export type FrameShape = "circle" | "square";

export interface DiagramOptions {
  radius: number;
  /** the frame: a circle of the radius, or a square of twice the radius (default circle) */
  shape?: FrameShape;
  /** walking: speed (km/h) and the minute bands */
  walkSpeed: number;
  walkMinutes: number[];
  /** shadows: sun positions, the first is the main one; labels name the time */
  suns: { azimuth: number; altitude: number; label: string }[];
  /** shadows: the date in words */
  when?: string;
  /** sun hours: the days averaged (YYYY-MM-DD), the period in words, the hours that count as enough and whether crowns shade */
  sunHours?: { dates: string[]; label: string; min: number; trees: boolean } | null;
  /** wind: the counted hours for the site and the months to show; null while loading or unavailable */
  wind?: { climate: WindClimate; season: WindSeason } | null;
}

const FOOT = new Set(["footway", "path", "cycleway", "bridleway", "steps", "pedestrian", "track", "corridor"]);
const MAJOR = new Set(["motorway", "trunk", "primary", "motorway_link", "trunk_link", "primary_link"]);
const MID = new Set(["secondary", "tertiary", "secondary_link", "tertiary_link"]);

const near = (rings: XY[][], R: number) => rings[0]?.some(([x, y]) => x * x + y * y < (R * 1.6) ** 2);
const roadWidth = (cls: string) => BRIDGE_WIDTH[cls] ?? 6;

/** Water, parks and woods as a base for most diagrams. */
function baseAreas(scene: Scene, colors: { water: string; green: string; wood: string }): DPrim[] {
  const out: DPrim[] = [];
  for (const a of scene.areas) {
    const fill = a.kind === "water" ? colors.water : a.cls === "forest" || a.cls === "wood" || a.cls === "scrub" ? colors.wood : colors.green;
    out.push({ t: "poly", rings: a.rings, fill });
  }
  return out;
}

/** Polylines grouped by a style key, so each style is one primitive. */
function grouped<T>(items: T[], key: (t: T) => string | null, pts: (t: T) => XY[], make: (k: string, pts: XY[][]) => DPrim): DPrim[] {
  const groups = new Map<string, XY[][]>();
  for (const it of items) {
    const k = key(it);
    if (k === null) continue;
    const g = groups.get(k);
    if (g) g.push(pts(it)); else groups.set(k, [pts(it)]);
  }
  return [...groups].map(([k, p]) => make(k, p));
}

function waterways(scene: Scene, color: string): DPrim[] {
  const w = (c: string) => (c === "river" ? 8 : c === "canal" ? 6 : 2);
  return grouped(scene.lines.filter((l) => l.kind === "waterway" && !l.tunnel), (l) => String(w(l.cls)), (l) => l.pts, (k, pts) => ({ t: "line", pts, stroke: color, width: { m: Number(k) } }));
}

const roadsOf = (scene: Scene) => scene.lines.filter((l) => l.kind === "road" && !l.tunnel);
const railsOf = (scene: Scene) => scene.lines.filter((l) => l.kind === "railway" && !l.tunnel && l.cls !== "subway");

function buildingsOf(scene: Scene) {
  // footprints only: parts sit on top of their outlines
  return scene.buildings.filter((b) => !b.part);
}

function contextFrom(scene: Scene): DPrim[] {
  const out: DPrim[] = baseAreas(scene, { water: "#d5e4f0", green: "#e6eedd", wood: "#dfe9d5" });
  out.push(...grouped(roadsOf(scene), (l) => String(roadWidth(l.cls)), (l) => l.pts, (k, pts) => ({ t: "line", pts, stroke: "#e4e4e4", width: { m: Number(k) } })));
  for (const b of buildingsOf(scene)) out.push({ t: "poly", rings: b.rings, fill: "#d6d6d6" });
  return out;
}

function figure(scene: Scene): Partial<Diagram> {
  return {
    ground: "#ffffff", note: "Buildings from OpenStreetMap.",
    prims: buildingsOf(scene).map((b) => ({ t: "poly", rings: b.rings, fill: "#111111" }) as DPrim),
    legend: [{ label: "Building", color: "#111111", kind: "fill" }],
  };
}

function streets(scene: Scene): Partial<Diagram> {
  const prims: DPrim[] = baseAreas(scene, { water: "#a9cbe6", green: "#cfe3bf", wood: "#b5d29f" });
  prims.push(...waterways(scene, "#8db9de"));
  const roads = roadsOf(scene);
  const car = roads.filter((l) => !FOOT.has(l.cls));
  const fill = (c: string) => (MAJOR.has(c) ? "#f3c86b" : MID.has(c) ? "#fde6b2" : "#ffffff");
  // casings first, then fills, so junctions read as one network
  prims.push(...grouped(car, (l) => String(roadWidth(l.cls) + 2), (l) => l.pts, (k, pts) => ({ t: "line", pts, stroke: "#8e8a83", width: { m: Number(k) } })));
  prims.push({ t: "line", pts: roads.filter((l) => FOOT.has(l.cls)).map((l) => l.pts), stroke: "#a27d55", width: { mm: 0.25 }, dash: [1.2, 0.8] });
  prims.push(...grouped(car, (l) => `${roadWidth(l.cls)}|${fill(l.cls)}`, (l) => l.pts, (k, pts) => ({ t: "line", pts, stroke: k.split("|")[1], width: { m: Number(k.split("|")[0]) } })));
  const rails = railsOf(scene).map((l) => l.pts);
  prims.push({ t: "line", pts: rails, stroke: "#55525a", width: { mm: 0.6 } });
  prims.push({ t: "line", pts: rails, stroke: "#ffffff", width: { mm: 0.3 }, dash: [1.5, 1.5] });
  for (const b of buildingsOf(scene)) prims.push({ t: "poly", rings: b.rings, fill: "#d9d1c3", stroke: "#a69d8d", width: { mm: 0.1 } });
  return {
    ground: "#f4f2ed", note: "Roads, paths, railways, water and green space from OpenStreetMap.", prims,
    legend: [
      { label: "Building", color: "#d9d1c3", kind: "fill", outline: "#a69d8d" },
      { label: "Major road", color: "#f3c86b", kind: "line", outline: "#8e8a83" },
      { label: "Street", color: "#ffffff", kind: "line", outline: "#8e8a83" },
      { label: "Footpath", color: "#a27d55", kind: "dash" },
      { label: "Railway", color: "#55525a", kind: "line" },
      { label: "Park, grass", color: "#cfe3bf", kind: "fill" },
      { label: "Woods", color: "#b5d29f", kind: "fill" },
      { label: "Water", color: "#a9cbe6", kind: "fill" },
    ],
  };
}

export const HEIGHT_CLASSES = [
  { max: 7, label: "Up to 7 m (1–2 floors)", color: "#fde0c5" },
  { max: 13, label: "7–13 m (3–4 floors)", color: "#f8b48a" },
  { max: 22, label: "13–22 m (5–7 floors)", color: "#ef7b5a" },
  { max: 37, label: "22–37 m (8–12 floors)", color: "#cf3e45" },
  { max: Infinity, label: "Over 37 m (13+ floors)", color: "#7d1a3f" },
];

function heights(scene: Scene, R: number): Partial<Diagram> {
  const prims: DPrim[] = baseAreas(scene, { water: "#d3e3f0", green: "#e9efe2", wood: "#e2ebd9" });
  let tagged = 0, inside = 0;
  for (const b of buildingsOf(scene)) {
    const top = b.minHeight + b.height;
    if (near(b.rings, R)) { inside++; if (b.tagged) tagged++; }
    if (!b.tagged) { prims.push({ t: "poly", rings: b.rings, fill: "#ececec", stroke: "#b8b8b8", width: { mm: 0.1 } }); continue; }
    const c = HEIGHT_CLASSES.find((k) => top <= k.max)!;
    prims.push({ t: "poly", rings: b.rings, fill: c.color, stroke: "#ffffff", width: { mm: 0.08 } });
  }
  return {
    ground: "#ffffff", prims,
    note: `Heights and floor counts from OpenStreetMap (a floor counted as about 3 m). ${tagged} of ${inside} buildings near the centre have one mapped.`,
    legend: [...HEIGHT_CLASSES.map((k) => ({ label: k.label, color: k.color, kind: "fill" as const })), { label: "Height not mapped", color: "#ececec", kind: "fill", outline: "#b8b8b8" }],
  };
}

/** Street network distances (metres) from the point nearest the centre. */
export function walkDistances(scene: Scene, center: XY = [0, 0]) {
  const key = (p: XY) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  const ids = new Map<string, number>();
  const pts: XY[] = [];
  const adj: { to: number; w: number }[][] = [];
  const node = (p: XY) => {
    const k = key(p);
    let i = ids.get(k);
    if (i === undefined) { i = pts.length; ids.set(k, i); pts.push(p); adj.push([]); }
    return i;
  };
  const segs: { a: number; b: number }[] = [];
  for (const l of scene.lines) {
    if (l.kind !== "road" || l.cls === "motorway" || l.cls === "motorway_link") continue;
    for (let i = 1; i < l.pts.length; i++) {
      const a = node(l.pts[i - 1]), b = node(l.pts[i]);
      if (a === b) continue;
      const w = Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]);
      adj[a].push({ to: b, w }); adj[b].push({ to: a, w });
      segs.push({ a, b });
    }
  }
  const dist = new Float64Array(pts.length).fill(Infinity);
  if (!pts.length) return { pts, dist, segs, start: null as XY | null };
  // start on the nearest stretch of street (its two ends, plus the walk to it)
  let best = Infinity, sa = 0, sb = 0, st = 0;
  for (const s of segs) {
    const [ax, ay] = pts[s.a], [bx, by] = pts[s.b];
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((center[0] - ax) * dx + (center[1] - ay) * dy) / l2));
    const d = Math.hypot(ax + dx * t - center[0], ay + dy * t - center[1]);
    if (d < best) { best = d; sa = s.a; sb = s.b; st = t; }
  }
  const segLen = Math.hypot(pts[sb][0] - pts[sa][0], pts[sb][1] - pts[sa][1]);
  // binary heap Dijkstra
  const heap: [number, number][] = [];
  const push = (d: number, i: number) => {
    heap.push([d, i]);
    let k = heap.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; }
    }
    return top;
  };
  dist[sa] = st * segLen; dist[sb] = (1 - st) * segLen;
  push(dist[sa], sa); push(dist[sb], sb);
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i]) continue;
    for (const e of adj[i]) { const nd = d + e.w; if (nd < dist[e.to]) { dist[e.to] = nd; push(nd, e.to); } }
  }
  const start: XY = [pts[sa][0] + (pts[sb][0] - pts[sa][0]) * st, pts[sa][1] + (pts[sb][1] - pts[sa][1]) * st];
  return { pts, dist, segs, start, offset: best };
}

export const WALK_COLORS = ["#4b1d6b", "#8a4fb0", "#c79fdd", "#e9dcf2"];
const WALK_TINTS = ["#d9c2e9", "#e7d9f1", "#f3edf8", "#f8f5fb"];

function walk(scene: Scene, o: DiagramOptions): Partial<Diagram> {
  const { pts, dist, segs, start } = walkDistances(scene);
  const perMin = (o.walkSpeed * 1000) / 60;
  const bands = o.walkMinutes.map((m) => m * perMin);
  const band = (d: number) => { for (let k = 0; k < bands.length; k++) if (d <= bands[k]) return k; return -1; };
  // pieces of about half a minute's walk, each coloured by the time to reach its middle
  const pieces: XY[][][] = bands.map(() => []), further: XY[][] = [];
  const piece = Math.max(5, perMin / 2);
  for (const s of segs) {
    const [ax, ay] = pts[s.a], [bx, by] = pts[s.b];
    const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / piece));
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, tm = (t0 + t1) / 2;
      const d = Math.min(dist[s.a] + tm * L, dist[s.b] + (1 - tm) * L);
      const k = band(d);
      const seg: XY[] = [[ax + (bx - ax) * t0, ay + (by - ay) * t0], [ax + (bx - ax) * t1, ay + (by - ay) * t1]];
      (k < 0 ? further : pieces[k]).push(seg);
    }
  }
  const prims: DPrim[] = baseAreas(scene, { water: "#d6e6f2", green: "#edf2e7", wood: "#e6eedf" });
  // soft areas: wide strokes along every reachable street, the furthest band first
  const soft = Math.max(30, o.radius * 0.07);
  for (let k = bands.length - 1; k >= 0; k--) {
    const all = pieces.slice(0, k + 1).flat();
    if (all.length) prims.push({ t: "line", pts: all, stroke: WALK_TINTS[k], width: { m: soft } });
  }
  for (const b of buildingsOf(scene)) prims.push({ t: "poly", rings: b.rings, fill: "#ffffff", stroke: "#a49dab", width: { mm: 0.08 } });
  if (further.length) prims.push({ t: "line", pts: further, stroke: "#c9c5cc", width: { mm: 0.2 } });
  for (let k = bands.length - 1; k >= 0; k--) if (pieces[k].length) prims.push({ t: "line", pts: pieces[k], stroke: WALK_COLORS[k], width: { mm: 0.5 } });
  if (start) prims.push({ t: "mark", x: start[0], y: start[1], color: "#d12b4b" });
  const speed = String(o.walkSpeed).replace(/\.0$/, "");
  return {
    ground: "#ffffff", prims,
    note: segs.length ? `Along streets and paths at ${speed} km/h, from the street point nearest the centre (motorways excluded).` : "No street network was found here.",
    legend: [
      ...o.walkMinutes.map((m, k) => ({ label: `${k ? `${o.walkMinutes[k - 1]}–${m}` : `Up to ${m}`} min walk`, color: WALK_COLORS[k], kind: "line" as const })),
      { label: "Further", color: "#c9c5cc", kind: "line" },
      { label: "Start", color: "#d12b4b", kind: "dot" },
    ],
  };
}

/** Sound level 10 m from a road or railway, dB(A), by class (typical daytime traffic). */
export const NOISE_SOURCE: Record<string, number> = {
  motorway: 78, trunk: 75, primary: 72, secondary: 69, tertiary: 66, motorway_link: 70, trunk_link: 68, primary_link: 66, secondary_link: 64, tertiary_link: 62,
  unclassified: 60, residential: 59, living_street: 53, service: 53, road: 58, busway: 66, minor: 58,
  rail: 67, light_rail: 62, tram: 62, narrow_gauge: 62, monorail: 58, funicular: 52,
};
export const NOISE_BANDS = [
  { min: 50, label: "50–55 dB", color: "#a9d67b" },
  { min: 55, label: "55–60 dB", color: "#e2df5f" },
  { min: 60, label: "60–65 dB", color: "#f4b04a" },
  { min: 65, label: "65–70 dB", color: "#e8673c" },
  { min: 70, label: "70–75 dB", color: "#c4294a" },
  { min: 75, label: "Over 75 dB", color: "#6d1a5c" },
];

export interface NoiseSource { ax: number; ay: number; bx: number; by: number; e: number }

/**
 * Modelled level at a point: each stretch of road a finite line source (by the angle it fills),
 * falling 4.5 dB per doubling of distance (a line over soft ground), energies added.
 */
export function noiseAt(x: number, y: number, sources: NoiseSource[]): number {
  let sum = 0;
  for (const s of sources) {
    const dx = s.bx - s.ax, dy = s.by - s.ay, len = Math.hypot(dx, dy);
    if (len < 0.01) continue;
    const perp = Math.max(3, Math.abs((x - s.ax) * dy - (y - s.ay) * dx) / len);
    let th = Math.abs(Math.atan2(s.ax - x, s.ay - y) - Math.atan2(s.bx - x, s.by - y));
    if (th > Math.PI) th = 2 * Math.PI - th;
    sum += s.e * (10 / perp) ** 1.5 * (th / Math.PI);
  }
  return sum > 0 ? 10 * Math.log10(sum) : 0;
}

/** Douglas–Peucker: fewer, longer stretches for the noise model. */
function simplify(pts: XY[], tol: number): XY[] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    const [ax, ay] = pts[i], [bx, by] = pts[j];
    const L = Math.hypot(bx - ax, by - ay) || 1;
    let best = -1, bi = -1;
    for (let k = i + 1; k < j; k++) {
      const d = Math.abs((pts[k][0] - ax) * (by - ay) - (pts[k][1] - ay) * (bx - ax)) / L;
      if (d > best) { best = d; bi = k; }
    }
    if (best > tol) { keep[bi] = 1; stack.push([i, bi], [bi, j]); }
  }
  return pts.filter((_, k) => keep[k]);
}

const NOISE_REACH = 800;

function noise(scene: Scene, R: number, square: boolean): Partial<Diagram> {
  const step = Math.max(4, R / 30);
  // stretches of road near enough to matter, in a coarse grid
  const cell = 300;
  const grid = new Map<string, NoiseSource[]>();
  let count = 0;
  for (const l of scene.lines) {
    if ((l.kind !== "road" && l.kind !== "railway") || l.tunnel) continue;
    const L = NOISE_SOURCE[l.cls];
    if (!L) continue;
    const p = simplify(l.pts, Math.max(1.5, step * 0.15));
    for (let i = 1; i < p.length; i++) {
      const s: NoiseSource = { ax: p[i - 1][0], ay: p[i - 1][1], bx: p[i][0], by: p[i][1], e: 10 ** (L / 10) };
      const mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
      if (Math.hypot(mx, my) > R * Math.SQRT2 + NOISE_REACH + Math.hypot(s.bx - s.ax, s.by - s.ay)) continue;
      const k = `${Math.floor(mx / cell)},${Math.floor(my / cell)}`;
      const g = grid.get(k); if (g) g.push(s); else grid.set(k, [s]);
      count++;
    }
  }
  const reach = Math.ceil(NOISE_REACH / cell);
  const inBuilding = buildingTester(scene);
  const xy: number[] = [], color: number[] = [];
  for (let y = -R + step / 2; y <= R; y += step) for (let x = -R + step / 2; x <= R; x += step) {
    if ((!square && x * x + y * y > R * R) || inBuilding(x, y)) continue;
    const ci = Math.floor(x / cell), cj = Math.floor(y / cell);
    const near: NoiseSource[] = [];
    for (let i = ci - reach; i <= ci + reach; i++) for (let j = cj - reach; j <= cj + reach; j++) { const g = grid.get(`${i},${j}`); if (g) near.push(...g); }
    const L = noiseAt(x, y, near);
    let k = -1;
    for (let b = 0; b < NOISE_BANDS.length; b++) if (L >= NOISE_BANDS[b].min) k = b;
    if (k < 0) continue;
    xy.push(x, y); color.push(k);
  }
  const prims: DPrim[] = baseAreas(scene, { water: "#dbe8f2", green: "#f0f3ec", wood: "#ebf0e5" });
  for (const b of buildingsOf(scene)) prims.push({ t: "poly", rings: b.rings, fill: "#ffffff", stroke: "#8f8a85", width: { mm: 0.1 } });
  prims.push({ t: "dots", xy: new Float32Array(xy), color: new Uint8Array(color), palette: NOISE_BANDS.map((b) => b.color), r: { m: step * 0.34 } });
  prims.push({ t: "line", pts: [...roadsOf(scene).filter((l) => !FOOT.has(l.cls)), ...railsOf(scene)].map((l) => l.pts), stroke: "#6f6a66", width: { mm: 0.12 } });
  return {
    ground: "#ffffff", prims,
    note: count
      ? "Modelled from road and rail classes (typical daytime traffic, open ground, no screening by buildings). An estimate, not a measurement."
      : "No roads or railways were found near the centre.",
    legend: NOISE_BANDS.map((b) => ({ label: b.label, color: b.color, kind: "dot" as const })),
  };
}

/** Point-in-building test with a coarse grid index. */
function buildingTester(scene: Scene) {
  const cell = 25;
  const grid = new Map<string, XY[][][]>();
  for (const b of buildingsOf(scene)) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of b.rings[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(y0 / cell); j <= Math.floor(y1 / cell); j++) {
      const k = `${i},${j}`; const list = grid.get(k); if (list) list.push(b.rings); else grid.set(k, [b.rings]);
    }
  }
  const inRing = (r: XY[], x: number, y: number) => {
    let c = false;
    for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [xi, yi] = r[i], [xk, yk] = r[k]; if ((yi > y) !== (yk > y) && x < ((xk - xi) * (y - yi)) / (yk - yi) + xi) c = !c; }
    return c;
  };
  return (x: number, y: number) => (grid.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`) ?? []).some((rings) => inRing(rings[0], x, y) && !rings.slice(1).some((h) => inRing(h, x, y)));
}

/**
 * Shadow of an extruded footprint on level ground: the walls swept along the sun's offset plus
 * the footprint moved by it (courtyards stay open where the sun reaches them).
 */
export function shadowPolys(rings: XY[][], height: number, azimuth: number, altitude: number, cap: number): XY[][][] {
  if (altitude <= 0.5 || height <= 0) return [];
  const len = Math.min(cap, height / Math.tan((altitude * Math.PI) / 180));
  // shadows fall away from the sun
  const ox = -Math.sin((azimuth * Math.PI) / 180) * len, oy = -Math.cos((azimuth * Math.PI) / 180) * len;
  const out: XY[][][] = [];
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    if (a[0] === b[0] && a[1] === b[1]) continue;
    out.push([[a, b, [b[0] + ox, b[1] + oy], [a[0] + ox, a[1] + oy]]]);
  }
  out.push(rings.map((r) => r.map(([x, y]) => [x + ox, y + oy] as XY)));
  return out;
}

const SHADOW_COLORS = ["#5d6470", "#b4bac3"];

function shadow(scene: Scene, o: DiagramOptions): Partial<Diagram> {
  const prims: DPrim[] = baseAreas(scene, { water: "#9fc2e0", green: "#dfeacf", wood: "#d2e2bf" });
  prims.push(...waterways(scene, "#8ab3d8"));
  const cap = o.radius * 3;
  // the extra times underneath in a lighter tone, the main time on top
  for (let k = o.suns.length - 1; k >= 0; k--) {
    const s = o.suns[k];
    for (const b of buildingsOf(scene)) for (const q of shadowPolys(b.rings, b.minHeight + b.height, s.azimuth, s.altitude, cap)) prims.push({ t: "poly", rings: q, fill: SHADOW_COLORS[Math.min(k, 1)] });
  }
  for (const b of buildingsOf(scene)) prims.push({ t: "poly", rings: b.rings, fill: "#ffffff", stroke: "#3c4048", width: { mm: 0.12 } });
  const [main, ...extra] = o.suns;
  const legend: LegendItem[] = [];
  if (main) legend.push({ label: main.altitude > 0.5 ? `Shadow at ${main.label}` : `${main.label}: sun below the horizon`, color: SHADOW_COLORS[0], kind: "fill" });
  const up = extra.filter((s) => s.altitude > 0.5);
  if (up.length) legend.push({ label: `Shadow at ${up.map((s) => s.label).join(" and ")}`, color: SHADOW_COLORS[1], kind: "fill" });
  legend.push({ label: "Building", color: "#ffffff", kind: "fill", outline: "#3c4048" }, { label: "Water", color: "#9fc2e0", kind: "fill" });
  return {
    ground: "#f7f6f2", prims, legend,
    note: (o.when ? `${o.when}, site time. ` : "") + (main && main.altitude > 0.5
      ? `Sun ${main.altitude.toFixed(0)}° above the horizon, from ${Math.round(main.azimuth)}° (east of north). Shadows on level ground; heights from OpenStreetMap or estimated.`
      : "Shadows on level ground; heights from OpenStreetMap or estimated."),
  };
}

const UNDER_TREES = "#5f7458";

/**
 * Mean hours of direct sun a day on the ground, banded. Shadows come from the terrain of the
 * loaded area, the buildings' 3D pieces and, when asked, tree crowns treated as solid (leaf-on).
 */
export function sunHoursDiagram(scene: Scene, o: DiagramOptions, heightAt: (x: number, y: number) => number): Partial<Diagram> {
  const R = o.radius, sh = o.sunHours;
  if (!sh || !sh.dates.length) return { ground: "#ffffff", prims: [], legend: [], note: "The date is not known yet (the site's time zone is loading)." };
  const [lng, lat] = scene.area.center;
  const n = 160, cell = (2 * R) / n;
  // room around the frame for shadows cast from outside it, as far as the loaded area reaches
  const b = scene.bounds;
  const room = Math.max(0, Math.min(2 * R, -R - b.minX, b.maxX - R, -R - b.minY, b.maxY - R));
  const m = Math.min(Math.ceil(room / cell), Math.floor((480 - n) / 2));
  const N = n + 2 * m, x0 = -R - m * cell, y0 = -R - m * cell;
  const solids = scene.solids.map((s) => ({ rings: s.rings, top: s.base + s.height }));
  const crowns: Crown[] = sh.trees ? [...scene.trees, ...scene.standTrees].map((t) => ({ x: t.x, y: t.y, top: t.z + t.height * 0.95, r: Math.max(1.5, t.height * 0.3) })) : [];
  const f = heightField({ nx: N, ny: N, cell, x0, y0 }, heightAt, solids, crowns);
  const multi = sh.dates.length > 1;
  const hours = sunHours(f, sunSamples(sh.dates, lat, lng, multi ? 15 : 5));
  // classes inside the frame: hour bands, -1 under buildings (drawn on top), a last class under crowns
  const TREE = SUN_HOUR_COLORS.length;
  const cls = new Int16Array(n * n).fill(-1);
  const square = o.shape === "square";
  let sum = 0, cnt = 0, enough = 0, hi = 0;
  const used = new Set<number>();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = (j + m) * N + (i + m), c = f.cover[k];
    if (c === 1) continue;
    if (c === 2) { cls[j * n + i] = TREE; used.add(TREE); continue; }
    const v = hours[k], band = sunBand(v);
    cls[j * n + i] = band;
    const x = -R + (i + 0.5) * cell, y = -R + (j + 0.5) * cell;
    if (square ? Math.abs(x) <= R && Math.abs(y) <= R : x * x + y * y <= R * R) {
      used.add(band); sum += v; cnt++; if (v >= sh.min - 1e-6) enough++; if (v > hi) hi = v;
    }
  }
  const prims: DPrim[] = runs(cls, n, -R, -R, cell, [...SUN_HOUR_COLORS, UNDER_TREES]);
  for (const bl of buildingsOf(scene)) prims.push({ t: "poly", rings: bl.rings, fill: "#ffffff", stroke: "#2f3238", width: { mm: 0.12 } });
  const legend: LegendItem[] = SUN_HOUR_COLORS.map((color, k) => ({ label: sunBandLabel(k), color, kind: "fill" as const })).filter((_, k) => used.has(k)).reverse();
  if (used.has(TREE)) legend.push({ label: "Under tree crowns (shade)", color: UNDER_TREES, kind: "fill" });
  legend.push({ label: "Building", color: "#ffffff", kind: "fill", outline: "#2f3238" });
  const mean = cnt ? sum / cnt : 0, share = cnt ? Math.round((100 * enough) / cnt) : 0;
  const per = multi ? "a day on average" : "that day";
  return {
    ground: "#ffffff", prims, legend,
    note: `${sh.label}. Open ground gets ${hoursLabel(mean)} of direct sun ${per} (up to ${hoursLabel(hi)}); ${share} % of it gets at least ${hoursLabel(sh.min)}. `
      + `Clear sky, no cloud. Shadows from the terrain of the loaded area (${Math.round(scene.demResolution)} m elevation pixels), buildings (heights from OpenStreetMap or estimated)`
      + `${sh.trees ? " and tree crowns as solid, leaf-on" : ""}; hills beyond the loaded area are not counted. Grid ${cell < 10 ? cell.toFixed(1) : Math.round(cell)} m, sun every ${multi ? 15 : 5} minutes${multi ? ` on the 21st of ${sh.dates.length} months` : ""}.`,
  };
}

/** A wind rose over a pale plan of the site: petals point where the wind comes from, banded by speed. */
function windDiagram(scene: Scene, o: DiagramOptions): Partial<Diagram> {
  const prims: DPrim[] = baseAreas(scene, { water: "#dbe6ef", green: "#e9efe2", wood: "#e3ebdb" });
  prims.push(...grouped(roadsOf(scene), (l) => String(roadWidth(l.cls)), (l) => l.pts, (k, pts) => ({ t: "line", pts, stroke: "#ffffff", width: { m: Number(k) } })));
  for (const b of buildingsOf(scene)) prims.push({ t: "poly", rings: b.rings, fill: "#d9dce0" });
  if (!o.wind) return { ground: "#f3f3ef", prims, legend: [], note: "Wind records have not loaded yet. They come from Open-Meteo over the internet; check the connection and choose the diagram again." };
  const { climate: c, season } = o.wind;
  const rose = windRose(c, season);
  const { step, outer } = roseRings(Math.max(...rose.total));
  const R = o.radius * 0.9, r0 = o.radius * 0.07;
  const rad = (share: number) => r0 + ((R - r0) * share) / outer;
  const circle = (r: number, n = 96): XY[] => Array.from({ length: n }, (_, i) => [r * Math.sin((i / n) * 2 * Math.PI), r * Math.cos((i / n) * 2 * Math.PI)]);
  // axes and rings under the petals
  prims.push({ t: "line", pts: [[[0, -R], [0, R]], [[-R, 0], [R, 0]]], stroke: "#9aa0a8", width: { mm: 0.15 } });
  const rings: XY[][] = [];
  for (let v = step; v <= outer + 1e-9; v += step) { const r = circle(rad(v)); rings.push([...r, r[0]]); }
  prims.push({ t: "line", pts: rings, stroke: "#7d838b", width: { mm: 0.18 }, dash: [0.9, 0.9] });
  const half = ((360 / WIND_DIRS) * 0.42 * Math.PI) / 180;
  const arc = (r: number, a0: number, a1: number): XY[] => Array.from({ length: 7 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 6; return [r * Math.sin(a), r * Math.cos(a)]; });
  for (let k = 0; k < WIND_DIRS; k++) {
    const mid = (k * 2 * Math.PI) / WIND_DIRS;
    let cum = 0;
    for (let b = 0; b < WIND_BANDS.length; b++) {
      const f = rose.freq[k][b];
      if (f <= 0) continue;
      const ra = rad(cum), rb = rad(cum + f);
      cum += f;
      prims.push({ t: "poly", rings: [[...arc(rb, mid - half, mid + half), ...arc(ra, mid + half, mid - half)]], fill: WIND_COLORS[b], stroke: "#ffffff", width: { mm: 0.12 } });
    }
  }
  prims.push({ t: "poly", rings: [circle(r0, 48)], fill: "#ffffff", stroke: "#5b6068", width: { mm: 0.2 } });
  const pct = (v: number) => `${(v * 100).toFixed(v < 0.1 ? 1 : 0)} %`;
  const legend: LegendItem[] = WIND_BANDS.map((_, i) => ({ label: bandLabel(i), color: WIND_COLORS[i], kind: "fill" as const }));
  legend.push({ label: `Calm, under ${WIND_BANDS[0]} m/s: ${pct(rose.calm)}`, color: "#ffffff", kind: "fill", outline: "#5b6068" });
  const years = c.years[0] === c.years[1] ? `${c.years[0]}` : `${c.years[0]}–${c.years[1]}`;
  return {
    ground: "#f3f3ef", prims, legend,
    note: `${SEASON_NAMES[season]}, ${years}. Petals point to where the wind comes from; rings every ${+(step * 100).toFixed(1)} % of the time. Mostly from the ${DIR_NAMES[rose.prevailing.dir]} (${pct(rose.prevailing.share)}), mean speed ${rose.meanSpeed.toFixed(1)} m/s. Hourly wind 10 m above ground: ${c.source}.`,
  };
}

/** Only what can show: shapes whose bounding box reaches the square of half-size `half` around the centre. */
export function cull(prims: DPrim[], half: number): DPrim[] {
  const reaches = (r: XY[]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 >= -half && x0 <= half && y1 >= -half && y0 <= half;
  };
  const out: DPrim[] = [];
  for (const p of prims) {
    if (p.t === "poly") { if (p.rings.length && reaches(p.rings[0])) out.push(p); }
    else if (p.t === "line") { const pts = p.pts.filter((l) => l.length > 1 && reaches(l)); if (pts.length) out.push({ ...p, pts }); }
    else out.push(p);
  }
  return out;
}

/** The context ring reaches this multiple of the radius. */
export const CONTEXT_REACH = 1.3;

export function buildDiagram(scene: Scene, kind: DiagramKind, o: DiagramOptions, heightAt?: (x: number, y: number) => number): Diagram {
  const R = o.radius;
  const terrain = (k: "elevation" | "slope" | "aspect") => (heightAt ? terrainDiagram(scene, k, R, heightAt) : { ground: "#ffffff", prims: [], legend: [], note: "Terrain is not loaded." });
  const part = kind === "figure" ? figure(scene) : kind === "streets" ? streets(scene) : kind === "heights" ? heights(scene, R)
    : kind === "walk" ? walk(scene, o) : kind === "noise" ? noise(scene, R, o.shape === "square") : kind === "shadow" ? shadow(scene, o)
    : kind === "landuse" ? landuseDiagram(scene) : kind === "use" ? buildingUseDiagram(scene, R) : kind === "age" ? ageDiagram(scene, R)
    : kind === "wind" ? windDiagram(scene, o)
    : kind === "sunhours" ? (heightAt ? sunHoursDiagram(scene, o, heightAt) : { ground: "#ffffff", prims: [], legend: [], note: "Terrain is not loaded." })
    : kind === "elevation" || kind === "slope" || kind === "aspect" ? terrain(kind)
    : {
      ground: "#ffffff", prims: [],
      note: `Buildings whose footprint centre lies inside the ${o.shape === "square" ? "square" : "circle"}; heights from OpenStreetMap or estimated.`,
      legend: [
        { label: "Building", color: "#fafaf7", kind: "fill", outline: "#2a2c30" },
        { label: "Street", color: "#ffffff", kind: "line", outline: "#8e939a" },
        { label: "Park, grass", color: "#e2ecd6", kind: "fill" },
        { label: "Woods", color: "#d6e4ca", kind: "fill" },
        { label: "Water", color: "#c6dcef", kind: "fill" },
      ] satisfies LegendItem[],
    };
  return {
    kind, shape: o.shape ?? "circle", title: DIAGRAM_INFO[kind].title, radius: R, note: part.note ?? "", ground: part.ground ?? "#ffffff",
    prims: cull(part.prims ?? [], R), legend: part.legend ?? [], context: cull(contextFrom(scene), R * CONTEXT_REACH),
  };
}

// --- land use, building use and age ---------------------------------------------------------------

interface Group { key: string; label: string; color: string; match: string[] }

export const LANDUSE_GROUPS: Group[] = [
  { key: "residential", label: "Residential", color: "#f5d48b", match: ["residential", "allotments", "garages"] },
  { key: "commercial", label: "Commercial and retail", color: "#f2a08f", match: ["commercial", "retail", "marketplace"] },
  { key: "industrial", label: "Industrial", color: "#bfaed6", match: ["industrial", "depot", "port", "quarry", "landfill", "works"] },
  { key: "education", label: "Education", color: "#94c3e6", match: ["education", "school", "university", "college", "kindergarten", "library"] },
  { key: "health", label: "Health", color: "#eb9cbf", match: ["hospital", "clinic"] },
  { key: "civic", label: "Civic and religious", color: "#d7c39a", match: ["religious", "place_of_worship", "cemetery", "townhall", "community_centre", "police", "fire_station", "military", "institutional"] },
  { key: "transport", label: "Transport and parking", color: "#cfcfcf", match: ["railway", "parking", "bus_station", "transportation"] },
  { key: "green", label: "Parks, sport and green", color: "#afd494", match: ["park", "garden", "grass", "recreation_ground", "village_green", "pitch", "playground", "sports_centre", "stadium", "track", "forest", "wood", "scrub", "heath", "grassland"] },
  { key: "farm", label: "Farmland", color: "#ece8b8", match: ["farmland", "farmyard", "orchard", "vineyard", "meadow", "greenhouse_horticulture", "plant_nursery", "animal_keeping"] },
  { key: "vacant", label: "Construction or vacant", color: "#ead8be", match: ["construction", "brownfield", "greenfield"] },
  { key: "water", label: "Water", color: "#a9cbe6", match: ["basin", "reservoir", "water"] },
];
const OTHER = { key: "other", label: "Other land use", color: "#e2e2e2", match: [] };
const groupOf = (groups: Group[], cls: string) => groups.find((g) => g.match.includes(cls)) ?? OTHER;
const ringsArea = (rings: XY[][]) => rings.reduce((s, r, k) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return s + (k ? -1 : 1) * Math.abs(a / 2); }, 0);

function landuseDiagram(scene: Scene): Partial<Diagram> {
  const items: { rings: XY[][]; g: Group; area: number }[] = [];
  for (const l of scene.landuse) items.push({ rings: l.rings, g: groupOf(LANDUSE_GROUPS, l.cls), area: ringsArea(l.rings) });
  for (const a of scene.areas) items.push({ rings: a.rings, g: a.kind === "water" ? LANDUSE_GROUPS.find((g) => g.key === "water")! : groupOf(LANDUSE_GROUPS, a.cls), area: ringsArea(a.rings) });
  // big areas first, so smaller ones inside them stay visible
  items.sort((a, b) => b.area - a.area);
  const prims: DPrim[] = items.map((it) => ({ t: "poly", rings: it.rings, fill: it.g.color }));
  prims.push(...waterways(scene, "#8db9de"));
  for (const b of buildingsOf(scene)) prims.push({ t: "poly", rings: b.rings, fill: "#ffffff", stroke: "#8a8580", width: { mm: 0.1 } });
  const used = new Set(items.map((i) => i.g.key));
  const legend: LegendItem[] = [...LANDUSE_GROUPS, OTHER].filter((g) => used.has(g.key)).map((g) => ({ label: g.label, color: g.color, kind: "fill" as const }));
  legend.push({ label: "Building", color: "#ffffff", kind: "fill", outline: "#8a8580" });
  return {
    ground: "#f7f6f3", prims, legend,
    note: scene.landuse.length ? "Land use, parks, farmland and water mapped in OpenStreetMap. Unmapped land stays blank." : "No land use is mapped here in OpenStreetMap (only parks, green space and water are shown).",
  };
}

export const USE_GROUPS: Group[] = BUILDING_CATEGORIES;
const NOT_MAPPED = "#e6e6e6";

function buildingUseDiagram(scene: Scene, R: number): Partial<Diagram> {
  const prims: DPrim[] = baseAreas(scene, { water: "#d3e3f0", green: "#e9efe2", wood: "#e2ebd9" });
  const used = new Set<string>();
  let mapped = 0, near = 0;
  for (const b of buildingsOf(scene)) {
    const g = USE_GROUPS.find((x) => (b.use && x.match.includes(b.use))) ?? USE_GROUPS.find((x) => x.match.includes(b.cls));
    if (nearCentre(b.rings, R)) { near++; if (g) mapped++; }
    if (g) used.add(g.key);
    prims.push({ t: "poly", rings: b.rings, fill: g ? g.color : NOT_MAPPED, stroke: "#ffffff", width: { mm: 0.08 } });
  }
  return {
    ground: "#ffffff", prims,
    note: `From the building type and use tags in OpenStreetMap. ${mapped} of ${near} buildings near the centre have a use mapped; the rest are marked "use not mapped".`,
    legend: [...USE_GROUPS.filter((g) => used.has(g.key)).map((g) => ({ label: g.label, color: g.color, kind: "fill" as const })), { label: "Use not mapped", color: NOT_MAPPED, kind: "fill" }],
  };
}

export const AGE_BANDS = [
  { max: 1900, label: "Before 1900", color: "#5b2a86" },
  { max: 1945, label: "1900–1945", color: "#8f4fb3" },
  { max: 1970, label: "1946–1970", color: "#c470b5" },
  { max: 1990, label: "1971–1990", color: "#ec8f8f" },
  { max: 2010, label: "1991–2010", color: "#f6b77c" },
  { max: Infinity, label: "After 2010", color: "#f9e07f" },
];

function ageDiagram(scene: Scene, R: number): Partial<Diagram> {
  const prims: DPrim[] = baseAreas(scene, { water: "#d3e3f0", green: "#e9efe2", wood: "#e2ebd9" });
  let mapped = 0, near = 0;
  const used = new Set<number>();
  for (const b of buildingsOf(scene)) {
    const k = b.year ? AGE_BANDS.findIndex((a) => b.year! <= a.max) : -1;
    if (nearCentre(b.rings, R)) { near++; if (k >= 0) mapped++; }
    if (k >= 0) used.add(k);
    prims.push({ t: "poly", rings: b.rings, fill: k >= 0 ? AGE_BANDS[k].color : NOT_MAPPED, stroke: "#ffffff", width: { mm: 0.08 } });
  }
  return {
    ground: "#ffffff", prims,
    note: `Year completed (start_date) from OpenStreetMap. ${mapped} of ${near} buildings near the centre have one mapped${near && mapped / near < 0.3 ? ", so most are marked \"year not mapped\"" : ""}.`,
    legend: [...AGE_BANDS.filter((_, k) => used.has(k)).map((a) => ({ label: a.label, color: a.color, kind: "fill" as const })), { label: "Year not mapped", color: NOT_MAPPED, kind: "fill" }],
  };
}

const nearCentre = (rings: XY[][], R: number) => rings[0]?.some(([x, y]) => x * x + y * y < (R * 1.6) ** 2);

// --- terrain ----------------------------------------------------------------------------------------

const ELEVATION_COLORS = ["#2f7d4f", "#5d9e57", "#93bd6a", "#c8d982", "#efe7a0", "#e9c983", "#d8a46b", "#b97c55", "#97614a", "#7a4d40"];
export const SLOPE_BANDS = [
  { max: 2, label: "0–2 % (flat)", color: "#f4f1d6" },
  { max: 5, label: "2–5 % (1–3°)", color: "#e3e7a3" },
  { max: 10, label: "5–10 % (3–6°)", color: "#f4cf72" },
  { max: 15, label: "10–15 % (6–9°)", color: "#f0a04f" },
  { max: 25, label: "15–25 % (9–14°)", color: "#e0663f" },
  { max: 50, label: "25–50 % (14–27°)", color: "#b8323f" },
  { max: Infinity, label: "Over 50 % (27°+)", color: "#6d1838" },
];
export const ASPECT_SECTORS = [
  { label: "North", color: "#3b6fb6" }, { label: "North-east", color: "#5fa8d3" }, { label: "East", color: "#9ccf9b" }, { label: "South-east", color: "#efdc6c" },
  { label: "South", color: "#f29b4c" }, { label: "South-west", color: "#e0604b" }, { label: "West", color: "#b25aa6" }, { label: "North-west", color: "#6b5bb3" },
];
const FLAT = "#e9e9e9";

/** 1, 2, 2.5 or 5 × 10ⁿ, at least `v`. */
function niceStep(v: number) {
  const p = 10 ** Math.floor(Math.log10(Math.max(1e-6, v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** Cells of a class grid merged into row runs, one primitive per class. */
function runs(cls: Int16Array, n: number, x0: number, y0: number, cell: number, colors: string[]): DPrim[] {
  const rings: XY[][][] = colors.map(() => []);
  for (let j = 0; j < n; j++) {
    let i = 0;
    while (i < n) {
      const c = cls[j * n + i];
      let k = i + 1;
      while (k < n && cls[j * n + k] === c) k++;
      if (c >= 0) {
        const xa = x0 + i * cell, xb = x0 + k * cell, ya = y0 + j * cell, yb = ya + cell;
        rings[c].push([[xa, ya], [xb, ya], [xb, yb], [xa, yb]]);
      }
      i = k;
    }
  }
  return rings.flatMap((r, c) => (r.length ? [{ t: "poly" as const, rings: r, fill: colors[c] }] : []));
}

export function terrainDiagram(scene: Scene, kind: "elevation" | "slope" | "aspect", R: number, heightAt: (x: number, y: number) => number): Partial<Diagram> {
  const n = 160, cell = (2 * R) / n, x0 = -R, y0 = -R;
  const z = new Float64Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) z[j * n + i] = heightAt(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell);
  const cls = new Int16Array(n * n).fill(-1);
  const contours: DPrim[] = [];
  const minor = scene.contours.filter((c) => !c.index).map((c) => c.pts), major = scene.contours.filter((c) => c.index).map((c) => c.pts);
  if (minor.length) contours.push({ t: "line", pts: minor, stroke: "#6e6253", width: { mm: 0.08 } });
  if (major.length) contours.push({ t: "line", pts: major, stroke: "#4a3f33", width: { mm: 0.2 } });
  const inFrame = (i: number, j: number) => { const x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell; return Math.abs(x) <= R * 1.02 && Math.abs(y) <= R * 1.02; };
  if (kind === "elevation") {
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = z[j * n + i]; const x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell; if (x * x + y * y > R * R) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (!Number.isFinite(lo)) return { ground: "#ffffff", prims: [], legend: [], note: "No terrain here." };
    const step = niceStep(Math.max(0.5, (hi - lo) / 8));
    const base = Math.floor(lo / step) * step;
    const bands = Math.max(1, Math.ceil((hi - base) / step));
    const colors = Array.from({ length: bands }, (_, k) => ELEVATION_COLORS[Math.round((k / Math.max(1, bands - 1)) * (ELEVATION_COLORS.length - 1))]);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (inFrame(i, j)) cls[j * n + i] = Math.max(0, Math.min(bands - 1, Math.floor((z[j * n + i] - base) / step)));
    const fmt = (v: number) => (step < 1 ? v.toFixed(1) : String(Math.round(v)));
    return {
      ground: "#ffffff", prims: [...runs(cls, n, x0, y0, cell, colors), ...contours],
      legend: colors.map((c, k) => ({ label: `${fmt(base + k * step)}–${fmt(base + (k + 1) * step)} m`, color: c, kind: "fill" as const })).reverse(),
      note: `Terrain heights above sea level from the elevation model (${Math.round(scene.demResolution)} m pixels), ${fmt(lo)}–${fmt(hi)} m inside the frame. Contours as in Layers.`,
    };
  }
  // slope and aspect from central differences, with a step no finer than the elevation model
  const h = Math.max(cell, scene.demResolution * 0.75);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (!inFrame(i, j)) continue;
    const x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell;
    const gx = (heightAt(x + h, y) - heightAt(x - h, y)) / (2 * h), gy = (heightAt(x, y + h) - heightAt(x, y - h)) / (2 * h);
    const pct = 100 * Math.hypot(gx, gy);
    if (kind === "slope") cls[j * n + i] = SLOPE_BANDS.findIndex((b) => pct <= b.max);
    else {
      if (pct < 2) { cls[j * n + i] = 8; continue; }
      const az = ((Math.atan2(-gx, -gy) * 180) / Math.PI + 360) % 360;
      cls[j * n + i] = Math.round(az / 45) % 8;
    }
  }
  if (kind === "slope") {
    const used = new Set(cls);
    return {
      ground: "#ffffff", prims: [...runs(cls, n, x0, y0, cell, SLOPE_BANDS.map((b) => b.color)), ...contours],
      legend: SLOPE_BANDS.filter((_, k) => used.has(k)).map((b) => ({ label: b.label, color: b.color, kind: "fill" as const })),
      note: `Steepness of the ground from the elevation model (${Math.round(scene.demResolution)} m pixels): small banks and walls are not seen. 100 % is 45°.`,
    };
  }
  const colors = [...ASPECT_SECTORS.map((s) => s.color), FLAT];
  const used = new Set(cls);
  return {
    ground: "#ffffff", prims: [...runs(cls, n, x0, y0, cell, colors), ...contours],
    legend: [...ASPECT_SECTORS.filter((_, k) => used.has(k)).map((s) => ({ label: `Facing ${s.label.toLowerCase()}`, color: s.color, kind: "fill" as const })), ...(used.has(8) ? [{ label: "Flat (under 2 %)", color: FLAT, kind: "fill" as const }] : [])],
    note: `The direction the ground slopes down to, from the elevation model (${Math.round(scene.demResolution)} m pixels).`,
  };
}

// --- site figures ("ratios") ------------------------------------------------------------------------

export interface SiteFigures {
  frameArea: number;
  buildings: number;
  footprint: number;
  coverage: number;
  /** gross floor area: footprint × floors (floors from building:levels, else height ÷ level height) */
  floorArea: number;
  far: number;
  avgFloors: number;
  /** share of buildings with a mapped height or floor count */
  mappedShare: number;
  green: number;
  greenShare: number;
  water: number;
  roads: number;
  paths: number;
}

/** Areas and ratios inside the frame (circle or square of radius R around the centre). */
export async function siteFigures(scene: Scene, R: number, square: boolean, levelHeight: number): Promise<SiteFigures> {
  const { default: pc } = await import("polygon-clipping");
  const frameRing: [number, number][] = square ? [[-R, -R], [R, -R], [R, R], [-R, R], [-R, -R]] : Array.from({ length: 129 }, (_, k) => [R * Math.cos((k / 128) * 2 * Math.PI), R * Math.sin((k / 128) * 2 * Math.PI)] as [number, number]);
  const frame = [frameRing];
  const inside = (x: number, y: number) => (square ? Math.abs(x) <= R && Math.abs(y) <= R : x * x + y * y <= R * R);
  const closed = (r: XY[]) => [...r.map((p) => [p[0], p[1]] as [number, number]), [r[0][0], r[0][1]] as [number, number]];
  const area = (mp: [number, number][][][]) => mp.reduce((s, poly) => s + ringsArea(poly.map((r) => r.slice(0, -1) as XY[])), 0);
  const clipArea = (rings: XY[][]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of rings[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].every(([x, y]) => inside(x, y))) return ringsArea(rings);
    if (x1 < -R || x0 > R || y1 < -R || y0 > R) return 0;
    try { return area(pc.intersection([rings.map(closed)], frame)); } catch { return 0; }
  };
  let footprint = 0, floorArea = 0, count = 0, tagged = 0, floorsSum = 0;
  for (const b of buildingsOf(scene)) {
    const a = clipArea(b.rings);
    if (a <= 0) continue;
    const floors = b.levels ?? Math.max(1, Math.round((b.minHeight + b.height) / levelHeight));
    footprint += a;
    floorArea += a * floors;
    const c = b.rings[0].reduce((s, p) => [s[0] + p[0] / b.rings[0].length, s[1] + p[1] / b.rings[0].length], [0, 0]);
    if (inside(c[0], c[1])) { count++; floorsSum += floors; if (b.tagged) tagged++; }
  }
  const unionArea = (polys: XY[][][]) => {
    const near = polys.filter((rings) => rings[0].some(([x, y]) => Math.abs(x) < R * 1.5 && Math.abs(y) < R * 1.5));
    if (!near.length) return 0;
    const geoms = near.map((rings) => [rings.map(closed)] as [number, number][][][]);
    try { return area(pc.intersection(pc.union(geoms[0], ...geoms.slice(1)), frame)); } catch { return 0; }
  };
  const green = unionArea(scene.areas.filter((a) => a.kind === "vegetation").map((a) => a.rings));
  const water = unionArea(scene.areas.filter((a) => a.kind === "water").map((a) => a.rings));
  let roads = 0, paths = 0;
  for (const l of scene.lines) {
    if (l.kind !== "road") continue;
    for (let i = 1; i < l.pts.length; i++) {
      const [ax, ay] = l.pts[i - 1], [bx, by] = l.pts[i];
      if (!inside((ax + bx) / 2, (ay + by) / 2)) continue;
      const d = Math.hypot(bx - ax, by - ay);
      if (FOOT.has(l.cls)) paths += d; else roads += d;
    }
  }
  const frameArea = square ? 4 * R * R : area([frame]);
  return {
    frameArea, buildings: count, footprint, coverage: footprint / frameArea, floorArea, far: floorArea / frameArea,
    avgFloors: count ? floorsSum / count : 0, mappedShare: count ? tagged / count : 0,
    green, greenShare: green / frameArea, water, roads, paths,
  };
}
