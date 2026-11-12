/**
 * Mapbox Vector Tile (MVT 2.1) encoding and decoding for Terraslice's own map data.
 *
 * Features are written WITHOUT clipping: a feature that touches a tile is stored whole in that
 * tile (coordinates may lie outside the tile's extent, which the format allows), so a reader that
 * loads several tiles keeps every feature once (by its OSM id) with its complete geometry, exactly
 * like an Overpass answer. The attributes are those of OsmFeature.
 */
import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader, PbfWriter } from "pbf";
import type { LngLat, OsmFeature, OsmGeometry } from "../geo/types";

/** Coordinates per tile side: at z14 a unit is about 0.1 m at Tbilisi's latitude. */
export const GEODATA_EXTENT = 16384;
export const GEODATA_LAYER = "osm";

type Value = string | number | boolean;
type Ring = [number, number][];

const lngToX = (lng: number) => (lng + 180) / 360;
function latToY(lat: number): number {
  const s = Math.sin((Math.max(-85.05112878, Math.min(85.05112878, lat)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
}
const xToLng = (x: number) => x * 360 - 180;
const yToLat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

function toTile(p: LngLat, z: number, tx: number, ty: number, extent: number): [number, number] {
  const n = 2 ** z;
  return [Math.round((lngToX(p[0]) * n - tx) * extent), Math.round((latToY(p[1]) * n - ty) * extent)];
}

/** Shoelace area in tile coordinates (y down): positive = exterior ring in MVT. */
function signedArea(r: Ring): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}

function dropClosing(r: Ring): Ring {
  const out: Ring = [];
  for (const p of r) if (!out.length || out[out.length - 1][0] !== p[0] || out[out.length - 1][1] !== p[1]) out.push(p);
  if (out.length > 1 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) out.pop();
  return out;
}

const zig = (n: number) => (n << 1) ^ (n >> 31);
const command = (id: number, count: number) => (count << 3) | (id & 7);

/** Geometry commands of one feature; null when nothing is left after rounding. */
function encodeGeometry(g: OsmGeometry, z: number, tx: number, ty: number, extent: number): { type: 1 | 2 | 3; cmds: number[] } | null {
  const cmds: number[] = [];
  let cx = 0, cy = 0;
  const moveTo = (p: [number, number]) => { cmds.push(command(1, 1), zig(p[0] - cx), zig(p[1] - cy)); cx = p[0]; cy = p[1]; };
  const lineTo = (pts: [number, number][]) => {
    if (!pts.length) return;
    cmds.push(command(2, pts.length));
    for (const p of pts) { cmds.push(zig(p[0] - cx), zig(p[1] - cy)); cx = p[0]; cy = p[1]; }
  };
  const t = (p: LngLat) => toTile(p, z, tx, ty, extent);
  if (g.type === "Point") { moveTo(t(g.coordinates)); return { type: 1, cmds }; }
  if (g.type === "LineString") {
    const pts = dropClosing(g.coordinates.map(t) as Ring);
    // a closed line keeps its last point (dropClosing removed it)
    const closed = g.coordinates.length > 2 && g.coordinates[0][0] === g.coordinates[g.coordinates.length - 1][0] && g.coordinates[0][1] === g.coordinates[g.coordinates.length - 1][1];
    if (closed && pts.length) pts.push(pts[0]);
    if (pts.length < 2) return null;
    moveTo(pts[0]); lineTo(pts.slice(1));
    return { type: 2, cmds };
  }
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  let any = false;
  for (const poly of polys) {
    poly.forEach((ring, i) => {
      let r = dropClosing(ring.map(t) as Ring);
      if (r.length < 3) return;
      const a = signedArea(r);
      if (a === 0) return;
      if ((i === 0) !== (a > 0)) r = r.reverse();
      moveTo(r[0]); lineTo(r.slice(1)); cmds.push(command(7, 1));
      any = true;
    });
  }
  return any ? { type: 3, cmds } : null;
}

/** Attributes stored per feature (everything of OsmFeature but its geometry). */
export function featureProps(f: OsmFeature): Record<string, Value> {
  const out: Record<string, Value> = {};
  for (const [k, v] of Object.entries(f)) {
    if (k === "geom" || v === undefined || v === null) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = v;
  }
  return out;
}

/** One tile with a single layer of whole (unclipped) features. */
export function encodeTile(features: OsmFeature[], z: number, tx: number, ty: number, extent = GEODATA_EXTENT): Uint8Array {
  const keys: string[] = [], values: Value[] = [];
  const keyIdx = new Map<string, number>(), valIdx = new Map<string, number>();
  const enc: { type: number; cmds: number[]; tags: number[] }[] = [];
  for (const f of features) {
    const g = encodeGeometry(f.geom, z, tx, ty, extent);
    if (!g) continue;
    const tags: number[] = [];
    for (const [k, v] of Object.entries(featureProps(f))) {
      let ki = keyIdx.get(k);
      if (ki === undefined) { ki = keys.push(k) - 1; keyIdx.set(k, ki); }
      const vk = `${typeof v}:${v}`;
      let vi = valIdx.get(vk);
      if (vi === undefined) { vi = values.push(v) - 1; valIdx.set(vk, vi); }
      tags.push(ki, vi);
    }
    enc.push({ type: g.type, cmds: g.cmds, tags });
  }
  const pbf = new PbfWriter();
  pbf.writeMessage(3, (_: unknown, p: PbfWriter) => {
    p.writeVarintField(15, 2);
    p.writeStringField(1, GEODATA_LAYER);
    for (const f of enc) {
      p.writeMessage(2, (__: unknown, q: PbfWriter) => {
        q.writePackedVarint(2, f.tags);
        q.writeVarintField(3, f.type);
        q.writePackedVarint(4, f.cmds);
      }, null);
    }
    for (const k of keys) p.writeStringField(3, k);
    for (const v of values) {
      p.writeMessage(4, (__: unknown, q: PbfWriter) => {
        if (typeof v === "string") q.writeStringField(1, v);
        else if (typeof v === "boolean") q.writeBooleanField(7, v);
        else if (Number.isInteger(v) && v < 0) q.writeSVarintField(6, v);
        else if (Number.isInteger(v)) q.writeVarintField(5, v);
        else q.writeDoubleField(3, v);
      }, null);
    }
    p.writeVarintField(5, extent);
  }, null);
  return pbf.finish();
}

const KINDS = new Set(["building", "road", "railway", "waterway", "water", "vegetation", "tree", "landuse"]);

/** The features of one tile, back as OsmFeature with longitude/latitude geometry. */
export function decodeTile(buf: Uint8Array | ArrayBuffer, z: number, tx: number, ty: number): OsmFeature[] {
  const vt = new VectorTile(new PbfReader(buf instanceof Uint8Array ? buf : new Uint8Array(buf)));
  const layer = vt.layers[GEODATA_LAYER];
  if (!layer) return [];
  const n = 2 ** z, ext = layer.extent;
  const ll = (p: { x: number; y: number }): LngLat => [xToLng((tx + p.x / ext) / n), yToLat((ty + p.y / ext) / n)];
  const out: OsmFeature[] = [];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i);
    const props = f.properties as Record<string, Value>;
    if (typeof props.id !== "string" || !KINDS.has(String(props.kind))) continue;
    const rings = f.loadGeometry();
    let geom: OsmGeometry | null = null;
    if (f.type === 1) geom = { type: "Point", coordinates: ll(rings[0][0]) };
    else if (f.type === 2) geom = { type: "LineString", coordinates: rings[0].map(ll) };
    else if (f.type === 3) {
      const polys: LngLat[][][] = [];
      for (const r of rings) {
        // rings stay open (no repeated first point), as normalizeOverpass builds them
        // the decoder repeats the first point at ClosePath: drop it again
        const pts = r.length > 1 && r[0].x === r[r.length - 1].x && r[0].y === r[r.length - 1].y ? r.slice(0, -1) : r;
        const ring = pts.map((p) => [p.x, p.y] as [number, number]);
        const open = pts.map(ll);
        if (signedArea(ring) > 0 || !polys.length) polys.push([open]);
        else polys[polys.length - 1].push(open);
      }
      geom = polys.length === 1 ? { type: "Polygon", coordinates: polys[0] } : { type: "MultiPolygon", coordinates: polys };
    }
    if (!geom) continue;
    out.push({ ...(props as unknown as Omit<OsmFeature, "geom">), geom });
  }
  return out;
}
