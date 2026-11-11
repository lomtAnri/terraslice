import { categoryOf, categoryUse, landuseCategory } from "./building-style";
import { chaikin, clipPolyline, levelsFor, placeLabels, polylineLength, simplify, traceContours } from "./contours";
import { clipRing, insideBounds, pointInPolygon, pointInRing, ringArea, ringCentroid } from "./clip";
import { type DemGrid, gaussianBlur, sampleLngLat } from "./dem";
import { latToPy, lngToPx, metresPerPixel, pxToLng, pyToLat } from "./mercator";
import { buildBridges, type BridgeSource, type SceneBridge } from "./bridges";
import { COVER_TREES, coverClassAt, type CoverGrid } from "./landcover";
import { buildingHeight, buildingMinHeight } from "./osm";
import { Projector } from "./projection";
import type { Area, Bounds, LngLat, OsmFeature, XY } from "./types";
import type { Settings } from "../settings";

export interface ContourLine { elev: number; index: boolean; closed: boolean; pts: XY[] }
export interface ContourLabel { x: number; y: number; angle: number; text: string }
/**
 * A building footprint or 3D piece. `base` is the absolute elevation of its underside
 * (ground + minHeight) and `height` its own vertical size, so the top is base + height.
 */
export interface SceneBuilding {
  id: string; name?: string; cls: string; rings: XY[][];
  base: number; height: number; tagged: boolean;
  /** terrain elevation under the building */
  ground: number;
  /** underside above ground: 0 for ordinary buildings, >0 for raised parts (bridges, platforms) */
  minHeight: number;
  /** an OSM building:part (3D only; its outline is the footprint) */
  part?: boolean;
  /** a footprint whose 3D shape is given by parts (not extruded itself) */
  hasParts?: boolean;
  /** use from building:use, amenity, shop, office or tourism, when mapped */
  use?: string;
  /** year completed (start_date), when mapped */
  year?: number;
  /** building:levels, when mapped */
  levels?: number;
  /** corrected by the user on the map (height, floors, category or year) */
  edited?: boolean;
  /** storey height used for this building when the user set one */
  levelHeight?: number;
  /** for a building:part, the id of the outline it belongs to */
  parent?: string;
  /** category guessed from the land use it stands on, when nothing about its use is mapped */
  inferred?: string;
}
export interface SceneLine {
  id: string; kind: "road" | "railway" | "waterway"; cls: string; name?: string; pts: XY[];
  /** on a bridge (drawn as a deck in 3D) or in a tunnel (hidden in 3D) */
  bridge?: true; tunnel?: true;
}
export type { SceneBridge } from "./bridges";
export interface SceneArea { id: string; kind: "water" | "vegetation"; cls: string; name?: string; rings: XY[][] }
export interface SceneTree { x: number; y: number; z: number; height: number }
/** Land use areas (residential, commercial, schools, parking…) for the analysis diagrams. */
export interface SceneLanduse { id: string; cls: string; name?: string; rings: XY[][] }

/**
 * Generated woodland: spacing and height range (metres) of trees filled into vegetation
 * polygons of each class. OpenStreetMap maps forests as outlines, not as single trees.
 */
export const STAND_TREES: Record<string, { spacing: number; min: number; max: number }> = {
  forest: { spacing: 7, min: 12, max: 20 },
  scrub: { spacing: 5, min: 2.5, max: 4.5 },
  heath: { spacing: 9, min: 1.5, max: 3 },
  orchard: { spacing: 6, min: 4, max: 6.5 },
  park: { spacing: 16, min: 8, max: 15 },
  garden: { spacing: 14, min: 5, max: 10 },
  recreation_ground: { spacing: 22, min: 8, max: 14 },
  village_green: { spacing: 20, min: 8, max: 14 },
};
/** Upper limit on generated trees per scene (the spacing grows to stay under it). */
export const MAX_STAND_TREES = 60_000;

