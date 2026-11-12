/**
 * Which tiles a feature is stored in. Ordinary features go to every z14 tile their bounding box
 * touches (whole, unclipped); very large ones (a forest or district spanning many tiles) go to the
 * coarser z11 tiles instead, so they are not repeated in hundreds of tiles. A reader asks for the
 * z14 and the z11 tiles covering its area and keeps each feature once.
 */
import { latToTileY, lngToTileX } from "../geo/osm-tiles";
import type { LngLat, OsmFeature } from "../geo/types";

export const GEODATA_ZOOM = 14;
export const GEODATA_LARGE_ZOOM = 11;
/** a feature touching more than this many z14 tiles across (or down) is stored at z11 */
export const GEODATA_LARGE_SPAN = 4;

export function featureBbox(f: OsmFeature): [number, number, number, number] {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  const add = (p: LngLat) => { if (p[0] < w) w = p[0]; if (p[0] > e) e = p[0]; if (p[1] < s) s = p[1]; if (p[1] > n) n = p[1]; };
  const g = f.geom;
  if (g.type === "Point") add(g.coordinates);
  else if (g.type === "LineString") g.coordinates.forEach(add);
  else if (g.type === "Polygon") g.coordinates.forEach((r) => r.forEach(add));
  else g.coordinates.forEach((p) => p.forEach((r) => r.forEach(add)));
  return [w, s, e, n];
}

export function tileRange(b: [number, number, number, number], z: number) {
  return { x0: lngToTileX(b[0], z), x1: lngToTileX(b[2], z), y0: latToTileY(b[3], z), y1: latToTileY(b[1], z) };
}

export const tileKey = (z: number, x: number, y: number) => `${z}/${x}/${y}`;

export function assignTiles(features: OsmFeature[]): Map<string, OsmFeature[]> {
  const out = new Map<string, OsmFeature[]>();
  const put = (k: string, f: OsmFeature) => { const l = out.get(k); if (l) l.push(f); else out.set(k, [f]); };
  for (const f of features) {
    const b = featureBbox(f);
    if (!Number.isFinite(b[0])) continue;
    let z = GEODATA_ZOOM, r = tileRange(b, z);
    if (r.x1 - r.x0 + 1 > GEODATA_LARGE_SPAN || r.y1 - r.y0 + 1 > GEODATA_LARGE_SPAN) { z = GEODATA_LARGE_ZOOM; r = tileRange(b, z); }
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) put(tileKey(z, x, y), f);
  }
  return out;
}

/** The tiles a reader needs for an area: z14 and z11. */
export function tilesToRead(bbox: [number, number, number, number]): { z: number; x: number; y: number }[] {
  const out: { z: number; x: number; y: number }[] = [];
  for (const z of [GEODATA_LARGE_ZOOM, GEODATA_ZOOM]) {
    const r = tileRange(bbox, z);
    for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) out.push({ z, x, y });
  }
  return out;
}
