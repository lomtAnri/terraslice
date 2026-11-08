import { pointInPolygon } from "./clip";
import type { Scene } from "./scene";
import type { XY } from "./types";

export interface ProfileSample { d: number; x: number; y: number; z: number }

export interface SectionProfile {
  id: string;
  name: string;
  a: XY;
  b: XY;
  length: number;
  exaggeration: number;
  samples: ProfileSample[];
  minZ: number;
  maxZ: number;
  /** buildings cut by the section plane */
  /** `raised`: the piece does not reach the ground (a bridge, a platform on legs) */
  cuts: { d0: number; d1: number; base: number; top: number; name?: string; raised?: boolean }[];
  /** buildings behind the plane (within depth), drawn in elevation; farthest first */
  behind: { d0: number; d1: number; base: number; top: number; depth: number }[];
  trees: { d: number; z: number; height: number; depth: number }[];
  /** `z`: the deck elevation for a road or railway on a bridge (otherwise it is on the ground) */
  crossings: { d: number; kind: "road" | "railway" | "waterway"; cls: string; name?: string; z?: number }[];
  water: { d0: number; d1: number; z: number }[];
  vegetation: { d0: number; d1: number; cls: string }[];
}

export interface SectionSpec { id: string; name: string; a: XY; b: XY; depth: number; side: "left" | "right"; exaggeration: number }

