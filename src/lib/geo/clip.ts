import type { Bounds, XY } from "./types";

/** Sutherland–Hodgman clip of a ring (open, no repeated first point) to a rectangle. */
export function clipRing(ring: XY[], b: Bounds): XY[] {
  let out = ring;
  const edges: [(p: XY) => boolean, (p: XY, q: XY) => XY][] = [
    [(p) => p[0] >= b.minX, (p, q) => interpX(p, q, b.minX)],
    [(p) => p[0] <= b.maxX, (p, q) => interpX(p, q, b.maxX)],
    [(p) => p[1] >= b.minY, (p, q) => interpY(p, q, b.minY)],
    [(p) => p[1] <= b.maxY, (p, q) => interpY(p, q, b.maxY)],
  ];
  for (const [inside, cut] of edges) {
    if (!out.length) break;
    const src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const cur = src[i], prev = src[(i + src.length - 1) % src.length];
      const ci = inside(cur), pi = inside(prev);
      if (ci) { if (!pi) out.push(cut(prev, cur)); out.push(cur); }
      else if (pi) out.push(cut(prev, cur));
    }
  }
  return dedupe(out);
}

function interpX(p: XY, q: XY, x: number): XY {
  const t = (x - p[0]) / (q[0] - p[0]);
  return [x, p[1] + t * (q[1] - p[1])];
}
function interpY(p: XY, q: XY, y: number): XY {
  const t = (y - p[1]) / (q[1] - p[1]);
  return [p[0] + t * (q[0] - p[0]), y];
}

function dedupe(r: XY[]): XY[] {
  const out: XY[] = [];
  for (const p of r) {
    const l = out[out.length - 1];
    if (!l || Math.abs(l[0] - p[0]) > 1e-9 || Math.abs(l[1] - p[1]) > 1e-9) out.push(p);
  }
  if (out.length > 1) {
    const a = out[0], z = out[out.length - 1];
    if (Math.abs(a[0] - z[0]) < 1e-9 && Math.abs(a[1] - z[1]) < 1e-9) out.pop();
  }
  return out;
}

export function ringArea(r: XY[]): number {
  let s = 0;
  for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; s += x1 * y2 - x2 * y1; }
  return s / 2;
}

export function pointInRing(x: number, y: number, r: XY[]): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Point in polygon with holes (rings[0] outer). */
export function pointInPolygon(x: number, y: number, rings: XY[][]): boolean {
  if (!rings.length || !pointInRing(x, y, rings[0])) return false;
  for (let k = 1; k < rings.length; k++) if (pointInRing(x, y, rings[k])) return false;
  return true;
}

export function ringCentroid(r: XY[]): XY {
  const a = ringArea(r);
  if (Math.abs(a) < 1e-12) {
    let sx = 0, sy = 0;
    for (const p of r) { sx += p[0]; sy += p[1]; }
    return [sx / r.length, sy / r.length];
  }
  let cx = 0, cy = 0;
  for (let i = 0; i < r.length; i++) {
    const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length];
    const f = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  return [cx / (6 * a), cy / (6 * a)];
}

export function insideBounds(p: XY, b: Bounds): boolean {
  return p[0] >= b.minX && p[0] <= b.maxX && p[1] >= b.minY && p[1] <= b.maxY;
}

/** Make a ring counter-clockwise (positive area) or clockwise. */
export function orient(r: XY[], ccw: boolean): XY[] {
  const a = ringArea(r);
  return (a > 0) === ccw ? r : [...r].reverse();
}
