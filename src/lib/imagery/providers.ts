/**
 * Satellite and aerial imagery providers for the Satellite basemap and the comparison tools.
 *
 * Only sources that may be shown in a commercial web app without a paid contract are listed, and
 * every figure here comes from the provider's own documentation or service metadata:
 * - Esri World Imagery: ArcGIS Location Platform API key (free tier); per-place date and resolution
 *   come from Esri's own metadata at runtime (see client/imagery.ts).
 * - Sentinel-2 cloudless 2016 by EOX: 10 m, CC BY 4.0. (EOX's 2018–2025 layers are CC BY-NC-SA,
 *   non-commercial, so they are not offered.)
 * - NASA GIBS HLS S30 (Harmonized Landsat Sentinel-2): 30 m, one image per day, NASA open data.
 * - USGS The National Map, Imagery Only: NAIP 1 m over the conterminous US, public domain.
 * - OpenAerialMap: drone and aerial mosaics, CC BY 4.0, found per area through its STAC catalogue.
 */

export type QualityLevel = "high" | "medium" | "low" | "unknown";
export type BuiltinProviderId = "esri" | "s2-2016" | "hls" | "usgs";
export type ProviderId = BuiltinProviderId | `oam:${string}`;

export interface ImageryProvider {
  id: ProviderId;
  name: string;
  /** short label for the comparison handle */
  short: string;
  tiles: string[];
  tileSize: number;
  maxzoom: number;
  /** [west, south, east, north] where tiles exist; requests outside are not made */
  bounds?: [number, number, number, number];
  attribution: string;
  license: string;
  /** ground resolution in metres when one figure is right everywhere; null when it varies by place */
  resolutionM: number | null;
  resolutionText: string;
  dateText: string;
  coverage: string;
  /** what to keep in mind */
  note?: string;
  /** a date the imagery was taken (ISO), when known for the whole source */
  date?: string;
}

export interface ProviderContext {
  arcgisKey?: string;
  /** the day to show for the daily NASA layer (YYYY-MM-DD) */
  hlsDate?: string;
}

const EOX_ATTR = 'Sentinel-2 cloudless - <a href="https://s2maps.eu" target="_blank" rel="noopener">https://s2maps.eu</a> by <a href="https://eox.at" target="_blank" rel="noopener">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016 &amp; 2017)';
const ESRI_ATTR = '<a href="https://www.esri.com" target="_blank" rel="noopener">Powered by Esri</a> · Source: Esri, Vantor, GeoEye, Earthstar Geographics, CNES/Airbus DS, USDA, USGS, AeroGRID, IGN, and the GIS User Community';

/** Default day for the daily NASA layer: GIBS publishes HLS about a week after acquisition. */
export function defaultHlsDate(now = new Date()): string {
  return new Date(now.getTime() - 10 * 86_400_000).toISOString().slice(0, 10);
}

export function esriProvider(key: string): ImageryProvider {
  return {
    id: "esri",
    name: "Esri World Imagery",
    short: "Esri",
    tiles: [`https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${encodeURIComponent(key.trim())}`],
    tileSize: 256,
    maxzoom: 19,
    attribution: ESRI_ATTR,
    license: "Esri terms of use (ArcGIS Location Platform)",
    resolutionM: null,
    resolutionText: "Varies by place (30 cm to 15 m)",
    dateText: "Varies by place",
    coverage: "Worldwide",
    note: "Date and resolution for the spot you are looking at come from Esri's metadata.",
  };
}

export const SENTINEL_2016: ImageryProvider = {
  id: "s2-2016",
  name: "Sentinel-2 cloudless 2016",
  short: "Sentinel-2",
  tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"],
  tileSize: 256,
  maxzoom: 16,
  attribution: EOX_ATTR,
  license: "CC BY 4.0",
  resolutionM: 10,
  resolutionText: "10 m",
  dateText: "2016–2017 composite",
  coverage: "Worldwide, cloud-free mosaic",
};

export function hlsProvider(date: string): ImageryProvider {
  return {
    id: "hls",
    name: "NASA HLS Sentinel-2 (daily)",
    short: "NASA HLS",
    tiles: [`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/HLS_S30_Nadir_BRDF_Adjusted_Reflectance/default/${date}/GoogleMapsCompatible_Level12/{z}/{y}/{x}.png`],
    tileSize: 256,
    maxzoom: 12,
    attribution: 'Imagery: NASA <a href="https://earthdata.nasa.gov/gibs" target="_blank" rel="noopener">GIBS</a> · Harmonized Landsat Sentinel-2 (HLS S30)',
    license: "NASA open data (no restrictions)",
    resolutionM: 30,
    resolutionText: "30 m",
    dateText: date,
    date,
    coverage: "Global land, one satellite pass per day",
    note: "A single day's pass: parts of the area can be empty or cloudy. Pick another date if so.",
  };
}