export interface Scene {
  area: Area;
  bounds: Bounds;
  /** ground size of one DEM pixel in metres */
  demResolution: number;
  minZ: number;
  maxZ: number;
  contours: ContourLine[];
  labels: ContourLabel[];
  /** footprints for plans: whole buildings and outlines, no parts */
  buildings: SceneBuilding[];
  /** 3D pieces: whole buildings and parts, no outlines that have parts */
  solids: SceneBuilding[];
  lines: SceneLine[];
  areas: SceneArea[];
  /** individual trees mapped in OpenStreetMap */
  trees: SceneTree[];
  /** trees generated inside woods, orchards and parks (3D views and models only) */
  standTrees: SceneTree[];
  /** bridge decks of roads and railways (3D views, models and sections) */
  bridges: SceneBridge[];
  /** land use areas (analysis only) */
  landuse: SceneLanduse[];
}

const SMOOTH_SIGMA = [0, 0.8, 1.5, 2.5, 4];

export class ContourError extends Error {}

export function heightSampler(grid: DemGrid, proj: Projector): (x: number, y: number) => number {
  return (x, y) => {
    const [lng, lat] = proj.toLngLat(x, y);
    return sampleLngLat(grid, lng, lat);
  };
}

/** Whether the elevation grid has real data at a local point (outside it, samples repeat the edge). */
export function gridCovers(grid: DemGrid, proj: Projector): (x: number, y: number) => boolean {
  return (x, y) => {
    const [lng, lat] = proj.toLngLat(x, y);
    const px = lngToPx(lng, grid.z) - grid.x0, py = latToPy(lat, grid.z) - grid.y0;
    return px >= 1 && py >= 1 && px <= grid.width - 1 && py <= grid.height - 1;
  };
}

/** Elevation range inside the area (sampled on a coarse lattice). */
export function areaRange(heightAt: (x: number, y: number) => number, b: Bounds, n = 64): { min: number; max: number } {
  let min = Infinity, max = -Infinity;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const z = heightAt(b.minX + ((b.maxX - b.minX) * i) / n, b.minY + ((b.maxY - b.minY) * j) / n);
    if (z < min) min = z;
    if (z > max) max = z;
  }
  return { min, max };
}

export function buildContours(grid: DemGrid, proj: Projector, s: Settings["contours"]): { contours: ContourLine[]; labels: ContourLabel[] } {
  const b = proj.bounds();
  const lat = proj.area.center[1];
  const pix = metresPerPixel(lat, grid.z);
  const g = gaussianBlur(grid, SMOOTH_SIGMA[s.smoothing] ?? 0);
  const range = areaRange(heightSampler(g, proj), b);
  const { base, count } = levelsFor(range.min, range.max, s.interval);
  if (count > 800) {
    throw new ContourError(`A ${s.interval} m interval gives ${count} contour levels over ${Math.round(range.max - range.min)} m of relief. Use a larger interval.`);
  }
  const traced = count ? traceContours(g, base, s.interval, count) : [];
  const contours: ContourLine[] = [];
  const labels: ContourLabel[] = [];
  const tol = Math.max(0.05, pix * 0.12);
  const minLen = Math.max(1, pix * 1.5);
  const labelSpacing = Math.max(60, Math.min(b.maxX - b.minX, b.maxY - b.minY) / 3);
  const indexStep = s.interval * s.indexEvery;
  for (const lvl of traced) {
    const elev = Math.round(lvl.level * 1000) / 1000;
    const isIndex = Math.abs(elev / indexStep - Math.round(elev / indexStep)) < 1e-6;
    for (const line of lvl.lines) {
      const pts: XY[] = [];
      for (let k = 0; k < line.pts.length; k += 2) {
        const gx = grid.x0 + line.pts[k] + 0.5, gy = grid.y0 + line.pts[k + 1] + 0.5;
        pts.push(proj.toLocal(pxToLng(gx, grid.z), pyToLat(gy, grid.z)));
      }
      const fullyInside = line.closed && pts.every((p) => insideBounds(p, b));
      const pieces: { pts: XY[]; closed: boolean }[] = fullyInside
        ? [{ pts, closed: true }]
        : clipPolyline(pts, b, line.closed).map((p) => ({ pts: p, closed: false }));
      for (const piece of pieces) {
        let p = simplify(piece.pts, tol);
        if (s.smoothing > 0 && p.length > 2) p = simplify(chaikin(p, piece.closed, 2), tol * 0.5);
        if (polylineLength(p, piece.closed) < minLen) continue;
        if (piece.closed && p.length < 3) continue;
        contours.push({ elev, index: isIndex, closed: piece.closed, pts: p });
        if (s.labels && isIndex) {
          const text = formatElevation(elev);
          for (const l of placeLabels(p, labelSpacing, Math.max(30, labelSpacing * 0.4))) labels.push({ ...l, text });
        }
      }
    }
  }
  return { contours, labels };
}

