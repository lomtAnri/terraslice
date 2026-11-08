import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import polygonClipping, { type Polygon as PcPolygon } from "polygon-clipping";
import { clipPolyline } from "./contours";
import { clipRing, ringArea } from "./clip";
import type { Bounds, FeatureKind, LngLat, OsmFeature, XY } from "./types";

/**
 * Fallback source for map layers: OpenMapTiles-schema vector tiles (e.g. OpenFreeMap) at zoom 14.
 * Features are clipped to their own tile, buildings split by tile edges are merged back together,
 * and line pieces that meet at tile edges are joined.
 */

export const MVT_ZOOM = 14;

interface Piece { kind: FeatureKind; cls: string; height?: number; minHeight?: number; outline?: boolean; bridge?: boolean; tunnel?: boolean; layer?: number; oneway?: boolean; tile: string }
interface PolyPiece extends Piece { rings: XY[][] }
interface LinePiece extends Piece { pts: XY[] }

export interface MvtCollector { extent: number; polys: PolyPiece[]; lines: LinePiece[] }

export function newCollector(): MvtCollector {
  return { extent: 4096, polys: [], lines: [] };
}

function classify(layer: string, p: Record<string, unknown>, geomType: number): { kind: FeatureKind; cls: string } | null {
  const cls = String(p.class ?? "");
  const sub = p.subclass ? String(p.subclass) : "";
  if (layer === "building" && geomType === 3) return { kind: "building", cls: "yes" };
  if (layer === "transportation" && geomType === 2) {
    if (cls.endsWith("_construction") || cls === "ferry" || cls === "aerialway") return null;
    if (cls === "rail") return { kind: "railway", cls: sub || "rail" };
    if (cls === "transit") return { kind: "railway", cls: sub || "light_rail" };
    if (cls === "minor") return { kind: "road", cls: "residential" };
    if (cls === "path") return { kind: "road", cls: sub || "path" };
    if (["motorway", "trunk", "primary", "secondary", "tertiary", "service", "track", "busway", "raceway"].includes(cls)) return { kind: "road", cls: p.ramp ? `${cls}_link` : cls };
    return null;
  }
  if (layer === "waterway" && geomType === 2 && ["river", "stream", "canal", "drain", "ditch"].includes(cls)) return { kind: "waterway", cls };
  if (layer === "water" && geomType === 3) return { kind: "water", cls: cls || "water" };
  if (layer === "landcover" && geomType === 3) {
    if (cls === "wood") return { kind: "vegetation", cls: "forest" };
    if (cls === "grass") return { kind: "vegetation", cls: sub || "grass" };
    return null;
  }
  if (layer === "park" && geomType === 3 && cls === "park") return { kind: "vegetation", cls: "park" };
  if (layer === "landuse" && geomType === 3 && cls && !["suburb", "quarter", "neighbourhood"].includes(cls)) return { kind: "landuse", cls };
  return null;
}