export const USGS_IMAGERY: ImageryProvider = {
  id: "usgs",
  name: "USGS National Map Imagery",
  short: "USGS",
  tiles: ["https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}"],
  tileSize: 256,
  maxzoom: 16,
  bounds: [-125, 24.4, -66.8, 49.5],
  attribution: "USDA, USGS The National Map: Orthoimagery",
  license: "Public domain (US Government)",
  resolutionM: 1,
  resolutionText: "1 m (NAIP), 15 cm–1 m in places",
  dateText: "NAIP, leaf-on; service refreshed June 2024",
  coverage: "Conterminous United States",
};

/** An OpenAerialMap item from its STAC catalogue, as a provider. */
export interface OamItem {
  id: string;
  title: string;
  gsd: number | null;
  date: string | null;
  bbox: [number, number, number, number];
  producer: string | null;
  platform: string | null;
  license: string;
}

export function oamProvider(it: OamItem): ImageryProvider {
  const res = it.gsd != null ? formatResolution(it.gsd) : "Unknown";
  return {
    id: `oam:${it.id}`,
    name: `OpenAerialMap: ${it.title}`,
    short: "OpenAerialMap",
    tiles: [`https://api.imagery.hotosm.org/raster/collections/openaerialmap/items/${encodeURIComponent(it.id)}/tiles/WebMercatorQuad/{z}/{x}/{y}.png?assets=visual`],
    tileSize: 256,
    maxzoom: Math.min(22, it.gsd ? Math.max(14, Math.round(Math.log2(156543.03 / it.gsd))) : 20),
    bounds: it.bbox,
    attribution: `<a href="https://openaerialmap.org" target="_blank" rel="noopener">OpenAerialMap</a> · ${escapeHtml(it.producer ?? "OIN contributors")} (${escapeHtml(it.license)})`,
    license: it.license,
    resolutionM: it.gsd,
    resolutionText: res,
    dateText: it.date ? it.date.slice(0, 10) : "Unknown",
    date: it.date ?? undefined,
    coverage: "Only the area of this survey",
    note: it.platform ? `Captured by ${it.platform === "uav" ? "drone" : it.platform}.` : undefined,
  };
}

/** Parse one STAC feature of the OpenAerialMap collection; null when it is unusable. */
export function parseOamFeature(f: unknown): OamItem | null {
  const o = f as { id?: unknown; bbox?: unknown; properties?: Record<string, unknown> };
  if (typeof o?.id !== "string" || !Array.isArray(o.bbox) || o.bbox.length < 4) return null;
  const p = o.properties ?? {};
  const license = typeof p.license === "string" ? p.license : "";
  // only openly licensed items (the collection is CC BY 4.0, but check each one)
  if (!/^CC-BY-4\.0$|^CC-BY$|public-domain/i.test(license)) return null;
  const providers = Array.isArray(p.providers) ? (p.providers as { name?: string }[]) : [];
  const date = (typeof p.start_datetime === "string" && p.start_datetime) || (typeof p.datetime === "string" && p.datetime) || null;
  const gsd = typeof p.gsd === "number" && p.gsd > 0 ? p.gsd : null;
  const bbox = (o.bbox as number[]).slice(0, 4) as [number, number, number, number];
  return {
    id: o.id,
    title: typeof p.title === "string" && p.title.trim() ? p.title.trim() : o.id,
    gsd, date, bbox,
    producer: (typeof p["oam:producer_name"] === "string" && (p["oam:producer_name"] as string)) || providers[0]?.name || null,
    platform: typeof p["oam:platform_type"] === "string" ? (p["oam:platform_type"] as string) : null,
    license,
  };
}

export function builtinProviders(ctx: ProviderContext): ImageryProvider[] {
  const list: ImageryProvider[] = [];
  if (ctx.arcgisKey?.trim()) list.push(esriProvider(ctx.arcgisKey));
  list.push(SENTINEL_2016, hlsProvider(ctx.hlsDate ?? defaultHlsDate()), USGS_IMAGERY);
  return list;
}