export function formatElevation(z: number): string {
  return Math.abs(z - Math.round(z)) < 1e-6 ? String(Math.round(z)) : z.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function projectRing(proj: Projector, r: LngLat[]): XY[] {
  return r.map(([lng, lat]) => proj.toLocal(lng, lat));
}

export function buildFeatures(features: OsmFeature[], proj: Projector, heightAt: (x: number, y: number) => number, s: Settings, cover?: CoverGrid | null, covered?: (x: number, y: number) => boolean) {
  const b = proj.bounds();
  const raw: (SceneBuilding & { outlineFlag: boolean; box: Bounds; heightEdited?: boolean })[] = [];
  const lines: SceneLine[] = [];
  const areas: SceneArea[] = [];
  const trees: SceneTree[] = [];
  const stands: { cls: string; rings: XY[][] }[] = [];
  const waterRings: XY[][][] = [];
  const vegRings: XY[][][] = [];
  const roadLines: { pts: XY[]; width: number }[] = [];
  const bridgeSrc: BridgeSource[] = [];
  const traffic: { kind: "road" | "railway"; pts: XY[] }[] = [];
  const landuse: SceneLanduse[] = [];
  const L = s.layers;
  for (const f of features) {
    // a bridge mapped as a building outline is drawn by its road instead
    if (f.kind === "building" && f.cls === "bridge" && !f.minHeight && !f.minLevel) continue;
    // roads and railways in local metres, whole (bridges need their ends even outside the area)
    const way = (f.kind === "road" || f.kind === "railway") && f.geom.type === "LineString" ? projectRing(proj, f.geom.coordinates) : null;
    if (way) {
      const kind = f.kind as "road" | "railway";
      if (!f.bridge) traffic.push({ kind, pts: way });
      else if ((kind === "road" && L.roads) || (kind === "railway" && L.railways)) bridgeSrc.push({ id: f.id, kind, cls: f.cls, name: f.name, layer: f.layer, width: f.width, lanes: f.lanes, oneway: f.oneway, structure: f.structure, pts: way });
    }
    if (f.kind === "building" && L.buildings) {
      const polys = f.geom.type === "Polygon" ? [f.geom.coordinates] : f.geom.type === "MultiPolygon" ? f.geom.coordinates : [];
      polys.forEach((poly, k) => {
        const rings = poly.map((r) => projectRing(proj, r)).filter((r) => r.length >= 3);
        if (!rings.length || Math.abs(ringArea(rings[0])) < 1) return;
        if (!insideBounds(ringCentroid(rings[0]), b)) return;
        let ground = Infinity;
        for (const [x, y] of rings[0]) ground = Math.min(ground, heightAt(x, y));
        const id = polys.length > 1 ? `${f.id}-${k}` : f.id;
        const ed = f.part ? undefined : s.buildings.edits?.[id];
        const lh = ed?.levelHeight ?? s.buildings.levelHeight;
        const levels = ed?.levels ?? f.levels;
        const h = ed?.height ?? (ed?.levels ? ed.levels * lh : buildingHeight(f, s.buildings.levelHeight, s.buildings.defaultHeight));
        const mh = buildingMinHeight(f, s.buildings.levelHeight);
        const minH = mh > 0 && mh < h ? mh : 0;
        const use = ed?.use ? categoryUse(ed.use) : f.use;
        const year = ed?.year ?? f.year;
        const box: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
        for (const [x, y] of rings[0]) { box.minX = Math.min(box.minX, x); box.minY = Math.min(box.minY, y); box.maxX = Math.max(box.maxX, x); box.maxY = Math.max(box.maxY, y); }
        raw.push({
          id, name: f.name, cls: f.cls, rings,
          ground, minHeight: minH, base: ground + minH, height: h - minH,
          tagged: !!(f.height || f.levels || ed?.height || ed?.levels), part: f.part || undefined, outlineFlag: !!f.outline, box,
          ...(use ? { use } : {}), ...(year ? { year } : {}), ...(levels ? { levels } : {}),
          ...(ed ? { edited: true, ...(ed.levelHeight ? { levelHeight: ed.levelHeight } : {}) } : {}),
          heightEdited: !!(ed?.height || ed?.levels),
        });
      });
    } else if ((f.kind === "road" && L.roads) || (f.kind === "railway" && L.railways) || (f.kind === "waterway" && L.waterways)) {
      if (f.geom.type !== "LineString") continue;
      const pts = way ?? projectRing(proj, f.geom.coordinates);
      const flags = f.bridge ? { bridge: true as const } : f.tunnel ? { tunnel: true as const } : {};
      for (const piece of clipPolyline(pts, b)) lines.push({ id: f.id, kind: f.kind as SceneLine["kind"], cls: f.cls, name: f.name, pts: piece, ...flags });
    }
    if (f.kind === "vegetation" && L.woodTrees) {
      const polys = f.geom.type === "Polygon" ? [f.geom.coordinates] : f.geom.type === "MultiPolygon" ? f.geom.coordinates : [];
      for (const poly of polys) {
        const rings = poly.map((r) => clipRing(projectRing(proj, r), b)).filter((r) => r.length >= 3 && Math.abs(ringArea(r)) > 1);
        if (!rings.length) continue;
        vegRings.push(rings);
        if (STAND_TREES[f.cls]) stands.push({ cls: f.cls, rings });
      }
    }
    // trees grow over tunnels, not on roads, railways or under bridge decks
    if (L.woodTrees && way && !f.tunnel) {
      const w = f.kind === "railway" ? 6 : ROAD_CLEARANCE[f.cls] ?? 4;
      for (const piece of clipPolyline(way, b)) roadLines.push({ pts: piece, width: w });
    }
    if (f.kind === "landuse") {
      const polys = f.geom.type === "Polygon" ? [f.geom.coordinates] : f.geom.type === "MultiPolygon" ? f.geom.coordinates : [];
      polys.forEach((poly, k) => {
        const rings = poly.map((r) => clipRing(projectRing(proj, r), b)).filter((r) => r.length >= 3 && Math.abs(ringArea(r)) > 1);
        if (rings.length) landuse.push({ id: polys.length > 1 ? `${f.id}-${k}` : f.id, cls: f.cls, name: f.name, rings });
      });
    }
    if (f.kind === "water") {
      const polys = f.geom.type === "Polygon" ? [f.geom.coordinates] : f.geom.type === "MultiPolygon" ? f.geom.coordinates : [];
      for (const poly of polys) {
        const rings = poly.map((r) => clipRing(projectRing(proj, r), b)).filter((r) => r.length >= 3);
        if (rings.length) waterRings.push(rings);
      }
    }
    if ((f.kind === "water" && L.water) || (f.kind === "vegetation" && L.vegetation)) {
      const polys = f.geom.type === "Polygon" ? [f.geom.coordinates] : f.geom.type === "MultiPolygon" ? f.geom.coordinates : [];
      polys.forEach((poly, k) => {
        if (!poly.length) return;
        const outer = clipRing(projectRing(proj, poly[0]), b);
        if (outer.length < 3 || Math.abs(ringArea(outer)) <= 0.5) return;
        const holes = poly.slice(1).map((r) => clipRing(projectRing(proj, r), b)).filter((r) => r.length >= 3 && Math.abs(ringArea(r)) > 0.5);
        const rings = [outer, ...holes];
        areas.push({ id: polys.length > 1 ? `${f.id}-${k}` : f.id, kind: f.kind as SceneArea["kind"], cls: f.cls, name: f.name, rings });
      });
    } else if (f.kind === "tree" && L.trees) {
      const h = f.height ?? 8;
      if (f.geom.type === "Point") {
        const [x, y] = proj.toLocal(f.geom.coordinates[0], f.geom.coordinates[1]);
        if (insideBounds([x, y], b)) trees.push({ x, y, z: heightAt(x, y), height: h });
      } else if (f.geom.type === "LineString") {
        for (const piece of clipPolyline(projectRing(proj, f.geom.coordinates), b)) {
          const len = polylineLength(piece);
          const n = Math.max(1, Math.round(len / 8));
          for (const p of resample(piece, n)) trees.push({ x: p[0], y: p[1], z: heightAt(p[0], p[1]), height: h });
        }
      }
    }
  }
  // Simple 3D Buildings: an outline that contains parts is drawn in plan but replaced by its parts in 3D.
  // Vector tiles do not tag parts, only outlines (hide_3d): anything inside such an outline counts as a part.
  const flagged = raw.filter((x) => x.outlineFlag);
  const within = (o: { rings: XY[][]; box: Bounds }, c: XY) =>
    c[0] >= o.box.minX && c[0] <= o.box.maxX && c[1] >= o.box.minY && c[1] <= o.box.maxY && pointInRing(c[0], c[1], o.rings[0]);
  for (const x of raw) if (!x.part && !x.outlineFlag && flagged.some((o) => within(o, ringCentroid(x.rings[0])))) x.part = true;
  const parts = raw.filter((x) => x.part);
  const outlines = raw.filter((x) => !x.part);
  const replaced = new Set<(typeof raw)[number]>();
  for (const o of outlines) {
    const inside = parts.filter((p) => within(o, ringCentroid(p.rings[0])));
    // a height set by the user replaces the mapped parts: the outline is extruded as one block
    if (o.heightEdited) { for (const p of inside) replaced.add(p); continue; }
    if (o.outlineFlag || inside.length) o.hasParts = true;
    // parts of one building stand on the same ground as its outline and share its category
    for (const p of inside) {
      p.ground = o.ground; p.base = o.ground + p.minHeight; p.parent = o.id;
      if (o.edited) { p.edited = true; if (o.use) p.use = o.use; if (o.year) p.year = o.year; }
    }
  }
  inferFromLanduse(outlines, landuse);
  const clean = ({ outlineFlag, box, heightEdited, ...rest }: (typeof raw)[number]): SceneBuilding => { void outlineFlag; void box; void heightEdited; return rest; };
  const buildings = outlines.map(clean);
  const kept = parts.filter((p) => !replaced.has(p));
  const solids = [...outlines.filter((o) => !o.hasParts || !kept.some((p) => within(o, ringCentroid(p.rings[0])))), ...kept].map(clean);
  const standTrees = L.woodTrees && (stands.length || cover) ? generateTrees({ bounds: b, proj, stands, buildings: raw, water: waterRings, vegetation: vegRings, roads: roadLines, cover, heightAt }) : [];
  const bridges = buildBridges({ bridges: bridgeSrc, others: traffic, water: waterRings, bounds: b, heightAt, covered });
  return { buildings, solids, lines, areas, trees, standTrees, bridges, landuse };
}

/** Width (m) kept clear of generated trees along roads of each class. */
const ROAD_CLEARANCE: Record<string, number> = {
  motorway: 16, trunk: 14, primary: 12, secondary: 10, tertiary: 9, motorway_link: 8, trunk_link: 8, primary_link: 8,
  residential: 7, unclassified: 7, living_street: 6, service: 5, track: 4, pedestrian: 5,
  footway: 2.5, path: 2.5, cycleway: 3, bridleway: 2.5, steps: 2.5,
};

/** Deterministic pseudo-random number in [0, 1) for a point, so generated trees stay put between rebuilds. */
function hash2(x: number, y: number, k: number): number {
  let h = Math.imul(Math.round(x * 10) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(y * 10) + k * 7919, 0xc2b2ae35);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Bit flags of the 2 m occupancy mask used to keep generated trees off things. */
const M_BUILDING = 1, M_WATER = 2, M_ROAD = 4, M_MAPPED_VEG = 8;

class Mask {
  readonly cell = 2;
  readonly w: number; readonly h: number; readonly bits: Uint8Array;
  constructor(readonly b: Bounds) {
    this.w = Math.max(1, Math.ceil((b.maxX - b.minX) / this.cell));
    this.h = Math.max(1, Math.ceil((b.maxY - b.minY) / this.cell));
    this.bits = new Uint8Array(this.w * this.h);
  }
  get(x: number, y: number): number {
    const i = Math.floor((x - this.b.minX) / this.cell), j = Math.floor((y - this.b.minY) / this.cell);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? 0 : this.bits[j * this.w + i];
  }
  /** Even-odd scanline fill at cell centres (holes cancel out). */
  fillPolygon(rings: XY[][], flag: number, grow = 0) {
    let ymin = Infinity, ymax = -Infinity;
    for (const [, y] of rings[0]) { ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
    const j0 = Math.max(0, Math.floor((ymin - this.b.minY) / this.cell)), j1 = Math.min(this.h - 1, Math.floor((ymax - this.b.minY) / this.cell));
    const xs: number[] = [];
    for (let j = j0; j <= j1; j++) {
      const y = this.b.minY + (j + 0.5) * this.cell;
      xs.length = 0;
      for (const r of rings) for (let k = 0, m = r.length - 1; k < r.length; m = k++) {
        const [xa, ya] = r[m], [xb, yb] = r[k];
        if ((ya > y) !== (yb > y)) xs.push(xa + ((y - ya) * (xb - xa)) / (yb - ya));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.floor((xs[k] - grow - this.b.minX) / this.cell)), i1 = Math.min(this.w - 1, Math.floor((xs[k + 1] + grow - this.b.minX) / this.cell));
        for (let i = i0; i <= i1; i++) this.bits[j * this.w + i] |= flag;
      }
    }
  }
  /** Mark a band of the given width along a polyline. */
  strokeLine(pts: XY[], width: number, flag: number) {
    const r = width / 2, rc = Math.ceil(r / this.cell);
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k];
      const len = Math.hypot(bx - ax, by - ay), steps = Math.max(1, Math.ceil(len / this.cell));
      for (let s = 0; s <= steps; s++) {
        const x = ax + ((bx - ax) * s) / steps, y = ay + ((by - ay) * s) / steps;
        const ci = Math.floor((x - this.b.minX) / this.cell), cj = Math.floor((y - this.b.minY) / this.cell);
        for (let dj = -rc; dj <= rc; dj++) for (let di = -rc; di <= rc; di++) {
          const i = ci + di, j = cj + dj;
          if (i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
          const cx = this.b.minX + (i + 0.5) * this.cell, cy = this.b.minY + (j + 0.5) * this.cell;
          if ((cx - x) ** 2 + (cy - y) ** 2 <= r * r + this.cell * this.cell * 0.5) this.bits[j * this.w + i] |= flag;
        }
      }
    }
  }
}

/** Local metres to lon/lat by bilinear interpolation of exact values on a coarse lattice (fast and sub-millimetre accurate). */
function lngLatLattice(proj: Projector, b: Bounds, step = 100) {
  const nx = Math.max(1, Math.ceil((b.maxX - b.minX) / step)), ny = Math.max(1, Math.ceil((b.maxY - b.minY) / step));
  const sx = (b.maxX - b.minX) / nx, sy = (b.maxY - b.minY) / ny;
  const lng = new Float64Array((nx + 1) * (ny + 1)), lat = new Float64Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const [lo, la] = proj.toLngLat(b.minX + i * sx, b.minY + j * sy);
    lng[j * (nx + 1) + i] = lo; lat[j * (nx + 1) + i] = la;
  }
  return (x: number, y: number): [number, number] => {
    const fx = Math.min(nx - 1e-9, Math.max(0, (x - b.minX) / sx)), fy = Math.min(ny - 1e-9, Math.max(0, (y - b.minY) / sy));
    const i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
    const k = j * (nx + 1) + i;
    const bl = (a: Float64Array) => a[k] * (1 - u) * (1 - v) + a[k + 1] * u * (1 - v) + a[k + nx + 1] * (1 - u) * v + a[k + nx + 2] * u * v;
    return [bl(lng), bl(lat)];
  };
}