/** Parameters t (0..1 along a→b) where segment a–b crosses segment p–q. */
function crossT(a: XY, b: XY, p: XY, q: XY): number | null {
  const rx = b[0] - a[0], ry = b[1] - a[1], sx = q[0] - p[0], sy = q[1] - p[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((p[0] - a[0]) * sy - (p[1] - a[1]) * sx) / den;
  const u = ((p[0] - a[0]) * ry - (p[1] - a[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/** Intervals [t0, t1] of a→b that lie inside the polygon. */
export function insideIntervals(a: XY, b: XY, rings: XY[][]): [number, number][] {
  const ts = [0, 1];
  for (const r of rings) for (let i = 0; i < r.length; i++) {
    const t = crossT(a, b, r[i], r[(i + 1) % r.length]);
    if (t !== null) ts.push(t);
  }
  ts.sort((x, y) => x - y);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < ts.length; i++) {
    const t0 = ts[i], t1 = ts[i + 1];
    if (t1 - t0 < 1e-9) continue;
    const m = (t0 + t1) / 2;
    if (pointInPolygon(a[0] + m * (b[0] - a[0]), a[1] + m * (b[1] - a[1]), rings)) {
      const last = out[out.length - 1];
      if (last && Math.abs(last[1] - t0) < 1e-9) last[1] = t1; else out.push([t0, t1]);
    }
  }
  return out;
}

export function computeSection(spec: SectionSpec, scene: Scene, heightAt: (x: number, y: number) => number): SectionProfile {
  const { a, b } = spec;
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux = (b[0] - a[0]) / (L || 1), uy = (b[1] - a[1]) / (L || 1);
  // left normal of a→b; the viewer looks towards `side`
  const nx = -uy, ny = ux;
  const sideSign = spec.side === "left" ? 1 : -1;
  const step = Math.max(0.25, Math.min(scene.demResolution / 2, L / 2000));
  const n = Math.max(2, Math.ceil(L / step));
  const samples: ProfileSample[] = [];
  let minZ = Infinity, maxZ = -Infinity;
  for (let k = 0; k <= n; k++) {
    const d = (L * k) / n, x = a[0] + ux * d, y = a[1] + uy * d, z = heightAt(x, y);
    samples.push({ d, x, y, z });
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const uv = (p: XY) => ({ u: (p[0] - a[0]) * ux + (p[1] - a[1]) * uy, v: ((p[0] - a[0]) * nx + (p[1] - a[1]) * ny) * sideSign });

  const cuts: SectionProfile["cuts"] = [];
  const behind: SectionProfile["behind"] = [];
  for (const bl of scene.solids) {
    const iv = insideIntervals(a, b, bl.rings);
    if (iv.length) {
      for (const [t0, t1] of iv) cuts.push({ d0: t0 * L, d1: t1 * L, base: bl.base, top: bl.base + bl.height, name: bl.name, ...(bl.minHeight > 0 ? { raised: true } : {}) });
      maxZ = Math.max(maxZ, bl.base + bl.height);
      continue;
    }
    if (spec.depth <= 0) continue;
    let u0 = Infinity, u1 = -Infinity, vmin = Infinity, vmax = -Infinity;
    for (const p of bl.rings[0]) { const q = uv(p); u0 = Math.min(u0, q.u); u1 = Math.max(u1, q.u); vmin = Math.min(vmin, q.v); vmax = Math.max(vmax, q.v); }
    if (vmax <= 0 || vmin > spec.depth || u1 < 0 || u0 > L) continue;
    behind.push({ d0: Math.max(0, u0), d1: Math.min(L, u1), base: bl.base, top: bl.base + bl.height, depth: Math.max(0, vmin) });
    maxZ = Math.max(maxZ, bl.base + bl.height);
  }
  behind.sort((p, q) => q.depth - p.depth);

  // bridge decks cut by the plane, at their own height
  for (const br of scene.bridges) {
    const hw = br.width / 2;
    const ivs: { d0: number; d1: number; z: number }[] = [];
    for (let i = 0; i + 1 < br.pts.length; i++) {
      const p = br.pts[i], q = br.pts[i + 1];
      const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
      if (l < 1e-6) continue;
      const ox = (-dy / l) * hw, oy = (dx / l) * hw;
      const quad: XY[] = [[p[0] + ox, p[1] + oy], [q[0] + ox, q[1] + oy], [q[0] - ox, q[1] - oy], [p[0] - ox, p[1] - oy]];
      for (const [t0, t1] of insideIntervals(a, b, [quad])) {
        const m = (t0 + t1) / 2, mx = a[0] + (b[0] - a[0]) * m, my = a[1] + (b[1] - a[1]) * m;
        const u = Math.max(0, Math.min(1, ((mx - p[0]) * dx + (my - p[1]) * dy) / (l * l)));
        ivs.push({ d0: t0 * L, d1: t1 * L, z: p[2] + (q[2] - p[2]) * u });
      }
    }
    ivs.sort((p, q) => p.d0 - q.d0);
    // neighbouring segments overlap at their joints: merge pieces at (nearly) the same height
    const merged: typeof ivs = [];
    for (const iv of ivs) {
      const last = merged[merged.length - 1];
      if (last && iv.d0 <= last.d1 + 0.01 && Math.abs(iv.z - last.z) < 0.3) { last.d1 = Math.max(last.d1, iv.d1); last.z = Math.max(last.z, iv.z); }
      else merged.push({ ...iv });
    }
    for (const iv of merged) {
      cuts.push({ d0: iv.d0, d1: iv.d1, base: iv.z - br.thickness, top: iv.z, name: br.name, raised: true });
      maxZ = Math.max(maxZ, iv.z);
    }
  }

  const trees: SectionProfile["trees"] = [];
  for (const t of [...scene.trees, ...scene.standTrees]) {
    const q = uv([t.x, t.y]);
    if (q.u < 0 || q.u > L) continue;
    if (Math.abs(q.v) <= 3 || (q.v > 0 && q.v <= spec.depth)) {
      trees.push({ d: q.u, z: t.z, height: t.height, depth: Math.max(0, q.v) });
      maxZ = Math.max(maxZ, t.z + t.height);
    }
  }
  trees.sort((p, q) => q.depth - p.depth);

  const crossings: SectionProfile["crossings"] = [];
  for (const ln of scene.lines) {
    for (let i = 0; i + 1 < ln.pts.length; i++) {
      const t = crossT(a, b, ln.pts[i], ln.pts[i + 1]);
      if (t === null) continue;
      const z = ln.bridge ? deckHeightAt(scene, ln.id, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) : undefined;
      crossings.push({ d: t * L, kind: ln.kind, cls: ln.cls, name: ln.name, ...(z !== undefined ? { z } : {}) });
    }
  }
  crossings.sort((p, q) => p.d - q.d);

  const water: SectionProfile["water"] = [];
  const vegetation: SectionProfile["vegetation"] = [];
  for (const ar of scene.areas) {
    for (const [t0, t1] of insideIntervals(a, b, ar.rings)) {
      if (ar.kind === "water") {
        // water surface: the lowest ground along the interval
        let z = Infinity;
        for (const s of samples) if (s.d >= t0 * L && s.d <= t1 * L) z = Math.min(z, s.z);
        if (!Number.isFinite(z)) z = heightAt(a[0] + ux * ((t0 + t1) / 2) * L, a[1] + uy * ((t0 + t1) / 2) * L);
        water.push({ d0: t0 * L, d1: t1 * L, z });
      } else vegetation.push({ d0: t0 * L, d1: t1 * L, cls: ar.cls });
    }
  }
  return { id: spec.id, name: spec.name, a, b, length: L, exaggeration: spec.exaggeration, samples, minZ, maxZ, cuts, behind, trees, crossings, water, vegetation };
}

/** Deck top of the bridge `id` nearest to (x, y), if any. */
function deckHeightAt(scene: Scene, id: string, x: number, y: number): number | undefined {
  let best = Infinity, z: number | undefined;
  for (const br of scene.bridges) {
    if (br.id !== id) continue;
    for (let i = 0; i + 1 < br.pts.length; i++) {
      const p = br.pts[i], q = br.pts[i + 1];
      const dx = q[0] - p[0], dy = q[1] - p[1], l2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / l2));
      const d = Math.hypot(p[0] + dx * u - x, p[1] + dy * u - y);
      if (d < best) { best = d; z = p[2] + (q[2] - p[2]) * u; }
    }
  }
  return best < 5 ? z : undefined;
}

/** Elevation of the drawing's datum line: a round number a little below the lowest point. */
export function sectionDatum(p: SectionProfile): number {
  const relief = Math.max(1, p.maxZ - p.minZ);
  const step = relief > 200 ? 50 : relief > 50 ? 10 : relief > 10 ? 5 : 1;
  return Math.floor((p.minZ - relief * 0.1) / step) * step;
}

/** Height in drawing units for an elevation, with vertical exaggeration around the datum. */
export function sectionY(p: SectionProfile, datum: number, z: number): number {
  return datum + (z - datum) * p.exaggeration;
}

/** CSV with one row per profile sample. */
export function sectionCsv(p: SectionProfile, toOut: (x: number, y: number) => XY, toLngLat: (x: number, y: number) => [number, number]): string {
  const rows = ["distance_m,elevation_m,x,y,longitude,latitude"];
  for (const s of p.samples) {
    const [X, Y] = toOut(s.x, s.y);
    const [lng, lat] = toLngLat(s.x, s.y);
    rows.push([s.d.toFixed(2), s.z.toFixed(2), X.toFixed(3), Y.toFixed(3), lng.toFixed(7), lat.toFixed(7)].join(","));
  }
  return rows.join("\n") + "\n";
}
