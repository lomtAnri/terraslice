import pc from "polygon-clipping";
import type { RulePresetId } from "../settings";
import type { XY } from "./types";

/**
 * Parcel analysis, in local metres (x east, y north): size and shape, which sides face a street,
 * the buildable area left by setbacks, and the limits that coverage, floor area ratio, green share
 * and height rules give. Nothing here is country-specific: the rules are numbers the user enters,
 * and `RULE_PRESETS` only names them the way each country does.
 */

export type EdgeKind = "front" | "side" | "rear";

export interface ParcelEdge {
  a: XY;
  b: XY;
  length: number;
  /** compass bearing of the side, 0–360° clockwise from north, along the ring */
  bearing: number;
  /** compass direction the side faces (outward normal) */
  facing: number;
  kind: EdgeKind;
  /** a street this side faces, when one was found */
  street?: string;
}

export interface ParcelRules {
  /** largest footprint as a share of the parcel (0–1) */
  coverage: number | null;
  /** largest floor area as a multiple of the parcel area */
  far: number | null;
  /** smallest green (unbuilt, planted) share (0–1) */
  green: number | null;
  /** height limit in metres */
  maxHeight: number | null;
  maxFloors: number | null;
}

export interface Setbacks { front: number; side: number; rear: number }

export interface ParcelContext {
  /** street centrelines (car roads), with a name or class for the label */
  roads?: { pts: XY[]; label: string }[];
  /** existing buildings: outer ring and holes, floors (mapped or estimated) */
  buildings?: { rings: XY[][]; floors: number; mapped: boolean }[];
  heightAt?: (x: number, y: number) => number;
}

export interface ParcelAnalysis {
  area: number;
  perimeter: number;
  edges: ParcelEdge[];
  /** interior angles in degrees, one per corner (at the start of each edge) */
  angles: number[];
  centroid: XY;
  /** valid simple polygon (no crossing sides) */
  valid: boolean;
  /** buildable area after setbacks: polygons with holes */
  buildable: XY[][][];
  buildableArea: number;
  /** whether the front sides were found from streets (else set by hand or none) */
  frontFound: boolean;
  limits: ParcelLimits;
  existing: { count: number; footprint: number; floorArea: number; coverage: number; far: number; mappedShare: number } | null;
  terrain: { min: number; max: number; slope: number; earthworks: { parcel: Earthworks | null; buildable: Earthworks | null } } | null;
}

/** Levelling an area to one flat platform at the height where cut and fill balance. */
export interface Earthworks { area: number; level: number; cut: number; fill: number }

/**
 * Cut and fill to level polygons (with holes) to one platform: at `level`, or by default at the
 * height that balances them (the mean ground height). Sampled on a grid of about 2500 points,
 * from the elevation model, so it is an early estimate, not a survey quantity.
 */
export function earthworks(polys: XY[][][], heightAt: (x: number, y: number) => number, level?: number): Earthworks | null {
  const all = polys.flatMap((p) => p[0] ?? []);
  if (all.length < 3) return null;
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const step = Math.max(0.5, Math.sqrt(((x1 - x0) * (y1 - y0)) / 2500));
  const inRing = (r: XY[], x: number, y: number) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const zs: number[] = [];
  for (let y = y0 + step / 2; y < y1; y += step) for (let x = x0 + step / 2; x < x1; x += step) {
    if (!polys.some((p) => inRing(p[0], x, y) && !p.slice(1).some((h) => inRing(h, x, y)))) continue;
    const z = heightAt(x, y);
    if (Number.isFinite(z)) zs.push(z);
  }
  if (!zs.length) return null;
  const cellA = step * step;
  const L = level ?? zs.reduce((a, z) => a + z, 0) / zs.length;
  let cut = 0, fill = 0;
  for (const z of zs) { if (z > L) cut += (z - L) * cellA; else fill += (L - z) * cellA; }
  return { area: zs.length * cellA, level: L, cut, fill };
}