export interface TreeSources {
  bounds: Bounds;
  proj: Projector;
  /** OpenStreetMap woods, orchards and parks (local metres) */
  stands: { cls: string; rings: XY[][] }[];
  buildings: { rings: XY[][]; box: Bounds }[];
  water: XY[][][];
  /** every OpenStreetMap vegetation polygon: where mapped, OSM decides instead of land cover */
  vegetation: XY[][][];
  roads: { pts: XY[]; width: number }[];
  /** ESA WorldCover classes for the area, when available */
  cover?: CoverGrid | null;
  heightAt: (x: number, y: number) => number;
}

/**
 * Trees generated on a jittered grid: inside OpenStreetMap woods, orchards and parks, and, where
 * OSM maps no vegetation, wherever ESA WorldCover shows tree cover, mangroves or shrubs.
 * Kept clear of buildings, water and roads. The spacing grows uniformly when the total would
 * exceed MAX_STAND_TREES.
 */
export function generateTrees(src: TreeSources): SceneTree[] {
  const { bounds: b, cover } = src;
  const mask = new Mask(b);
  for (const bl of src.buildings) mask.fillPolygon(bl.rings, M_BUILDING, 1.5);
  for (const w of src.water) mask.fillPolygon(w, M_WATER);
  for (const v of src.vegetation) mask.fillPolygon(v, M_MAPPED_VEG);
  for (const r of src.roads) mask.strokeLine(r.pts, r.width, M_ROAD);
  const blocked = M_BUILDING | M_WATER | M_ROAD;
  const toLngLat = cover ? lngLatLattice(src.proj, b) : null;

  // estimate the count to size the spacing
  let estimate = 0;
  for (const st of src.stands) {
    const area = Math.abs(ringArea(st.rings[0])) - st.rings.slice(1).reduce((a, r) => a + Math.abs(ringArea(r)), 0);
    estimate += Math.max(0, area) / STAND_TREES[st.cls].spacing ** 2;
  }
  if (cover && toLngLat) {
    // sample the cover on a 10 m lattice inside the area
    const counts = new Map<number, number>();
    for (let y = b.minY + 5; y < b.maxY; y += 10) for (let x = b.minX + 5; x < b.maxX; x += 10) {
      if (mask.get(x, y) & (blocked | M_MAPPED_VEG)) continue;
      const c = coverClassAt(cover, ...toLngLat(x, y));
      if (COVER_TREES[c]) counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    for (const [c, n] of counts) estimate += (n * 100) / COVER_TREES[c].spacing ** 2;
  }
  const stretch = estimate > MAX_STAND_TREES ? Math.sqrt(estimate / MAX_STAND_TREES) : 1;

  const out: SceneTree[] = [];
  const place = (gx: number, gy: number, sp: number, spec: { min: number; max: number }, accept: (x: number, y: number) => boolean, salt = 0) => {
    const x = (gx + 0.15 + 0.7 * hash2(gx, gy, 1 + salt)) * sp;
    const y = (gy + 0.15 + 0.7 * hash2(gx, gy, 2 + salt)) * sp;
    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) return;
    if (mask.get(x, y) & blocked || !accept(x, y)) return;
    const z = src.heightAt(x, y);
    if (!Number.isFinite(z)) return;
    out.push({ x, y, z, height: Math.round((spec.min + (spec.max - spec.min) * hash2(gx, gy, 3 + salt)) * 10) / 10 });
  };

  // OpenStreetMap woods and parks, at each class's spacing (a world-aligned grid, so overlaps do not double up)
  const seen = new Set<string>();
  for (const st of src.stands) {
    const spec = STAND_TREES[st.cls], sp = spec.spacing * stretch;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of st.rings[0]) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
    for (let gx = Math.floor(minX / sp); gx * sp <= maxX; gx++) for (let gy = Math.floor(minY / sp); gy * sp <= maxY; gy++) {
      const key = `${sp}:${gx},${gy}`;
      if (seen.has(key)) continue;
      seen.add(key);
      place(gx, gy, sp, spec, (x, y) => pointInPolygon(x, y, st.rings));
    }
  }

  // land cover where OpenStreetMap maps no vegetation
  if (cover && toLngLat) {
    for (const [cls, spec] of Object.entries(COVER_TREES)) {
      const c = Number(cls), sp = spec.spacing * stretch;
      for (let gx = Math.floor(b.minX / sp); gx * sp <= b.maxX; gx++) for (let gy = Math.floor(b.minY / sp); gy * sp <= b.maxY; gy++) {
        // a different jitter per class
        place(gx, gy, sp, spec, (x, y) => !(mask.get(x, y) & M_MAPPED_VEG) && coverClassAt(cover, ...toLngLat(x, y)) === c, c);
      }
    }
  }

  if (out.length <= MAX_STAND_TREES) return out;
  // edge cells make the estimate a little low: thin evenly to the cap
  const step = out.length / MAX_STAND_TREES;
  return Array.from({ length: MAX_STAND_TREES }, (_, k) => out[Math.floor(k * step)]);
}

