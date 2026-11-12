/**
 * OpenStreetMap data in fixed web-mercator tiles. Large areas are loaded as many small, cacheable
 * requests instead of one big one: every response stays far below serverless body limits
 * (4.5 MB on Vercel), a busy server only costs the tiles it fails on, and the same tile serves
 * every project that touches it (database cache on the server, CDN cache in front of it).
 */
import type { OsmFeature } from "./types";

export interface OsmTile { z: number; x: number; y: number }

/** Smallest and largest tile zoom used; dense tiles are split down to OSM_MAX_ZOOM. */
export const OSM_MIN_ZOOM = 13;
export const OSM_BASE_ZOOM = 15;
export const OSM_MAX_ZOOM = 17;
/** Above this many base tiles a coarser zoom is used (fewer requests for very large areas). */
export const OSM_MAX_TILES = 64;
/** Largest response a tile may have (characters of JSON); bigger tiles are split in four. */
export const OSM_TILE_MAX_CHARS = 4_000_000;

const n = (z: number) => 2 ** z;
export const lngToTileX = (lng: number, z: number) => Math.floor(((lng + 180) / 360) * n(z));
export function latToTileY(lat: number, z: number): number {
  const s = Math.sin((Math.max(-85.05112878, Math.min(85.05112878, lat)) * Math.PI) / 180);
  return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n(z));
}
const tileXToLng = (x: number, z: number) => (x / n(z)) * 360 - 180;
const tileYToLat = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n(z)))) * 180) / Math.PI;

/** [west, south, east, north] of a tile. */
export function tileBbox(t: OsmTile): [number, number, number, number] {
  return [tileXToLng(t.x, t.z), tileYToLat(t.y + 1, t.z), tileXToLng(t.x + 1, t.z), tileYToLat(t.y, t.z)];
}

export function validTile(t: OsmTile): boolean {
  return Number.isInteger(t.z) && Number.isInteger(t.x) && Number.isInteger(t.y)
    && t.z >= OSM_MIN_ZOOM && t.z <= OSM_MAX_ZOOM && t.x >= 0 && t.y >= 0 && t.x < n(t.z) && t.y < n(t.z);
}

export function tilesForBbox(bbox: [number, number, number, number], z: number): OsmTile[] {
  const [w, s, e, nn] = bbox;
  const x0 = lngToTileX(w, z), x1 = lngToTileX(e, z), y0 = latToTileY(nn, z), y1 = latToTileY(s, z);
  const out: OsmTile[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push({ z, x, y });
  return out;
}

/** The tiles for an area: the base zoom, or coarser when that would take too many requests. */
export function tilesForArea(bbox: [number, number, number, number]): OsmTile[] {
  for (let z = OSM_BASE_ZOOM; z > OSM_MIN_ZOOM; z--) {
    const tiles = tilesForBbox(bbox, z);
    if (tiles.length <= OSM_MAX_TILES) return tiles;
  }
  return tilesForBbox(bbox, OSM_MIN_ZOOM);
}

export function childTiles(t: OsmTile): OsmTile[] {
  const z = t.z + 1, x = t.x * 2, y = t.y * 2;
  return [{ z, x, y }, { z, x: x + 1, y }, { z, x, y: y + 1 }, { z, x: x + 1, y: y + 1 }];
}

/**
 * Join the features of several tiles. A way or relation that crosses tile edges comes back whole
 * (with its full geometry) from every tile it touches, so it is kept once.
 */
export function mergeTileFeatures(lists: OsmFeature[][]): OsmFeature[] {
  const seen = new Set<string>();
  const out: OsmFeature[] = [];
  for (const list of lists) {
    for (const f of list) {
      const key = `${f.id}|${f.kind}|${f.cls}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(f);
    }
  }
  return out;
}
