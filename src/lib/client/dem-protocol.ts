import { addProtocol } from "maplibre-gl";
import { levelTile } from "@/lib/geo/dem";
import type { LngLat } from "@/lib/geo/types";
import { TERRAIN_URL } from "./map-style";

/**
 * Elevation tiles for the map, with lakes and rivers levelled.
 *
 * Global elevation models are noisy over water (waves of a few metres, bridges and banks smeared
 * into the river), which shows as lumps in the 3D view. The engine levels each water polygon for
 * contours and models; this protocol applies the same levels to the map's own terrain tiles, so
 * the 3D view, the contours and the bridge decks agree.
 */
export const DEM_PROTOCOL = "tsdem";

interface Water { level: number; rings: LngLat[][]; box: [number, number, number, number] }
let water: Water[] = [];
let version = 0;
let registered = false;

/** Tile URL template for MapLibre sources; changes whenever the water levels change, so tiles reload. */
export function demTileUrl(): string {
  return `${DEM_PROTOCOL}://{z}/{x}/{y}?v=${version}`;
}

/** Set the water polygons to level; returns true when they changed (call setTiles with demTileUrl()). */
export function setDemWater(list: { level: number; rings: LngLat[][] }[]): boolean {
  const key = (l: typeof list) => l.map((w) => `${w.level}:${w.rings.length}:${w.rings[0]?.length}:${w.rings[0]?.[0]?.join(",")}`).join("|");
  if (key(list) === key(water)) return false;
  water = list.filter((w) => w.rings[0]?.length >= 3).map((w) => {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [lng, lat] of w.rings[0]) { a = Math.min(a, lng); b = Math.min(b, lat); c = Math.max(c, lng); d = Math.max(d, lat); }
    return { level: w.level, rings: w.rings, box: [a, b, c, d] };
  });
  version++;
  return true;
}

const tileLng = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const tileLat = (y: number, z: number) => (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z)));

/** Register the protocol once (browser only). */
export function registerDemProtocol(): void {
  if (registered || typeof window === "undefined") return;
  registered = true;
  addProtocol(DEM_PROTOCOL, async (params, abort) => {
    const m = /^\w+:\/\/(\d+)\/(\d+)\/(\d+)/.exec(params.url);
    if (!m) throw new Error(`Bad elevation tile URL ${params.url}`);
    const z = +m[1], x = +m[2], y = +m[3];
    const res = await fetch(TERRAIN_URL.replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y)), { signal: abort.signal, mode: "cors" });
    if (!res.ok) throw new Error(`Elevation tile HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const w = tileLng(x, z), e = tileLng(x + 1, z), n = tileLat(y, z), s = tileLat(y + 1, z);
    const hits = water.filter((p) => p.box[0] <= e && p.box[2] >= w && p.box[1] <= n && p.box[3] >= s);
    if (!hits.length) return { data: buf };
    const bmp = await createImageBitmap(new Blob([buf]), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
    const size = bmp.width;
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    const img = ctx.getImageData(0, 0, size, size);
    if (!levelTile(img.data, size, z, x, y, hits)) return { data: buf };
    ctx.putImageData(img, 0, 0);
    return { data: await createImageBitmap(canvas, { premultiplyAlpha: "none", colorSpaceConversion: "none" }) };
  });
}