export interface ParcelLimits {
  /** largest footprint: the smaller of coverage × area and the buildable area */
  footprint: number | null;
  footprintBy: "coverage" | "setbacks" | null;
  floorArea: number | null;
  /** floors needed to use all the floor area on the largest footprint */
  floorsToUseFar: number | null;
  /** floors the height rules allow */
  floorsAllowed: number | null;
  /** floor area once the height limit is applied too */
  floorAreaWithHeight: number | null;
  green: number | null;
  /** footprint + green exceeds the parcel */
  conflict: boolean;
}

// --- geometry -----------------------------------------------------------------------------------

export function signedArea(r: XY[]) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return a / 2;
}
const areaOf = (polys: XY[][][]) => polys.reduce((s, p) => s + p.reduce((t, r, k) => t + (k ? -1 : 1) * Math.abs(signedArea(r)), 0), 0);
const bearingOf = (dx: number, dy: number) => ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;

/** Drop the closing point and repeated points; make it anticlockwise. */
export function cleanRing(ring: XY[]): XY[] {
  const r = ring.filter((p, i) => i === 0 || Math.hypot(p[0] - ring[i - 1][0], p[1] - ring[i - 1][1]) > 1e-6);
  if (r.length > 1 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < 1e-6) r.pop();
  // signedArea is positive for clockwise rings in this sum's convention
  return signedArea(r) > 0 ? r.reverse() : r;
}

function segmentsCross(a: XY, b: XY, c: XY, d: XY) {
  const o = (p: XY, q: XY, r: XY) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
export function isSimple(r: XY[]) {
  const n = r.length;
  if (n > 400) return true; // long curved outlines: skip the O(n²) check
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (segmentsCross(r[i], r[(i + 1) % n], r[j], r[(j + 1) % n])) return false;
  }
  return true;
}

function distToSegment(p: XY, a: XY, b: XY) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
}

/** Points within distance d of a segment, as a polygon (a rectangle with round ends), on a 1 µm grid. */
function capsule(a: XY, b: XY, d: number, twist = 0): [number, number][] {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + twist;
  const out: [number, number][] = [];
  const snap = (v: number) => Math.round(v * 1e6) / 1e6;
  const arc = (c: XY, from: number) => { for (let k = 0; k <= 8; k++) { const t = from + (Math.PI * k) / 8; out.push([snap(c[0] + d * Math.cos(t)), snap(c[1] + d * Math.sin(t))]); } };
  arc(b, ang - Math.PI / 2);
  arc(a, ang + Math.PI / 2);
  out.push(out[0]);
  return out;
}

type MP = [number, number][][][];

/**
 * What is left of the parcel once every side's setback strip is taken away. Strips are removed one
 * at a time; if the clipper trips over nearly touching points, the strip's arcs are turned a hair.
 */
export function buildableArea(ring: XY[], dist: number[]): XY[][][] {
  const close = (r: XY[]) => [...r.map((p) => [p[0], p[1]] as [number, number]), [r[0][0], r[0][1]] as [number, number]];
  if (!dist.some((d) => d > 0)) return [[ring]];
  let res: MP = [[close(ring)]];
  for (let i = 0; i < ring.length && res.length; i++) {
    if (!(dist[i] > 0)) continue;
    const a = ring[i], b = ring[(i + 1) % ring.length];
    let done = false;
    for (const twist of [0, 1e-4, -2e-4, 3e-3]) {
      try { res = pc.difference(res, [capsule(a, b, dist[i], twist)]); done = true; break; } catch { /* try a slightly turned strip */ }
    }
    if (!done) return [];
  }
  return res.map((poly) => poly.map((r) => r.slice(0, -1).map(([x, y]) => [x, y] as XY)));
}

/**
 * Sides facing a street: the street is outside the parcel, within `reach` metres of the side's
 * middle, and runs roughly along it (within 35°).
 */