/** n+1 evenly spaced points along a polyline. */
export function resample(pts: XY[], n: number): XY[] {
  const total = polylineLength(pts);
  const out: XY[] = [];
  if (!total) return [pts[0]];
  let seg = 1, acc = 0;
  for (let k = 0; k <= n; k++) {
    const target = (total * k) / n;
    while (seg < pts.length - 1 && acc + Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]) < target) {
      acc += Math.hypot(pts[seg][0] - pts[seg - 1][0], pts[seg][1] - pts[seg - 1][1]);
      seg++;
    }
    const [x0, y0] = pts[seg - 1], [x1, y1] = pts[seg];
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const t = Math.max(0, Math.min(1, (target - acc) / l));
    out.push([x0 + t * (x1 - x0), y0 + t * (y1 - y0)]);
  }
  return out;
}

/** Water polygons (lon/lat) from the features, for levelling the elevation grid. */
export function waterPolygons(features: OsmFeature[]): LngLat[][][] {
  const out: LngLat[][][] = [];
  for (const f of features) {
    if (f.kind !== "water") continue;
    if (f.geom.type === "Polygon") out.push(f.geom.coordinates);
    else if (f.geom.type === "MultiPolygon") out.push(...f.geom.coordinates);
  }
  return out;
}

/** The scene for an area. Pass the grid already levelled with flattenWater(grid, waterPolygons(features)). */
/**
 * A category for buildings with no use mapped, from the smallest land use area they stand in
 * (a house in a residential area, a shed in an industrial one). Shown as inferred, never as mapped.
 */