/** Decode one tile into the collector, in global tile-unit coordinates at zoom 14. */
export function decodeTile(c: MvtCollector, buf: ArrayBuffer | Uint8Array, tx: number, ty: number): number {
  const vt = new VectorTile(new PbfReader(buf instanceof Uint8Array ? buf : new Uint8Array(buf)));
  let n = 0;
  for (const name of ["building", "transportation", "waterway", "water", "landcover", "park", "landuse"]) {
    const layer = vt.layers[name];
    if (!layer) continue;
    const E = layer.extent;
    c.extent = E;
    const bounds: Bounds = { minX: tx * E, minY: ty * E, maxX: (tx + 1) * E, maxY: (ty + 1) * E };
    const tile = `${tx}/${ty}`;
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i);
      const k = classify(name, f.properties as Record<string, unknown>, f.type);
      if (!k) continue;
      const geom = f.loadGeometry().map((ring) => ring.map((p) => [tx * E + p.x, ty * E + p.y] as XY));
      const base: Piece = { ...k, tile };
      if (k.kind === "building") {
        const h = Number(f.properties.render_height), mh = Number(f.properties.render_min_height);
        // OpenMapTiles uses 5 m for buildings without height or levels: let the user's default apply instead
        if (Number.isFinite(h) && h > 0 && h !== 5) base.height = h;
        if (Number.isFinite(mh) && mh > 0) base.minHeight = mh;
        // OpenMapTiles marks outlines of buildings that are modelled with parts
        const hide = f.properties.hide_3d;
        if (hide === true || hide === "true" || hide === 1) base.outline = true;
      }
      if (k.kind === "road" || k.kind === "railway") {
        const brunnel = f.properties.brunnel;
        if (brunnel === "bridge") base.bridge = true;
        else if (brunnel === "tunnel") base.tunnel = true;
        const ly = Number(f.properties.layer);
        if (Number.isFinite(ly) && Math.round(ly) !== 0 && Math.abs(ly) <= 10) base.layer = Math.round(ly);
        const ow = Number(f.properties.oneway);
        if (ow === 1 || ow === -1) base.oneway = true;
      }
      if (f.type === 2) {
        for (const line of geom) for (const piece of clipPolyline(line, bounds)) { c.lines.push({ ...base, pts: piece }); n++; }
      } else if (f.type === 3) {
        let cur: XY[][] | null = null;
        const flush = () => { if (cur && cur.length) { c.polys.push({ ...base, rings: cur }); n++; } };
        for (const ring of geom) {
          const r = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
          const a = ringArea(r);
          if (a > 0) { flush(); const cr = clipRing(r, bounds); cur = cr.length >= 3 ? [cr] : null; }
          else if (cur) { const cr = clipRing(r, bounds); if (cr.length >= 3) cur.push(cr); }
        }
        flush();
      }
    }
  }
  return n;
}

/** Edges of a ring that lie on a tile boundary line: "v:x" or "h:y" → [from, to]. */
function boundaryEdges(rings: XY[][], E: number): { key: string; a: number; b: number }[] {
  const out: { key: string; a: number; b: number }[] = [];
  const r = rings[0];
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length];
    if (p[0] === q[0] && p[0] % E === 0) out.push({ key: `v:${p[0]}`, a: Math.min(p[1], q[1]), b: Math.max(p[1], q[1]) });
    else if (p[1] === q[1] && p[1] % E === 0) out.push({ key: `h:${p[1]}`, a: Math.min(p[0], q[0]), b: Math.max(p[0], q[0]) });
  }
  return out;
}

function mergeBuildings(polys: PolyPiece[], E: number): PolyPiece[] {
  const parent = polys.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const byLine = new Map<string, { idx: number; a: number; b: number; tile: string }[]>();
  polys.forEach((p, idx) => {
    if (p.kind === "building") for (const e of boundaryEdges(p.rings, E)) {
      const list = byLine.get(e.key) ?? [];
      list.push({ idx, a: e.a, b: e.b, tile: p.tile });
      byLine.set(e.key, list);
    }
  });
  for (const list of byLine.values()) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const u = list[i], v = list[j];
      if (u.tile === v.tile || !!polys[u.idx].outline !== !!polys[v.idx].outline) continue;
      if (Math.min(u.b, v.b) - Math.max(u.a, v.a) > 0.5) parent[find(u.idx)] = find(v.idx);
    }
  }
  const groups = new Map<number, number[]>();
  polys.forEach((_, i) => { const r = find(i); const g = groups.get(r) ?? []; g.push(i); groups.set(r, g); });
  const out: PolyPiece[] = [];
  for (const g of groups.values()) {
    if (g.length === 1) { out.push(polys[g[0]]); continue; }
    const geoms = g.map((i) => polys[i].rings.map((r) => [...r, r[0]]) as PcPolygon);
    try {
      const merged = polygonClipping.union(geoms[0], ...geoms.slice(1));
      for (const poly of merged) out.push({ ...polys[g[0]], rings: poly.map((r) => r.slice(0, -1) as XY[]) });
    } catch {
      for (const i of g) out.push(polys[i]);
    }
  }
  return out;
}