function streetFor(a: XY, b: XY, facing: number, roads: NonNullable<ParcelContext["roads"]>, reach: number): string | undefined {
  const mid: XY = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const fx = Math.sin((facing * Math.PI) / 180), fy = Math.cos((facing * Math.PI) / 180);
  let best: { d: number; label: string } | null = null;
  for (const r of roads) for (let i = 1; i < r.pts.length; i++) {
    const p = r.pts[i - 1], q = r.pts[i];
    const d = distToSegment(mid, p, q);
    if (d > reach + len / 2) continue;
    // the street must lie on the outer side of this edge
    const near: XY = (() => { const dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((mid[0] - p[0]) * dx + (mid[1] - p[1]) * dy) / l2)); return [p[0] + dx * t, p[1] + dy * t]; })();
    if ((near[0] - mid[0]) * fx + (near[1] - mid[1]) * fy <= 0) continue;
    if (d > reach) continue;
    let dAng = Math.abs(bearingOf(q[0] - p[0], q[1] - p[1]) - bearingOf(b[0] - a[0], b[1] - a[1])) % 180;
    if (dAng > 90) dAng = 180 - dAng;
    if (dAng > 35) continue;
    if (!best || d < best.d) best = { d, label: r.label };
  }
  return best?.label;
}

export interface AnalyzeOptions {
  setbacks: Setbacks;
  /** kind of each side set by hand; null = from the streets */
  kinds: EdgeKind[] | null;
  rules: ParcelRules;
  levelHeight: number;
}

