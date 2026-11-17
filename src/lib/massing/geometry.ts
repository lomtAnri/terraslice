import pc from "polygon-clipping";
import type { XY } from "../geo/types";
import { ccw, insetRing, ringArea } from "../plan/model";

/**
 * Plane geometry for massing, in metres on the plan (x east, y north): rings are lists of corners
 * without the closing point; polygons are an outer ring and holes; multipolygons a list of those.
 */

export type Ring = XY[];
export type Poly = Ring[];
export type MultiPoly = Poly[];

type PcRing = [number, number][];
const close = (r: Ring): PcRing => {
  const out = r.map((p) => [p[0], p[1]] as [number, number]);
  if (out.length && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) out.push([out[0][0], out[0][1]]);
  return out;
};
const open = (r: PcRing): Ring => r.slice(0, -1).map(([x, y]) => [x, y] as XY);
const fromPc = (m: PcRing[][]): MultiPoly => m.map((poly) => poly.map(open)).filter((p) => p[0] && p[0].length >= 3);
const toPc = (m: MultiPoly): PcRing[][] => m.map((poly) => poly.map(close));

/** A footprint as a clean anticlockwise ring: no repeated or closing corner. */
export function cleanRing(pts: XY[]): Ring {
  const out: XY[] = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) out.push([p[0], p[1]]);
  }
  while (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 1e-6) out.pop();
  return out.length >= 3 ? ccw(out) : out;
}

export function multiArea(m: MultiPoly): number {
  return m.reduce((s, poly) => s + ringArea(poly[0]) - poly.slice(1).reduce((h, r) => h + ringArea(r), 0), 0);
}

/** Polygon-clipping can fail on near-degenerate input; nudging it by a hair is enough to recover. */
function safe(op: () => PcRing[][], retry: () => PcRing[][]): MultiPoly {
  try { return fromPc(op()); } catch { try { return fromPc(retry()); } catch { return []; } }
}
const nudge = (m: PcRing[][]) => m.map((p) => p.map((r) => r.map(([x, y]) => [x + 1e-7, y - 1e-7] as [number, number])));

export function union(rings: Ring[]): MultiPoly {
  const valid = rings.filter((r) => r.length >= 3);
  if (!valid.length) return [];
  const polys = valid.map((r) => [close(r)]);
  return safe(() => pc.union(polys[0], ...polys.slice(1)), () => pc.union(nudge([polys[0]])[0], ...polys.slice(1)));
}

export function intersection(a: MultiPoly, b: MultiPoly): MultiPoly {
  if (!a.length || !b.length) return [];
  return safe(() => pc.intersection(toPc(a), toPc(b)), () => pc.intersection(nudge(toPc(a)), toPc(b)));
}

export function difference(a: MultiPoly, b: MultiPoly): MultiPoly {
  if (!a.length) return [];
  if (!b.length) return a;
  return safe(() => pc.difference(toPc(a), toPc(b)), () => pc.difference(nudge(toPc(a)), toPc(b)));
}

function segDist(p: XY, a: XY, b: XY): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function segsCross(a: XY, b: XY, c: XY, d: XY) {
  const o = (p: XY, q: XY, r: XY) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
export function pointInRing(p: XY, r: Ring): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** The clear distance between two footprints (0 when they touch or overlap). */
export function ringDistance(a: Ring, b: Ring): number {
  if (pointInRing(a[0], b) || pointInRing(b[0], a)) return 0;
  let d = Infinity;
  for (let i = 0; i < a.length; i++) {
    const p = a[i], q = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const r = b[j], s = b[(j + 1) % b.length];
      if (segsCross(p, q, r, s)) return 0;
      d = Math.min(d, segDist(p, r, s), segDist(q, r, s), segDist(r, p, q), segDist(s, p, q));
    }
  }
  return d;
}

/**
 * Volume of a hipped roof over a footprint with the given pitch: the area of the footprint shrunk
 * by t, integrated over t up to the ridge (Simpson's rule), times tan(pitch). Exact for prisms with
 * straight sides when the inset stays simple; an estimate for complex shapes.
 */
export function hipRoofVolume(ring: Ring, pitchDeg: number): { volume: number; rise: number } {
  const r = cleanRing(ring);
  if (r.length < 3) return { volume: 0, rise: 0 };
  const xs = r.map((p) => p[0]), ys = r.map((p) => p[1]);
  const full = ringArea(r);
  // how far the sides can move in before the footprint vanishes (binary search on the inset area)
  const areaAt = (t: number) => { const q = insetRing(r, t); const a = ringArea(q); return selfOk(r, q) ? a : 0; };
  let lo = 0, hi = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (areaAt(m) > full * 1e-12) lo = m; else hi = m; }
  const n = 16, h = lo / n;
  let s = areaAt(0) + areaAt(lo);
  for (let i = 1; i < n; i++) s += areaAt(i * h) * (i % 2 ? 4 : 2);
  const k = Math.tan((pitchDeg * Math.PI) / 180);
  return { volume: (s * h) / 3 * k, rise: lo * k };
}
/** The inset keeps every side pointing the same way (it has not turned inside out). */
function selfOk(r: Ring, q: Ring) {
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], c = q[i], e = q[(i + 1) % q.length];
    if ((b[0] - a[0]) * (e[0] - c[0]) + (b[1] - a[1]) * (e[1] - c[1]) <= 0) return false;
  }
  return true;
}

/** Rectangle corners around a centre, turned anticlockwise by `deg`. */
export function rectAt(cx: number, cy: number, w: number, d: number, deg = 0): Ring {
  return place([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]], cx, cy, deg);
}
/** Local corners moved to a centre and turned anticlockwise by `deg`. */
export function place(pts: XY[], cx: number, cy: number, deg: number): Ring {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c] as XY);
}
