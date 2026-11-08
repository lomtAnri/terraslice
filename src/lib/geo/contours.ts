import type { DemGrid } from "./dem";
import type { Bounds, XY } from "./types";

export interface GridLine {
  /** flat [x0, y0, x1, y1, ...] in grid coordinates (cell centres at integer positions) */
  pts: number[];
  closed: boolean;
}

export interface LevelLines {
  level: number;
  lines: GridLine[];
}

/**
 * Marching squares over the whole grid for evenly spaced levels base + k·interval (k = 0..count-1).
 * A level L crosses a cell when min(corners) < L ≤ max(corners). Saddles are resolved with the cell mean.
 * Segments are joined into polylines; lines ending on the grid border are open.
 */
export function traceContours(grid: DemGrid, base: number, interval: number, count: number): LevelLines[] {
  const W = grid.width, H = grid.height, d = grid.data;
  const segA: number[][] = Array.from({ length: count }, () => []);
  const segB: number[][] = Array.from({ length: count }, () => []);

  // edge ids: horizontal edge from (i,j) to (i+1,j) = 2·(j·W+i); vertical edge from (i,j) to (i,j+1) = 2·(j·W+i)+1
  for (let j = 0; j < H - 1; j++) {
    for (let i = 0; i < W - 1; i++) {
      const tl = d[j * W + i], tr = d[j * W + i + 1], bl = d[(j + 1) * W + i], br = d[(j + 1) * W + i + 1];
      const mn = Math.min(tl, tr, bl, br), mx = Math.max(tl, tr, bl, br);
      if (!(mx > mn)) continue;
      let k0 = Math.floor((mn - base) / interval) + 1;
      let k1 = Math.floor((mx - base) / interval);
      if (k0 < 0) k0 = 0;
      if (k1 > count - 1) k1 = count - 1;
      if (k0 > k1) continue;
      const top = 2 * (j * W + i), bottom = 2 * ((j + 1) * W + i), left = 2 * (j * W + i) + 1, right = 2 * (j * W + i + 1) + 1;
      for (let k = k0; k <= k1; k++) {
        const L = base + k * interval;
        const c = (tl >= L ? 8 : 0) | (tr >= L ? 4 : 0) | (br >= L ? 2 : 0) | (bl >= L ? 1 : 0);
        const A = segA[k], B = segB[k];
        switch (c) {
          case 1: case 14: A.push(left); B.push(bottom); break;
          case 2: case 13: A.push(bottom); B.push(right); break;
          case 3: case 12: A.push(left); B.push(right); break;
          case 4: case 11: A.push(top); B.push(right); break;
          case 6: case 9: A.push(top); B.push(bottom); break;
          case 7: case 8: A.push(left); B.push(top); break;
          case 5: {
            const center = (tl + tr + bl + br) / 4 >= L;
            if (center) { A.push(left, bottom); B.push(top, right); } else { A.push(top, left); B.push(right, bottom); }
            break;
          }
          case 10: {
            const center = (tl + tr + bl + br) / 4 >= L;
            if (center) { A.push(top, left); B.push(right, bottom); } else { A.push(left, bottom); B.push(top, right); }
            break;
          }
        }
      }
    }
  }

  const point = (edge: number, L: number, out: number[]) => {
    const cell = edge >> 1;
    const i = cell % W, j = (cell - i) / W;
    if ((edge & 1) === 0) {
      const a = d[j * W + i], b = d[j * W + i + 1];
      out.push(i + (L - a) / (b - a), j);
    } else {
      const a = d[j * W + i], b = d[(j + 1) * W + i];
      out.push(i, j + (L - a) / (b - a));
    }
  };

  const result: LevelLines[] = [];
  for (let k = 0; k < count; k++) {
    const A = segA[k], B = segB[k], n = A.length;
    if (!n) continue;
    const L = base + k * interval;
    const adj = new Map<number, number[]>();
    for (let s = 0; s < n; s++) {
      const a = adj.get(A[s]); if (a) a.push(s); else adj.set(A[s], [s]);
      const b = adj.get(B[s]); if (b) b.push(s); else adj.set(B[s], [s]);
    }
    const used = new Uint8Array(n);
    const walk = (startEdge: number, chain: number[]) => {
      let edge = startEdge;
      for (;;) {
        const cand = adj.get(edge);
        if (!cand) return;
        let next = -1;
        for (const s of cand) if (!used[s]) { next = s; break; }
        if (next < 0) return;
        used[next] = 1;
        edge = A[next] === edge ? B[next] : A[next];
        chain.push(edge);
      }
    };
    const lines: GridLine[] = [];
    for (let s = 0; s < n; s++) {
      if (used[s]) continue;
      used[s] = 1;
      const fwd = [A[s], B[s]];
      walk(B[s], fwd);
      let edges: number[];
      let closed = false;
      if (fwd[fwd.length - 1] === fwd[0]) { closed = true; fwd.pop(); edges = fwd; }
      else {
        const back: number[] = [];
        walk(A[s], back);
        edges = back.reverse().concat(fwd);
      }
      const pts: number[] = [];
      for (const e of edges) point(e, L, pts);
      if (pts.length >= 4) lines.push({ pts, closed });
    }
    result.push({ level: L, lines });
  }
  return result;
}

