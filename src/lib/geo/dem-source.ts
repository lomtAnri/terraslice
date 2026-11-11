/**
 * Where elevation comes from.
 *
 * Primary: Mapterhorn (https://mapterhorn.com), open terrain tiles built from Copernicus GLO-30
 * worldwide (zoom 12 at 512 px, about 30 m) and national high-resolution models where they exist
 * (deeper zoom levels, down to about 1 m). Tiles are 512 px WebP in Terrarium encoding; past the
 * deepest level available for a place the service answers 404.
 *
 * Fallback: Terrain Tiles on AWS (256 px PNG, Terrarium), used where Mapterhorn fails to answer.
 *
 * Everything downstream works on 256 px Terrarium tiles at the requested zoom, so a 256 px tile
 * (z, x, y) is cut from Mapterhorn tile (z − 1, x >> 1, y >> 1), which has the same pixel size, or
 * resampled from the deepest ancestor that exists. "No data" pixels left after that are rebuilt by
 * dem-repair.ts. Works in the page and in workers (fetch, createImageBitmap, OffscreenCanvas).
 */
import { countNoData, fillFromParent, repairTile, type DecodedTile } from "./dem-repair";

export const MAPTERHORN_URL = "https://tiles.mapterhorn.com/{z}/{x}/{y}.webp";
export const AWS_TERRAIN_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

export interface DemUrls {
  /** 512 px Terrarium tiles answering 404 past their deepest zoom (Mapterhorn), or null to skip */
  primary: string | null;
  /** 256 px Terrarium tiles (AWS Terrain Tiles) */
  fallback: string;
}

export interface DemTile {
  data: Uint8ClampedArray;
  /** which service the pixels came from */
  source: "mapterhorn" | "aws";
  /** how many zoom levels the pixels were enlarged (0: native resolution) */
  upsampled: number;
  /** pixels that were "no data" as delivered and had to be rebuilt */
  patched: number;
}

const fill = (u: string, z: number, x: number, y: number) => u.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));

/** Decode a Terrarium image (PNG or WebP) to RGBA without colour management or smoothing. */
export async function decodeTerrarium(blob: Blob): Promise<DecodedTile & { data: Uint8ClampedArray }> {
  const bmp = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const size = bmp.width;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return { data: ctx.getImageData(0, 0, size, size).data, size };
}

class Missing extends Error {}

/**
 * A tile source with a small shared cache: neighbouring tiles reuse the same parent tiles, so the
 * repeated lookups of a resample or a repair cost nothing. Failed requests are not cached.
 */
export function createDemSource(
  urls: DemUrls,
  opts: { cacheSize?: number; maxUp?: number; fetch?: typeof fetch; decode?: (b: Blob) => Promise<DecodedTile> } = {},
) {
  const cacheSize = opts.cacheSize ?? 96;
  const doFetch = opts.fetch ?? ((u: RequestInfo | URL, i?: RequestInit) => fetch(u, i));
  const decode = opts.decode ?? decodeTerrarium;
  const maxUp = opts.maxUp ?? 8;
  const cache = new Map<string, Promise<DecodedTile | null>>();

  /** null: the service has no tile there (404). Throws on network and server errors. */
  function get(url: string, attempt = 0): Promise<DecodedTile | null> {
    const hit = cache.get(url);
    if (hit) { cache.delete(url); cache.set(url, hit); return hit; }
    const p = (async () => {
      const res = await doFetch(url, { mode: "cors" });
      if (res.status === 404 || res.status === 204) return null;
      if (!res.ok) throw new Error(`Elevation tile HTTP ${res.status}`);
      return decode(await res.blob());
    })();
    cache.set(url, p);
    while (cache.size > cacheSize) cache.delete(cache.keys().next().value!);
    return p.catch(async (e) => {
      cache.delete(url);
      if (attempt < 2) { await new Promise((r) => setTimeout(r, 300 * (attempt + 1))); return get(url, attempt + 1); }
      throw e;
    });
  }

  const blank = () => { const t = new Uint8ClampedArray(256 * 256 * 4); for (let k = 3; k < t.length; k += 4) t[k] = 255; return t; };

  /** The 256 px tile from the primary service, from the deepest level it has (throws Missing when it has nothing). */
  async function fromPrimary(z: number, x: number, y: number): Promise<{ data: Uint8ClampedArray; upsampled: number; left: number }> {
    if (!urls.primary) throw new Missing();
    // k = 1 is the same pixel size; at zoom 0 there is no parent, so the 512 px world tile is halved
    for (let k = Math.min(1, z); k <= maxUp && z - k >= 0; k++) {
      const t = await get(fill(urls.primary, z - k, x >> k, y >> k));
      if (!t) continue;
      const data = blank();
      const left = fillFromParent(data, 256, x, y, t.data, t.size, k);
      return { data, upsampled: Math.max(0, k - 1), left };
    }
    throw new Missing();
  }

  async function fromFallback(z: number, x: number, y: number): Promise<{ data: Uint8ClampedArray; patched: number } | null> {
    const t = await get(fill(urls.fallback, z, x, y));
    if (!t) return null;
    const data = new Uint8ClampedArray(t.data as ArrayLike<number>);
    const parent = (pz: number, px: number, py: number) => get(fill(urls.fallback, pz, px, py)).catch(() => null);
    const fix = await repairTile(data, 256, z, x, y, parent);
    return { data, patched: fix.missing };
  }

  /**
   * The 256 px Terrarium tile (z, x, y). Pixels still missing after both services are left as
   * "no data" for the caller (the engine turns them into gaps it fills, the map fills them from
   * neighbours). Returns null when neither service has the tile.
   */
  async function tile(z: number, x: number, y: number): Promise<DemTile | null> {
    let primaryFailed = false;
    try {
      const p = await fromPrimary(z, x, y);
      if (!p.left) return { data: p.data, source: "mapterhorn", upsampled: p.upsampled, patched: 0 };
      // a few pixels without data (rare): take them from the fallback tile
      const f = await fromFallback(z, x, y).catch(() => null);
      if (f) fillFromParent(p.data, 256, x, y, f.data, 256, 0);
      return { data: p.data, source: "mapterhorn", upsampled: p.upsampled, patched: p.left };
    } catch (e) {
      if (!(e instanceof Missing)) primaryFailed = true;
    }
    const f = await fromFallback(z, x, y);
    if (!f) { if (primaryFailed) throw new Error("Elevation services did not respond"); return null; }
    return { data: f.data, source: "aws", upsampled: 0, patched: f.patched };
  }

  return { tile, stillMissing: (t: DemTile) => countNoData(t.data, 256) };
}

export type DemSource = ReturnType<typeof createDemSource>;