export function analyzeParcel(ringIn: XY[], o: AnalyzeOptions, ctx: ParcelContext = {}): ParcelAnalysis {
  const ring = cleanRing(ringIn);
  const n = ring.length;
  const area = Math.abs(signedArea(ring));
  const edges: ParcelEdge[] = ring.map((a, i) => {
    const b = ring[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const bearing = bearingOf(dx, dy);
    // anticlockwise ring: the outside is on the right of the direction of travel
    return { a, b, length: Math.hypot(dx, dy), bearing, facing: (bearing + 90) % 360, kind: "side" as EdgeKind };
  });
  let frontFound = false;
  if (o.kinds && o.kinds.length === n) edges.forEach((e, i) => { e.kind = o.kinds![i]; });
  else if (ctx.roads?.length) {
    for (const e of edges) { const s = streetFor(e.a, e.b, e.facing, ctx.roads, 20); if (s) { e.kind = "front"; e.street = s; frontFound = true; } }
    if (frontFound) {
      // the rear faces away from the front: the opposite of the length-weighted front direction
      let fx = 0, fy = 0;
      for (const e of edges) if (e.kind === "front") { fx += Math.sin((e.facing * Math.PI) / 180) * e.length; fy += Math.cos((e.facing * Math.PI) / 180) * e.length; }
      const front = bearingOf(fx, fy);
      for (const e of edges) {
        if (e.kind === "front") continue;
        let d = Math.abs(e.facing - ((front + 180) % 360)) % 360;
        if (d > 180) d = 360 - d;
        if (d <= 45) e.kind = "rear";
      }
    }
  }
  const angles = ring.map((p, i) => {
    const prev = ring[(i - 1 + n) % n], next = ring[(i + 1) % n];
    const a1 = Math.atan2(prev[1] - p[1], prev[0] - p[0]), a2 = Math.atan2(next[1] - p[1], next[0] - p[0]);
    // interior angle of an anticlockwise ring: from the next side round to the previous one
    let d = ((a1 - a2) * 180) / Math.PI;
    while (d < 0) d += 360;
    while (d >= 360) d -= 360;
    return d;
  });
  const cx = ring.reduce((s, p) => s + p[0], 0) / n, cy = ring.reduce((s, p) => s + p[1], 0) / n;
  const buildable = buildableArea(ring, edges.map((e) => o.setbacks[e.kind]));
  const bArea = areaOf(buildable);
  const R = o.rules;
  const cov = R.coverage !== null ? R.coverage * area : null;
  const footprint = cov !== null ? Math.min(cov, bArea) : bArea;
  const floorArea = R.far !== null ? R.far * area : null;
  const byHeight = R.maxHeight !== null ? Math.max(1, Math.floor(R.maxHeight / o.levelHeight + 1e-9)) : null;
  const floorsAllowed = byHeight !== null && R.maxFloors !== null ? Math.min(byHeight, R.maxFloors) : byHeight ?? R.maxFloors;
  const limits: ParcelLimits = {
    footprint, footprintBy: cov === null ? "setbacks" : cov <= bArea ? "coverage" : "setbacks",
    floorArea,
    floorsToUseFar: floorArea !== null && footprint > 0 ? floorArea / footprint : null,
    floorsAllowed,
    floorAreaWithHeight: floorsAllowed !== null ? Math.min(floorArea ?? Infinity, footprint * floorsAllowed) : null,
    green: R.green !== null ? R.green * area : null,
    conflict: R.green !== null && footprint + R.green * area > area + 1e-6,
  };
  let existing: ParcelAnalysis["existing"] = null;
  if (ctx.buildings) {
    const parcelPoly = [[...ring.map((p) => [p[0], p[1]] as [number, number]), [ring[0][0], ring[0][1]] as [number, number]]];
    let fp = 0, fa = 0, count = 0, mapped = 0;
    for (const b of ctx.buildings) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of b.rings[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      if (x1 < Math.min(...ring.map((p) => p[0])) || x0 > Math.max(...ring.map((p) => p[0])) || y1 < Math.min(...ring.map((p) => p[1])) || y0 > Math.max(...ring.map((p) => p[1]))) continue;
      let a = 0;
      try { a = areaOf(pc.intersection([b.rings.map((r) => [...r.map((p) => [p[0], p[1]] as [number, number]), [r[0][0], r[0][1]] as [number, number]])], parcelPoly).map((poly) => poly.map((r) => r.slice(0, -1) as XY[]))); } catch { a = 0; }
      if (a < 1) continue;
      count++; if (b.mapped) mapped++;
      fp += a; fa += a * b.floors;
    }
    existing = { count, footprint: fp, floorArea: fa, coverage: area ? fp / area : 0, far: area ? fa / area : 0, mappedShare: count ? mapped / count : 0 };
  }
  let terrain: ParcelAnalysis["terrain"] = null;
  if (ctx.heightAt) {
    let lo = Infinity, hi = -Infinity, slopeSum = 0, k = 0;
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const step = Math.max(1, Math.sqrt(((x1 - x0) * (y1 - y0)) / 900));
    const inside = (x: number, y: number) => { let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
    for (let y = y0 + step / 2; y < y1; y += step) for (let x = x0 + step / 2; x < x1; x += step) {
      if (!inside(x, y)) continue;
      const z = ctx.heightAt(x, y);
      lo = Math.min(lo, z); hi = Math.max(hi, z);
      const h = Math.max(2, step);
      const gx = (ctx.heightAt(x + h, y) - ctx.heightAt(x - h, y)) / (2 * h), gy = (ctx.heightAt(x, y + h) - ctx.heightAt(x, y - h)) / (2 * h);
      slopeSum += Math.hypot(gx, gy); k++;
    }
    if (k) terrain = {
      min: lo, max: hi, slope: (slopeSum / k) * 100,
      earthworks: { parcel: earthworks([[ring]], ctx.heightAt), buildable: buildable.length ? earthworks(buildable, ctx.heightAt) : null },
    };
  }
  return { area, perimeter: edges.reduce((s, e) => s + e.length, 0), edges, angles, centroid: [cx, cy], valid: n >= 3 && isSimple(ring), buildable, buildableArea: bArea, frontFound, limits, existing, terrain };
}

// --- naming and units around the world ------------------------------------------------------------

export type RuleField = "coverage" | "far" | "green";
export type RuleFormat = "pct" | "ratio";
export interface RulePreset { label: string; names: Record<RuleField, string>; formats: Record<RuleField, RuleFormat> }

/** How each country names and writes the same three rules. The values always come from the user. */
export const RULE_PRESETS = {
  generic: { label: "Generic", names: { coverage: "Site coverage", far: "Floor area ratio (FAR)", green: "Green area" }, formats: { coverage: "pct", far: "ratio", green: "pct" } },
  georgia: { label: "Georgia", names: { coverage: "K-1 (coverage)", far: "K-2 (floor area)", green: "K-3 (greening)" }, formats: { coverage: "ratio", far: "ratio", green: "ratio" } },
  us: { label: "United States", names: { coverage: "Lot coverage", far: "Floor area ratio (FAR)", green: "Landscaped open space" }, formats: { coverage: "pct", far: "ratio", green: "pct" } },
  uk: { label: "United Kingdom", names: { coverage: "Site coverage", far: "Plot ratio", green: "Green space" }, formats: { coverage: "pct", far: "ratio", green: "pct" } },
  germany: { label: "Germany", names: { coverage: "GRZ (Grundflächenzahl)", far: "GFZ (Geschossflächenzahl)", green: "Green share" }, formats: { coverage: "ratio", far: "ratio", green: "pct" } },
  france: { label: "France", names: { coverage: "CES (emprise au sol)", far: "Floor area ratio", green: "Espaces verts" }, formats: { coverage: "pct", far: "ratio", green: "pct" } },
  japan: { label: "Japan", names: { coverage: "Building coverage ratio", far: "Floor area ratio", green: "Green ratio" }, formats: { coverage: "pct", far: "pct", green: "pct" } },
  korea: { label: "South Korea", names: { coverage: "Building coverage ratio", far: "Floor area ratio", green: "Landscape area" }, formats: { coverage: "pct", far: "pct", green: "pct" } },
  china: { label: "China", names: { coverage: "Building density", far: "Plot ratio", green: "Green ratio" }, formats: { coverage: "pct", far: "ratio", green: "pct" } },
  india: { label: "India", names: { coverage: "Ground coverage", far: "FSI / FAR", green: "Open space" }, formats: { coverage: "pct", far: "ratio", green: "pct" } },
} as const satisfies Record<RulePresetId, RulePreset>;
export type RulePresetKey = RulePresetId;
export const RULE_PRESET_KEYS = Object.keys(RULE_PRESETS) as RulePresetKey[];

/** A stored ratio as the preset writes it ("40 %" or "0.4"). */
export const toShown = (v: number | null, f: RuleFormat) => (v === null ? "" : f === "pct" ? String(Math.round(v * 1000) / 10) : String(Math.round(v * 1000) / 1000));
export const fromShown = (s: string, f: RuleFormat): number | null => {
  const v = parseFloat(s.replace(",", "."));
  if (!Number.isFinite(v) || v < 0) return null;
  return f === "pct" ? v / 100 : v;
};

export type UnitSystem = "metric" | "imperial";
const FT = 0.3048;
export function fmtLength(m: number, u: UnitSystem) {
  return u === "imperial" ? `${(m / FT).toLocaleString("en-US", { maximumFractionDigits: 1 })} ft` : `${m.toLocaleString("en-US", { maximumFractionDigits: 2 })} m`;
}
export function fmtArea(m2: number, u: UnitSystem) {
  if (u === "imperial") {
    const ft2 = m2 / (FT * FT);
    return ft2 >= 43_560 ? `${Math.round(ft2).toLocaleString("en-US")} ft² (${(ft2 / 43_560).toLocaleString("en-US", { maximumFractionDigits: 2 })} ac)` : `${Math.round(ft2).toLocaleString("en-US")} ft²`;
  }
  return m2 >= 10_000 ? `${Math.round(m2).toLocaleString("en-US")} m² (${(m2 / 10_000).toLocaleString("en-US", { maximumFractionDigits: 2 })} ha)` : `${m2.toLocaleString("en-US", { maximumFractionDigits: 1 })} m²`;
}
/** Metres to the unit shown in inputs, and back. */
export const lengthIn = (m: number, u: UnitSystem) => (u === "imperial" ? Math.round((m / FT) * 10) / 10 : Math.round(m * 100) / 100);
export const lengthFrom = (v: number, u: UnitSystem) => (u === "imperial" ? v * FT : v);

export const compass = (deg: number) => ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round(deg / 22.5) % 16];