function inferFromLanduse(buildings: (SceneBuilding & { box: Bounds })[], landuse: SceneLanduse[]) {
  const areas = landuse.flatMap((l) => {
    const cat = landuseCategory(l.cls);
    if (!cat || !l.rings[0]?.length) return [];
    const box: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const [x, y] of l.rings[0]) { box.minX = Math.min(box.minX, x); box.minY = Math.min(box.minY, y); box.maxX = Math.max(box.maxX, x); box.maxY = Math.max(box.maxY, y); }
    return [{ cat, rings: l.rings, box, size: (box.maxX - box.minX) * (box.maxY - box.minY) }];
  });
  if (!areas.length) return;
  // coarse grid of area boxes, so each building looks at a few areas only
  const C = 250, cells = new Map<string, typeof areas>();
  for (const a of areas) for (let i = Math.floor(a.box.minX / C); i <= Math.floor(a.box.maxX / C); i++) for (let j = Math.floor(a.box.minY / C); j <= Math.floor(a.box.maxY / C); j++) {
    const k = `${i},${j}`; const list = cells.get(k); if (list) list.push(a); else cells.set(k, [a]);
  }
  for (const b of buildings) {
    if (categoryOf(b.use, b.cls) !== "none") continue;
    const [x, y] = ringCentroid(b.rings[0]);
    let best: (typeof areas)[number] | null = null;
    for (const a of cells.get(`${Math.floor(x / C)},${Math.floor(y / C)}`) ?? []) {
      if (x < a.box.minX || x > a.box.maxX || y < a.box.minY || y > a.box.maxY || (best && a.size >= best.size)) continue;
      if (pointInRing(x, y, a.rings[0]) && !a.rings.slice(1).some((h) => pointInRing(x, y, h))) best = a;
    }
    if (best) b.inferred = best.cat;
  }
}

export function buildScene(area: Area, grid: DemGrid, features: OsmFeature[], s: Settings, cover?: CoverGrid | null): Scene {
  const proj = new Projector(area);
  const bounds = proj.bounds();
  const heightAt = heightSampler(grid, proj);
  const range = areaRange(heightAt, bounds);
  const c = s.layers.contours ? buildContours(grid, proj, s.contours) : { contours: [], labels: [] };
  const f = buildFeatures(features, proj, heightAt, s, cover, gridCovers(grid, proj));
  return {
    area, bounds,
    demResolution: metresPerPixel(area.center[1], grid.z),
    minZ: range.min, maxZ: range.max,
    contours: c.contours, labels: c.labels,
    ...f,
  };
}