function joinLines(lines: LinePiece[], tol = 1.5): LinePiece[] {
  const live = lines.map((l) => ({ ...l, pts: [...l.pts] }));
  const alive = new Array(live.length).fill(true);
  const key = (p: XY) => `${Math.round(p[0])},${Math.round(p[1])}`;
  const index = new Map<string, number[]>();
  const addIdx = (i: number) => { for (const p of [live[i].pts[0], live[i].pts[live[i].pts.length - 1]]) { const k = key(p); const a = index.get(k) ?? []; a.push(i); index.set(k, a); } };
  live.forEach((_, i) => addIdx(i));
  const near = (p: XY, self: number): number => {
    const rx = Math.round(p[0]), ry = Math.round(p[1]);
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
      for (const j of index.get(`${rx + dx},${ry + dy}`) ?? []) {
        if (j === self || !alive[j] || live[j].kind !== live[self].kind || live[j].cls !== live[self].cls || live[j].tile === live[self].tile) continue;
        if (!!live[j].bridge !== !!live[self].bridge || !!live[j].tunnel !== !!live[self].tunnel) continue;
        const a = live[j].pts[0], b = live[j].pts[live[j].pts.length - 1];
        if (Math.hypot(a[0] - p[0], a[1] - p[1]) <= tol || Math.hypot(b[0] - p[0], b[1] - p[1]) <= tol) return j;
      }
    }
    return -1;
  };
  for (let i = 0; i < live.length; i++) {
    if (!alive[i]) continue;
    for (let guard = 0; guard < 64; guard++) {
      const tail = live[i].pts[live[i].pts.length - 1];
      const j = near(tail, i);
      if (j < 0) break;
      const o = live[j].pts;
      const fromHead = Math.hypot(o[0][0] - tail[0], o[0][1] - tail[1]) <= tol;
      live[i].pts = live[i].pts.concat((fromHead ? o : [...o].reverse()).slice(1));
      live[i].tile = live[j].tile;
      alive[j] = false;
      addIdx(i);
    }
  }
  return live.filter((_, i) => alive[i]);
}

/** Finish decoding: merge split features and convert to lon/lat features. */
export function finishMvt(c: MvtCollector): OsmFeature[] {
  const E = c.extent;
  const world = Math.pow(2, MVT_ZOOM) * E;
  const ll = ([x, y]: XY): LngLat => {
    const lng = (x / world) * 360 - 180;
    const n = Math.PI - (2 * Math.PI * y) / world;
    return [Math.round(lng * 1e7) / 1e7, Math.round(((180 / Math.PI) * Math.atan(Math.sinh(n))) * 1e7) / 1e7];
  };
  const out: OsmFeature[] = [];
  let id = 0;
  for (const p of mergeBuildings(c.polys, E)) {
    const rings = p.rings.map((r) => r.map(ll));
    out.push({ id: `t${++id}`, kind: p.kind, cls: p.cls, ...(p.height ? { height: p.height } : {}), ...(p.minHeight ? { minHeight: p.minHeight } : {}), ...(p.outline ? { outline: true } : {}), geom: { type: "Polygon", coordinates: rings } });
  }
  for (const l of joinLines(c.lines)) {
    out.push({
      id: `t${++id}`, kind: l.kind, cls: l.cls,
      ...(l.bridge ? { bridge: true } : {}), ...(l.tunnel ? { tunnel: true } : {}), ...(l.layer ? { layer: l.layer } : {}), ...(l.oneway ? { oneway: true } : {}),
      geom: { type: "LineString", coordinates: l.pts.map(ll) },
    });
  }
  return out;
}

/** z14 tiles covering a lon/lat bbox. */
export function mvtTiles(bbox: [number, number, number, number]): { x: number; y: number }[] {
  const n = Math.pow(2, MVT_ZOOM);
  const tx = (lng: number) => Math.floor(((lng + 180) / 360) * n);
  const ty = (lat: number) => {
    const s = Math.sin((lat * Math.PI) / 180);
    return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n);
  };
  const out: { x: number; y: number }[] = [];
  for (let y = ty(bbox[3]); y <= ty(bbox[1]); y++) for (let x = tx(bbox[0]); x <= tx(bbox[2]); x++) out.push({ x, y });
  return out;
}
