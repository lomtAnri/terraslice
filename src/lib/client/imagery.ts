import { intersects, parseOamFeature, type ImageryProvider, type OamItem, type ProbeResult } from "@/lib/imagery/providers";

/** Esri's own metadata for the imagery under a point, at the scale of a zoom level. */
export interface EsriPointMetadata { date: string | null; resolutionM: number | null; accuracyM: number | null; source: string | null }

const ESRI_IDENTIFY = "https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/identify";

/** Read date, resolution and accuracy of the World Imagery tile shown at a point (null on failure). */
export async function esriMetadataAt(lng: number, lat: number, zoom: number, key: string, signal?: AbortSignal): Promise<EsriPointMetadata | null> {
  // a 600 px view at this zoom, so Esri answers for the imagery shown at that scale
  const half = (360 / 2 ** zoom) * (600 / 256) / 2;
  const qs = new URLSearchParams({
    geometry: `${lng},${lat}`, geometryType: "esriGeometryPoint", sr: "4326", layers: "top", tolerance: "1",
    mapExtent: `${lng - half},${lat - half},${lng + half},${lat + half}`, imageDisplay: "600,600,96", returnGeometry: "false", f: "json", token: key,
  });
  try {
    const res = await fetch(`${ESRI_IDENTIFY}?${qs}`, { signal });
    if (!res.ok) return null;
    const j = await res.json() as { results?: { layerName?: string; attributes?: Record<string, string> }[] };
    const hit = j.results?.find((r) => r.layerName === "World Imagery") ?? j.results?.[0];
    const a = hit?.attributes;
    if (!a) return null;
    const num = (v: string | undefined) => { const n = Number(v); return v && v !== "Null" && Number.isFinite(n) && n > 0 ? n : null; };
    const d = a["DATE (YYYYMMDD)"];
    return {
      date: d && /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null,
      resolutionM: num(a["RESOLUTION (M)"]),
      accuracyM: num(a["ACCURACY (M)"]),
      source: a.DESCRIPTION && a.DESCRIPTION !== "Null" ? a.DESCRIPTION : null,
    };
  } catch {
    return null;
  }
}

/** OpenAerialMap surveys over a [w, s, e, n] box, finest first (empty on failure). */
export async function searchOam(bbox: [number, number, number, number], signal?: AbortSignal): Promise<OamItem[]> {
  try {
    const res = await fetch("https://api.imagery.hotosm.org/stac/search", {
      method: "POST", headers: { "content-type": "application/json" }, signal,
      body: JSON.stringify({ collections: ["openaerialmap"], bbox, limit: 12 }),
    });
    if (!res.ok) return [];
    const j = await res.json() as { features?: unknown[] };
    return (j.features ?? []).map(parseOamFeature).filter((x): x is OamItem => !!x).sort((a, b) => (a.gsd ?? 1e9) - (b.gsd ?? 1e9));
  } catch {
    return [];
  }
}

const lon2x = (lng: number, z: number) => Math.floor(((lng + 180) / 360) * 2 ** z);
const lat2y = (lat: number, z: number) => {
  const r = (Math.max(-85.05, Math.min(85.05, lat)) * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z);
};
const tileBox = (x: number, y: number, z: number): [number, number, number, number] => {
  const n = 2 ** z, lng = (v: number) => (v / n) * 360 - 180;
  const lat = (v: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI;
  return [lng(x), lat(y + 1), lng(x + 1), lat(y)];
};

export function tileUrl(p: ImageryProvider, z: number, x: number, y: number) {
  return p.tiles[0].replace("{z}", String(z)).replace("{x}", String(x)).replace("{y}", String(y));
}

/** Share of an image's pixels that carry imagery: not transparent and not one flat colour. */
async function imageryShare(blob: Blob): Promise<number> {
  const bmp = await createImageBitmap(blob);
  const s = 32, c = new OffscreenCanvas(s, s), g = c.getContext("2d")!;
  g.drawImage(bmp, 0, 0, s, s);
  bmp.close();
  const d = g.getImageData(0, 0, s, s).data;
  let opaque = 0, sum = 0, sum2 = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 16) continue;
    opaque++;
    const v = (d[i] + d[i + 1] + d[i + 2]) / 3;
    sum += v; sum2 += v * v;
  }
  if (!opaque) return 0;
  const mean = sum / opaque, sd = Math.sqrt(Math.max(0, sum2 / opaque - mean * mean));
  // a perfectly flat tile (blank, black or a "no data" fill) holds no imagery
  return sd < 1.5 ? 0 : opaque / (s * s);
}

/**
 * Load up to four tiles around the centre of the view at the zoom the map shows (capped at the
 * provider's deepest level) and measure how many carry imagery. Requests stop on `signal`.
 */
export async function probeTiles(p: ImageryProvider, center: [number, number], zoom: number, signal?: AbortSignal): Promise<Pick<ProbeResult, "coverage" | "failed" | "probed" | "inBounds">> {
  const z = Math.max(1, Math.min(p.maxzoom, Math.round(zoom)));
  const cx = lon2x(center[0], z), cy = lat2y(center[1], z);
  const coords: [number, number][] = [[cx, cy], [cx + 1, cy], [cx, cy + 1], [cx + 1, cy + 1]];
  const inside = coords.filter(([x, y]) => intersects(p, tileBox(x, y, z)));
  if (!inside.length) return { coverage: 0, failed: 0, probed: 0, inBounds: false };
  let failed = 0, share = 0;
  await Promise.all(inside.map(async ([x, y]) => {
    try {
      const res = await fetch(tileUrl(p, z, x, y), { signal });
      if (!res.ok) { failed++; return; }
      // compute first, then add: `share += await …` would read `share` before the await and lose parallel results
      const got = Math.min(1, (await imageryShare(await res.blob())) / 0.5);
      share += got;
    } catch (e) {
      if ((e as Error).name === "AbortError") throw e;
      failed++;
    }
  }));
  // tiles outside the provider's bounds count as empty
  return { coverage: share / coords.length, failed, probed: inside.length, inBounds: true };
}
