import { pointInPolygon } from "./clip";
import { polylineLength } from "./contours";
import type { DeckPier } from "./mesh";
import type { Bounds, XY, XYZ } from "./types";

/**
 * Bridges as 3D decks. OpenStreetMap maps a bridge as the stretch of road or railway that is on
 * it (bridge=yes), so the deck runs between the two places where that stretch meets the ground.
 * The deck is level with the ground at those ends and straight in between, raised where it has to
 * clear a road or railway underneath. Bridges split into several ways are joined first, so a
 * deck never drops to the valley floor where a way ends in mid-air.
 */
export interface SceneBridge {
  id: string;
  kind: "road" | "railway";
  cls: string;
  name?: string;
  /** deck centre line inside the area: x, y and the deck's top elevation (true metres) */
  pts: XYZ[];
  /** terrain elevation under each point */
  ground: number[];
  /** distance of each point along the line, metres */
  s: number[];
  width: number;
  thickness: number;
  /** supports under the deck where it is well above the ground */
  piers: { x: number; y: number; s: number; ground: number }[];
}

export interface BridgeSource {
  id: string;
  kind: "road" | "railway";
  cls: string;
  name?: string;
  layer?: number;
  width?: number;
  lanes?: number;
  oneway?: boolean;
  /** OSM bridge:structure */
  structure?: string;
  /** the whole way in local metres (not clipped to the area) */
  pts: XY[];
}

/** Deck width (m) by road class, when the way has no width tag. */
export const BRIDGE_WIDTH: Record<string, number> = {
  motorway: 24, trunk: 18, primary: 12, secondary: 10, tertiary: 8.5,
  motorway_link: 8, trunk_link: 8, primary_link: 7.5, secondary_link: 7, tertiary_link: 7,
  residential: 7, unclassified: 7, living_street: 6, service: 5, road: 6, busway: 7,
  track: 4, pedestrian: 5, footway: 3, path: 3, cycleway: 3.5, bridleway: 3, steps: 3,
};
const FOOT = new Set(["footway", "path", "cycleway", "bridleway", "steps", "pedestrian", "corridor"]);
const MAJOR = new Set(["motorway", "trunk", "primary", "motorway_link", "trunk_link", "primary_link"]);

/** Spans that need no supports in the water: the towers are mapped as buildings of their own. */
const LONG_SPAN = new Set(["suspension", "cable-stayed", "arch", "tied-arch", "cantilever", "truss"]);

export function bridgeWidth(b: Pick<BridgeSource, "kind" | "cls" | "width" | "lanes" | "oneway">): number {
  if (b.width) return b.width;
  if (b.kind === "railway") return b.cls === "narrow_gauge" || b.cls === "funicular" ? 4.5 : 6.5;
  if (FOOT.has(b.cls)) return BRIDGE_WIDTH[b.cls] ?? 3;
  // lanes of 3.25 m plus shoulders; one carriageway of a dual road is about half a road
  if (b.lanes) return Math.max(4, b.lanes * 3.25 + (b.oneway ? 1 : 2));
  const w = BRIDGE_WIDTH[b.cls] ?? 6;
  return b.oneway ? Math.max(4, Math.round(w * 0.55 * 10) / 10) : w;
}

/** How a deck is dressed: railings and slim posts for footbridges, parapets and columns for roads and railways. */
export type BridgeStyle = "road" | "rail" | "foot";
export function bridgeStyle(b: Pick<SceneBridge, "kind" | "cls">): BridgeStyle {
  return b.kind === "railway" ? "rail" : FOOT.has(b.cls) || b.cls === "track" ? "foot" : "road";
}

export function deckThickness(b: Pick<BridgeSource, "kind" | "cls">): number {
  if (b.kind === "railway") return 1.8;
  if (MAJOR.has(b.cls)) return 1.6;
  if (FOOT.has(b.cls)) return 0.6;
  if (b.cls === "track") return 0.8;
  return 1.2;
}

/** Clearance (m) kept over roads and railways crossed underneath, per level. */
export const BRIDGE_CLEARANCE = 5.5;
/** Distance (m) over which a deck rises from its ends to the full clearance. */
const RAMP = 40;
/** The deck never dips closer than this to the terrain (m). */
const MIN_ABOVE = 0.2;
/** Piers stand where the underside is more than this above the terrain (m). */
const PIER_MIN_HEIGHT = 2.5;

const key = (p: XY) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;

/** Insert points so that no segment is longer than `step`; original vertices are kept. */
function densify(pts: XY[], step: number): XY[] {
  const out: XY[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
  }
  return out;
}