/** Liang–Barsky clip of a polyline to a rectangle; returns the inside pieces. */
export function clipPolyline(pts: XY[], b: Bounds, closed = false): XY[][] {
  const src = closed && pts.length > 2 ? [...pts, pts[0]] : pts;
  const out: XY[][] = [];
  let cur: XY[] | null = null;
  for (let s = 0; s + 1 < src.length; s++) {
    const [x0, y0] = src[s], [x1, y1] = src[s + 1];
    const dx = x1 - x0, dy = y1 - y0;
    let t0 = 0, t1 = 1;
    const p = [-dx, dx, -dy, dy];
    const q = [x0 - b.minX, b.maxX - x0, y0 - b.minY, b.maxY - y0];
    let visible = true;
    for (let k = 0; k < 4; k++) {
      if (p[k] === 0) { if (q[k] < 0) { visible = false; break; } }
      else {
        const r = q[k] / p[k];
        if (p[k] < 0) { if (r > t1) { visible = false; break; } if (r > t0) t0 = r; }
        else { if (r < t0) { visible = false; break; } if (r < t1) t1 = r; }
      }
    }
    if (!visible) { if (cur) { out.push(cur); cur = null; } continue; }
    const a: XY = [x0 + t0 * dx, y0 + t0 * dy];
    const e: XY = [x0 + t1 * dx, y0 + t1 * dy];
    if (!cur) cur = [a];
    else if (t0 > 0) { out.push(cur); cur = [a]; }
    cur.push(e);
    if (t1 < 1) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  // a closed ring that never left the box comes back as one piece: keep it whole
  return out.filter((l) => l.length >= 2);
}

/** Douglas–Peucker simplification (iterative). */
export function simplify(pts: XY[], tol: number): XY[] {
  if (pts.length <= 2 || tol <= 0) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  const t2 = tol * tol;
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a], [bx, by] = pts[b];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let best = -1, bestD = t2;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i];
      let dd: number;
      if (len2 === 0) dd = (px - ax) ** 2 + (py - ay) ** 2;
      else {
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
        dd = (ax + t * dx - px) ** 2 + (ay + t * dy - py) ** 2;
      }
      if (dd > bestD) { bestD = dd; best = i; }
    }
    if (best >= 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  const out: XY[] = [];
  for (let i = 0; i < pts.length; i++) if (keep[i]) out.push(pts[i]);
  return out;
}

/** Chaikin corner cutting; open lines keep their end points. */
export function chaikin(pts: XY[], closed: boolean, iterations = 1): XY[] {
  let cur = pts;
  for (let it = 0; it < iterations; it++) {
    if (cur.length < 3) return cur;
    const out: XY[] = [];
    const n = cur.length;
    if (!closed) out.push(cur[0]);
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const [x0, y0] = cur[i], [x1, y1] = cur[(i + 1) % n];
      out.push([0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1], [0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1]);
    }
    if (!closed) out.push(cur[n - 1]);
    cur = out;
  }
  return cur;
}

export function polylineLength(pts: XY[], closed = false): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  if (closed && pts.length > 2) s += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  return s;
}

export interface LabelPlacement {
  x: number;
  y: number;
  /** degrees counter-clockwise from the x axis, normalised so text is never upside down */
  angle: number;
}

/** Evenly spaced label positions along a line, skipping lines that are too short. */
export function placeLabels(pts: XY[], spacing: number, minLength: number): LabelPlacement[] {
  const total = polylineLength(pts);
  if (total < minLength) return [];
  const count = Math.max(1, Math.floor(total / spacing));
  const step = total / count;
  const out: LabelPlacement[] = [];
  let target = step / 2, acc = 0;
  for (let i = 1; i < pts.length && out.length < count; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const seg = Math.hypot(x1 - x0, y1 - y0);
    while (seg > 0 && acc + seg >= target && out.length < count) {
      const t = (target - acc) / seg;
      let ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
      if (ang > 90) ang -= 180;
      if (ang <= -90) ang += 180;
      out.push({ x: x0 + t * (x1 - x0), y: y0 + t * (y1 - y0), angle: ang });
      target += step;
    }
    acc += seg;
  }
  return out;
}

export function levelsFor(min: number, max: number, interval: number): { base: number; count: number } {
  const base = Math.ceil(min / interval) * interval;
  const top = Math.floor(max / interval) * interval;
  const count = top >= base ? Math.round((top - base) / interval) + 1 : 0;
  return { base, count };
}
