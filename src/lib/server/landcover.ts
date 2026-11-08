import "server-only";
import { fromUrl } from "geotiff";
import type { CoverGrid } from "../geo/landcover";

/**
 * ESA WorldCover 2021 v200 Cloud Optimized GeoTIFFs on AWS Open Data: 3 × 3 degree files named
 * by their south-west corner. Only the bytes for the requested window are downloaded.
 */
export function worldCoverUrl(tile: string): string {
  const tpl = process.env.WORLDCOVER_URL || "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_{tile}_Map.tif";
  return tpl.replace("{tile}", tile);
}

export function worldCoverTile(lat: number, lng: number): string {
  const la = Math.floor(lat / 3) * 3, lo = Math.floor(lng / 3) * 3;
  return `${la < 0 ? "S" : "N"}${String(Math.abs(la)).padStart(2, "0")}${lo < 0 ? "W" : "E"}${String(Math.abs(lo)).padStart(3, "0")}`;
}

const NATIVE_RES = 1 / 12000;
const cache = new Map<string, CoverGrid>();

/** Land cover classes for a lon/lat box. Returns null when no WorldCover file covers it (open sea). */
export async function readLandCover(bbox: [number, number, number, number], timeoutMs = 30_000): Promise<CoverGrid | null> {
  const key = bbox.map((v) => v.toFixed(5)).join(",");
  const hit = cache.get(key);
  if (hit) return hit;
  const [w, s, e, n] = bbox;
  const files: { tile: string }[] = [];
  for (let la = Math.floor(s / 3) * 3; la <= Math.floor(n / 3) * 3; la += 3)
    for (let lo = Math.floor(w / 3) * 3; lo <= Math.floor(e / 3) * 3; lo += 3) files.push({ tile: worldCoverTile(la, lo) });

  const signal = AbortSignal.timeout(timeoutMs);
  const opened = await Promise.all(files.map(async ({ tile }) => {
    try {
      const tiff = await fromUrl(worldCoverUrl(tile), { allowFullFile: false }, signal);
      return { tile, image: await tiff.getImage() };
    } catch (err) {
      // a missing file means open sea (S3 answers 403 or 404); anything else is a real failure
      const head = await fetch(worldCoverUrl(tile), { method: "HEAD", signal }).catch(() => null);
      if (head && (head.status === 404 || head.status === 403)) return null;
      throw new Error(`WorldCover ${tile}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }));
  const images = opened.filter((x): x is NonNullable<typeof x> => !!x);
  if (!images.length) return null;

  const res = Math.abs(images[0].image.getResolution()[0]) || NATIVE_RES;
  const gw = Math.floor(w / res) * res, gn = Math.ceil(n / res) * res;
  const width = Math.max(1, Math.ceil((e - gw) / res)), height = Math.max(1, Math.ceil((gn - s) / res));
  const data = new Uint8Array(width * height);
  for (const { image } of images) {
    const [fw, fs, fe, fn] = image.getBoundingBox();
    const x0 = Math.max(0, Math.floor((Math.max(gw, fw) - fw) / res + 1e-9));
    const x1 = Math.min(image.getWidth(), Math.ceil((Math.min(gw + width * res, fe) - fw) / res - 1e-9));
    const y0 = Math.max(0, Math.floor((fn - Math.min(gn, fn)) / res + 1e-9));
    const y1 = Math.min(image.getHeight(), Math.ceil((fn - Math.max(gn - height * res, fs)) / res - 1e-9));
    if (x1 <= x0 || y1 <= y0) continue;
    const r = (await image.readRasters({ window: [x0, y0, x1, y1], samples: [0], interleave: true, signal })) as unknown as ArrayLike<number>;
    const ox = Math.round((fw + x0 * res - gw) / res), oy = Math.round((gn - (fn - y0 * res)) / res);
    const ww = x1 - x0;
    for (let j = 0; j < y1 - y0; j++) {
      const row = oy + j;
      if (row < 0 || row >= height) continue;
      for (let i = 0; i < ww; i++) {
        const col = ox + i;
        if (col >= 0 && col < width) data[row * width + col] = r[j * ww + i];
      }
    }
  }
  const grid: CoverGrid = { west: gw, south: gn - height * res, east: gw + width * res, north: gn, width, height, data };
  cache.set(key, grid);
  if (cache.size > 40) cache.delete(cache.keys().next().value!);
  return grid;
}