/** Parameter along p→q where it crosses segment a→b, or null. */
function segCross(p: XY, q: XY, a: XY, b: XY): number | null {
  const rx = q[0] - p[0], ry = q[1] - p[1], sx = b[0] - a[0], sy = b[1] - a[1];
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((a[0] - p[0]) * sy - (a[1] - p[1]) * sx) / den;
  const u = ((a[0] - p[0]) * ry - (a[1] - p[1]) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

function boxOf(pts: XY[]): Bounds {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const [x, y] of pts) { b.minX = Math.min(b.minX, x); b.minY = Math.min(b.minY, y); b.maxX = Math.max(b.maxX, x); b.maxY = Math.max(b.maxY, y); }
  return b;
}
const overlap = (a: Bounds, b: Bounds) => a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;

/** Deck top elevation at distance `s` along a bridge (linear between points). */
export function deckAt(br: Pick<SceneBridge, "pts" | "s">, s: number): number {
  const S = br.s;
  if (s <= S[0]) return br.pts[0][2];
  for (let i = 1; i < S.length; i++) {
    if (s <= S[i]) { const t = (s - S[i - 1]) / Math.max(1e-9, S[i] - S[i - 1]); return br.pts[i - 1][2] + (br.pts[i][2] - br.pts[i - 1][2]) * t; }
  }
  return br.pts[br.pts.length - 1][2];
}

export function buildBridges(inp: {
  bridges: BridgeSource[];
  /** every other road and railway (local metres, unclipped): where they touch a bridge end, it is on the ground */
  others: { kind: "road" | "railway"; pts: XY[] }[];
  /** water polygons (local metres): long spans need no piers there, others fewer */
  water?: XY[][][];
  bounds: Bounds;
  heightAt: (x: number, y: number) => number;
  /** where the elevation model has data; an end beyond it takes its height from the rest of the bridge */
  covered?: (x: number, y: number) => boolean;
}): SceneBridge[] {
  const { bounds: B, heightAt } = inp;
  const pieces = inp.bridges
    .filter((x) => x.pts.length >= 2)
    .map((x) => ({ ...x, len: polylineLength(x.pts), ka: key(x.pts[0]), kb: key(x.pts[x.pts.length - 1]) }))
    .filter((x) => x.len > 1 && x.ka !== x.kb);
  if (!pieces.length) return [];

  // the graph of bridge ends
  interface Node { p: XY; pieces: number[]; ground: boolean; z: number; dg: number; comp: number }
  const nodes = new Map<string, Node>();
  const node = (k: string, p: XY, i: number) => {
    let n = nodes.get(k);
    if (!n) { n = { p, pieces: [], ground: false, z: 0, dg: Infinity, comp: -1 }; nodes.set(k, n); }
    n.pieces.push(i);
  };
  pieces.forEach((pc, i) => { node(pc.ka, pc.pts[0], i); node(pc.kb, pc.pts[pc.pts.length - 1], i); });
  for (const o of inp.others) for (const p of o.pts) { const n = nodes.get(key(p)); if (n) n.ground = true; }
  for (const n of nodes.values()) {
    if (n.pieces.length === 1) n.ground = true; // a loose end: the bridge's abutment
    if (inp.covered && !inp.covered(n.p[0], n.p[1])) n.ground = false; // no terrain known there
    n.z = heightAt(n.p[0], n.p[1]);
  }
  const other = (i: number, n: Node) => nodes.get(nodes.get(pieces[i].ka) === n ? pieces[i].kb : pieces[i].ka)!;

  // connected groups of pieces; a group with no end on the ground floats a little above its terrain
  const groups: Node[][] = [];
  for (const n of nodes.values()) {
    if (n.comp >= 0) continue;
    const g: Node[] = [];
    const stack = [n];
    n.comp = groups.length;
    while (stack.length) {
      const c = stack.pop()!;
      g.push(c);
      for (const i of c.pieces) { const o = other(i, c); if (o.comp < 0) { o.comp = groups.length; stack.push(o); } }
    }
    groups.push(g);
  }
  for (const g of groups) if (!g.some((n) => n.ground)) { const top = Math.max(...g.map((n) => n.z)) + BRIDGE_CLEARANCE; for (const n of g) { n.z = top; n.ground = true; } }

  // ends in mid-air: straight lines between the ends on the ground (harmonic interpolation by length)
  const floating = [...nodes.values()].filter((n) => !n.ground);
  for (let it = 0; it < 400 && floating.length; it++) {
    let change = 0;
    for (const n of floating) {
      let w = 0, z = 0;
      for (const i of n.pieces) { const k = 1 / Math.max(1, pieces[i].len); w += k; z += k * other(i, n).z; }
      const nz = z / w;
      change = Math.max(change, Math.abs(nz - n.z));
      n.z = nz;
    }
    if (change < 0.005) break;
  }
  // distance from the nearest end on the ground, for the ramps up to the clearance
  for (const n of nodes.values()) n.dg = n.ground ? 0 : Infinity;
  for (let it = 0, changed = true; changed && it < nodes.size + 1; it++) {
    changed = false;
    pieces.forEach((pc) => {
      const a = nodes.get(pc.ka)!, b = nodes.get(pc.kb)!;
      if (a.dg + pc.len < b.dg - 1e-9) { b.dg = a.dg + pc.len; changed = true; }
      if (b.dg + pc.len < a.dg - 1e-9) { a.dg = b.dg + pc.len; changed = true; }
    });
  }

  // clearance where a group passes over another road or railway
  const others = inp.others.map((o) => ({ pts: o.pts, box: boxOf(o.pts) }));
  const clearance = new Array<number>(groups.length).fill(0);
  pieces.forEach((pc) => {
    const box = boxOf(pc.pts);
    const tol = Math.min(0.45, 3 / pc.len);
    let crosses = false;
    const segLen: number[] = [];
    let acc = 0;
    for (let i = 1; i < pc.pts.length; i++) { segLen.push(acc); acc += Math.hypot(pc.pts[i][0] - pc.pts[i - 1][0], pc.pts[i][1] - pc.pts[i - 1][1]); }
    outer: for (const o of others) {
      if (!overlap(box, o.box)) continue;
      for (let i = 1; i < pc.pts.length; i++) {
        for (let j = 1; j < o.pts.length; j++) {
          const t = segCross(pc.pts[i - 1], pc.pts[i], o.pts[j - 1], o.pts[j]);
          if (t === null) continue;
          const segL = Math.hypot(pc.pts[i][0] - pc.pts[i - 1][0], pc.pts[i][1] - pc.pts[i - 1][1]);
          const u = (segLen[i - 1] + t * segL) / pc.len;
          if (u > tol && u < 1 - tol) { crosses = true; break outer; }
        }
      }
    }
    if (crosses) {
      const g = nodes.get(pc.ka)!.comp;
      clearance[g] = Math.max(clearance[g], BRIDGE_CLEARANCE * Math.min(3, Math.max(1, pc.layer ?? 1)));
    }
  });

  const water = (inp.water ?? []).map((rings) => ({ rings, box: boxOf(rings[0]) }));
  const inWater = (x: number, y: number) => water.some((w) => x >= w.box.minX && x <= w.box.maxX && y >= w.box.minY && y <= w.box.maxY && pointInPolygon(x, y, w.rings));

  // sample every piece along its line: terrain, and whether it is over water
  const prof = pieces.map((pc) => {
    const pts = densify(pc.pts, 6);
    const S: number[] = [0];
    for (let i = 1; i < pts.length; i++) S.push(S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const G = pts.map(([x, y]) => heightAt(x, y));
    const W = pts.map(([x, y]) => inWater(x, y));
    let wet = 0;
    for (let i = 1; i < pts.length; i++) if (W[i] && W[i - 1]) wet += S[i] - S[i - 1];
    return { pts, S, G, W, wet, L: S[S.length - 1] };
  });

  // navigation clearance: the longest stretch of water a group crosses end to end (summed along chains of ways)
  const wetSpan = new Array<number>(groups.length).fill(0);
  const waterLevel = new Array<number>(groups.length).fill(Infinity);
  pieces.forEach((pc, i) => {
    const g = nodes.get(pc.ka)!.comp;
    prof[i].W.forEach((w, k) => { if (w) waterLevel[g] = Math.min(waterLevel[g], prof[i].G[k]); });
  });
  groups.forEach((g, gi) => {
    let best = 0, steps = 0;
    const walk = (n: Node, seen: Set<number>, acc: number) => {
      best = Math.max(best, acc);
      if (++steps > 5000) return;
      for (const i of n.pieces) {
        if (seen.has(i)) continue;
        seen.add(i);
        walk(other(i, n), seen, acc + prof[i].wet);
        seen.delete(i);
      }
    };
    for (const n of g) if (n.ground || n.pieces.length === 1) walk(n, new Set(), 0);
    wetSpan[gi] = best;
  });
  // wide rivers are crossed high above the water (about 8 % of the span, up to 45 m), reached by gentle ramps
  const waterClear = wetSpan.map((w) => (w >= 60 ? Math.min(45, 0.08 * w) : 0));
  const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };

  const Zs = pieces.map((pc, idx) => {
    const a = nodes.get(pc.ka)!, b = nodes.get(pc.kb)!;
    const { S, G, L } = prof[idx];
    const clr = clearance[a.comp], wClr = waterClear[a.comp], wl = waterLevel[a.comp];
    const rampW = wClr / 0.06;
    return S.map((s, i) => {
      const lin = a.z + ((b.z - a.z) * s) / L;
      const d = Math.min(a.dg + s, b.dg + L - s);
      const taper = Number.isFinite(d) ? Math.min(1, d / RAMP) : 1;
      const overWater = wClr > 0 && Number.isFinite(wl) ? wl + wClr * (Number.isFinite(d) ? smooth(d / rampW) : 1) : -Infinity;
      return Math.max(lin, G[i] + clr * taper, overWater, G[i] + MIN_ABOVE);
    });
  });

  // decks that overlap another: the higher layer is carried above it (a promenade over a roadway),
  // the narrower of two on the same layer a hair higher so the surfaces do not flicker
  const shared = (p: (typeof pieces)[number], q: (typeof pieces)[number]) => p.ka === q.ka || p.ka === q.kb || p.kb === q.ka || p.kb === q.kb;
  const boxes = prof.map((pr, i) => { const bx = boxOf(pr.pts), w = bridgeWidth(pieces[i]); return { minX: bx.minX - w, minY: bx.minY - w, maxX: bx.maxX + w, maxY: bx.maxY + w }; });
  for (let pass = 0; pass < 2; pass++) {
    pieces.forEach((pa, ia) => {
      const wa = bridgeWidth(pa), la = pa.layer ?? 0;
      const a = nodes.get(pa.ka)!, b = nodes.get(pa.kb)!;
      pieces.forEach((pb, ib) => {
        if (ia === ib || shared(pa, pb) || !overlap(boxes[ia], boxes[ib])) return;
        const wb = bridgeWidth(pb), lb = pb.layer ?? 0;
        const lift = la > lb ? 5 : la === lb && (wa < wb || (wa === wb && pa.id > pb.id)) ? 0.15 : 0;
        if (!lift) return;
        const Q = prof[ib].pts, ZB = Zs[ib];
        prof[ia].pts.forEach(([x, y], i) => {
          let best = Infinity, zb = 0;
          for (let k = 1; k < Q.length; k++) {
            const dx = Q[k][0] - Q[k - 1][0], dy = Q[k][1] - Q[k - 1][1], l2 = dx * dx + dy * dy || 1;
            const u = Math.max(0, Math.min(1, ((x - Q[k - 1][0]) * dx + (y - Q[k - 1][1]) * dy) / l2));
            const dist = Math.hypot(Q[k - 1][0] + dx * u - x, Q[k - 1][1] + dy * u - y);
            if (dist < best) { best = dist; zb = ZB[k - 1] + (ZB[k] - ZB[k - 1]) * u; }
          }
          if (best >= (wa + wb) / 2 - 0.3) return;
          const s = prof[ia].S[i], d = Math.min(a.dg + s, b.dg + prof[ia].L - s);
          const taper = lift < 1 || !Number.isFinite(d) ? 1 : Math.min(1, d / RAMP);
          Zs[ia][i] = Math.max(Zs[ia][i], zb + lift * taper);
        });
      });
    });
  }

  const out: SceneBridge[] = [];
  pieces.forEach((pc, idx) => {
    const { pts, S, G, L } = prof[idx];
    const Z = Zs[idx];
    const thickness = deckThickness(pc);
    const width = bridgeWidth(pc);
    // evenly spaced piers wherever the deck is well above the ground
    let rise = 0;
    for (let i = 0; i < pts.length; i++) rise = Math.max(rise, Z[i] - G[i]);
    const spacing = rise > 40 ? 55 : FOOT.has(pc.cls) ? 25 : 32;
    const n = Math.max(0, Math.round(L / spacing) - 1);
    const full: SceneBridge = { id: pc.id, kind: pc.kind, cls: pc.cls, name: pc.name, pts: pts.map((p, i) => [p[0], p[1], Z[i]]), ground: G, s: S, width, thickness, piers: [] };
    const longSpan = !!pc.structure && LONG_SPAN.has(pc.structure);
    for (let k = 1; k <= n; k++) {
      const s = (k * L) / (n + 1);
      const at = pointAt(pts, S, s);
      const g = heightAt(at[0], at[1]);
      const under = deckAt(full, s) - thickness - g;
      // spans over water are longer: every other support there, none under suspension or arch spans
      // or decks carried high above the water (those are long-span bridges whatever their tags)
      if (inWater(at[0], at[1]) && (longSpan || under > 25 || (n > 1 && k % 2 === 1))) continue;
      if (under > PIER_MIN_HEIGHT) full.piers.push({ x: at[0], y: at[1], s, ground: g });
    }
    out.push(...clipBridge(full, B));
  });
  return out;
}

function pointAt(pts: XY[], S: number[], s: number): XY {
  for (let i = 1; i < pts.length; i++) {
    if (s <= S[i]) { const t = (s - S[i - 1]) / Math.max(1e-9, S[i] - S[i - 1]); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; }
  }
  return pts[pts.length - 1];
}

/** The parts of a bridge inside the bounds, with elevations and distances carried along. */
export function clipBridge(br: SceneBridge, b: Bounds): SceneBridge[] {
  const out: SceneBridge[] = [];
  let cur: { pts: XYZ[]; ground: number[]; s: number[] } | null = null;
  const lerp = (i: number, t: number) => {
    const p = br.pts[i], q = br.pts[i + 1];
    return {
      p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t] as XYZ,
      g: br.ground[i] + (br.ground[i + 1] - br.ground[i]) * t,
      s: br.s[i] + (br.s[i + 1] - br.s[i]) * t,
    };
  };
  const flush = () => { if (cur && cur.pts.length >= 2) out.push(finish(cur)); cur = null; };
  const finish = (c: { pts: XYZ[]; ground: number[]; s: number[] }): SceneBridge => {
    const s0 = c.s[0], s1 = c.s[c.s.length - 1];
    return {
      ...br, pts: c.pts, ground: c.ground, s: c.s,
      piers: br.piers.filter((p) => p.s > s0 && p.s < s1 && p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY),
    };
  };
  for (let i = 0; i + 1 < br.pts.length; i++) {
    const [x0, y0] = br.pts[i], [x1, y1] = br.pts[i + 1];
    const dx = x1 - x0, dy = y1 - y0;
    let t0 = 0, t1 = 1, visible = true;
    const P = [-dx, dx, -dy, dy], Q = [x0 - b.minX, b.maxX - x0, y0 - b.minY, b.maxY - y0];
    for (let k = 0; k < 4; k++) {
      if (P[k] === 0) { if (Q[k] < 0) { visible = false; break; } continue; }
      const r = Q[k] / P[k];
      if (P[k] < 0) { if (r > t1) { visible = false; break; } if (r > t0) t0 = r; }
      else { if (r < t0) { visible = false; break; } if (r < t1) t1 = r; }
    }
    if (!visible) { flush(); continue; }
    const A = lerp(i, t0), E = lerp(i, t1);
    if (!cur || t0 > 0) { flush(); cur = { pts: [A.p], ground: [A.g], s: [A.s] }; }
    const c = cur as { pts: XYZ[]; ground: number[]; s: number[] };
    c.pts.push(E.p); c.ground.push(E.g); c.s.push(E.s);
    if (t1 < 1) flush();
  }
  flush();
  return out;
}

/**
 * Final geometry of a bridge for drawing: `zTop(i)` gives the deck-top altitude at point i
 * (exaggerated, offset to a rendered terrain...) and `foot(pier)` the altitude a pier stands on.
 */
export function bridgeGeometry(
  br: Pick<SceneBridge, "pts" | "s" | "piers" | "thickness">,
  zTop: (i: number) => number,
  foot: (p: SceneBridge["piers"][number]) => number,
): { pts: XYZ[]; piers: DeckPier[] } {
  const pts = br.pts.map((p, i) => [p[0], p[1], zTop(i)] as XYZ);
  const piers: DeckPier[] = [];
  for (const p of br.piers) {
    let i = 1;
    while (i < br.s.length - 1 && br.s[i] < p.s) i++;
    const t = (p.s - br.s[i - 1]) / Math.max(1e-9, br.s[i] - br.s[i - 1]);
    const top = pts[i - 1][2] + (pts[i][2] - pts[i - 1][2]) * Math.max(0, Math.min(1, t)) - br.thickness;
    const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.hypot(dx, dy) || 1;
    piers.push({ x: p.x, y: p.y, dx: dx / l, dy: dy / l, top, bottom: foot(p) - 0.5 });
  }
  return { pts, piers };
}