/**
 * Approximate quality from ground resolution, lowered by one step when most probed tiles were
 * empty. An indication only, not an accuracy statement.
 */
export function qualityOf(resolutionM: number | null, coverage?: number | null): QualityLevel {
  if (coverage != null && coverage <= 0) return "unknown";
  let q: QualityLevel = resolutionM == null ? "unknown" : resolutionM <= 1 ? "high" : resolutionM <= 10 ? "medium" : "low";
  if (coverage != null && coverage < 0.5 && q !== "unknown") q = q === "high" ? "medium" : "low";
  return q;
}

export const QUALITY_LABEL: Record<QualityLevel, string> = { high: "High", medium: "Medium", low: "Low", unknown: "Unknown" };

export function formatResolution(m: number): string {
  if (m < 1) return `${Math.round(m * 100)} cm`;
  return `${m >= 10 ? Math.round(m) : Math.round(m * 10) / 10} m`;
}

/** Whether a provider has any imagery inside a [w, s, e, n] box. */
export function intersects(p: ImageryProvider, box: [number, number, number, number]) {
  if (!p.bounds) return true;
  const [w, s, e, n] = p.bounds;
  return !(box[2] < w || box[0] > e || box[3] < s || box[1] > n);
}

/** What was measured for one provider over the visible area. */
export interface ProbeResult {
  id: ProviderId;
  name: string;
  /** share of probed tiles that held imagery (0–1), null when not probed */
  coverage: number | null;
  /** tiles that failed to load (HTTP error or network) */
  failed: number;
  probed: number;
  resolutionM: number | null;
  date: string | null;
  /** cloud cover in percent where the source publishes it */
  cloud: number | null;
  inBounds: boolean;
  /** the published period when there is no single date (e.g. "2016–2017 composite") */
  dateText?: string;
}

export interface Recommendation {
  best: ProviderId | null;
  ranked: (ProbeResult & { quality: QualityLevel; reasons: string[] })[];
}

/**
 * Rank providers for the visible area: imagery must be there (coverage first), then the finer
 * resolution wins, then the more recent date. Every reason refers to a measured or published value.
 */
export function recommend(results: ProbeResult[]): Recommendation {
  const ranked = results.map((r) => {
    const reasons: string[] = [];
    if (!r.inBounds) reasons.push("Outside this source's coverage.");
    else if (r.coverage == null) reasons.push("Tiles were not checked.");
    else if (r.coverage === 0) reasons.push(r.failed ? `No imagery here: ${r.failed} of ${r.probed} tiles failed to load.` : "No imagery here: the tiles are empty.");
    else reasons.push(`Imagery on ${Math.round(r.coverage * 100)}% of the checked tiles${r.failed ? ` (${r.failed} failed)` : ""}.`);
    reasons.push(r.resolutionM != null ? `Resolution ${formatResolution(r.resolutionM)}.` : "Resolution not published for this spot.");
    if (r.date) reasons.push(`Taken ${r.date.slice(0, 10)}.`);
    else if (r.dateText && r.dateText !== "Varies by place") reasons.push(`Date: ${r.dateText}.`);
    else reasons.push("Date not published for this spot.");
    if (r.cloud != null) reasons.push(`Cloud cover ${Math.round(r.cloud)}%.`);
    return { ...r, quality: r.inBounds ? qualityOf(r.resolutionM, r.coverage) : ("unknown" as QualityLevel), reasons };
  });
  const usable = (r: (typeof ranked)[number]) => r.inBounds && (r.coverage ?? 0) >= 0.5;
  const score = (r: (typeof ranked)[number]) => [usable(r) ? 1 : 0, r.coverage ?? 0, r.resolutionM == null ? -1e6 : -r.resolutionM, r.date ? Date.parse(r.date) : 0] as const;
  ranked.sort((a, b) => {
    const sa = score(a), sb = score(b);
    for (let i = 0; i < sa.length; i++) {
      // coverage only separates usable from unusable; among usable ones resolution decides
      if (i === 1 && usable(a) && usable(b)) continue;
      if (sa[i] !== sb[i]) return sb[i] - sa[i];
    }
    return 0;
  });
  const best = ranked.find(usable)?.id ?? null;
  return { best, ranked };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Valid stored preference: a built-in id or an OpenAerialMap item id. */
export const PROVIDER_ID_RE = /^(esri|s2-2016|hls|usgs|oam:[A-Za-z0-9_-]{1,64})$/;
