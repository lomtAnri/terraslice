import { AWS_TERRAIN_URL, MAPTERHORN_URL, type DemUrls } from "@/lib/geo/dem-source";
import type { StyleSpecification } from "maplibre-gl";

/** Fallback elevation tiles (256 px Terrarium): Terrain Tiles on AWS. */
export const TERRAIN_URL = process.env.NEXT_PUBLIC_TERRAIN_URL || AWS_TERRAIN_URL;
/** Main elevation tiles (512 px Terrarium, 404 past their deepest zoom): Mapterhorn, or a mirror of it. "none" turns it off. */
export const DEM_URL = process.env.NEXT_PUBLIC_DEM_URL === "none" ? null : process.env.NEXT_PUBLIC_DEM_URL || MAPTERHORN_URL;
export const DEM_URLS: DemUrls = { primary: DEM_URL, fallback: TERRAIN_URL };
const STYLE_BASE = process.env.NEXT_PUBLIC_MAP_STYLE_BASE || "https://tiles.openfreemap.org/styles";
const GLYPHS = process.env.NEXT_PUBLIC_MAP_GLYPHS || "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
export type Basemap = "map" | "satellite" | "plain";

export interface SatelliteSource {
  /** "esri", "eox" (Sentinel-2 2016), "custom", or an imagery provider id */
  id: string;
  tiles: string[];
  maxzoom: number;
  attribution: string;
  bounds?: [number, number, number, number];
}

/**
 * Satellite imagery for the "Satellite" basemap, shown on screen only (never in exports).
 * - Esri World Imagery (sub-metre in many cities, up to zoom 19 here) when an ArcGIS Location Platform
 *   API key is set (`NEXT_PUBLIC_ARCGIS_API_KEY`). The key is public by nature (it is in every tile URL),
 *   so it must be restricted to this site's referrers in the ArcGIS dashboard. Esri requires
 *   "Powered by Esri" and the data providers in the attribution.
 * - otherwise Sentinel-2 cloudless 2016 by EOX (10 m, CC BY 4.0), the previous default;
 * - `NEXT_PUBLIC_SATELLITE_URL` overrides both with any XYZ raster template.
 */
export function satelliteSource(env: { url?: string; arcgisKey?: string } = { url: process.env.NEXT_PUBLIC_SATELLITE_URL, arcgisKey: process.env.NEXT_PUBLIC_ARCGIS_API_KEY }): SatelliteSource {
  if (env.url) return { id: "custom", tiles: [env.url], maxzoom: 19, attribution: "Satellite imagery" };
  const key = env.arcgisKey?.trim();
  if (key) {
    return {
      id: "esri",
      tiles: [`https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${encodeURIComponent(key)}`],
      maxzoom: 19,
      attribution: '<a href="https://www.esri.com" target="_blank" rel="noopener">Powered by Esri</a> · Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    };
  }
  return {
    id: "eox",
    tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"],
    maxzoom: 16,
    attribution: 'Sentinel-2 cloudless - <a href="https://s2maps.eu" target="_blank" rel="noopener">https://s2maps.eu</a> by <a href="https://eox.at" target="_blank" rel="noopener">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016 &amp; 2017)',
  };
}

const SATELLITE = satelliteSource();

/** Basemap style: OpenFreeMap vector styles, satellite imagery (Esri or Sentinel-2), or a plain background for focus. */
export function basemapStyle(kind: Basemap, dark: boolean, sat: SatelliteSource = SATELLITE): string | StyleSpecification {
  if (process.env.NEXT_PUBLIC_MAP_STYLE) return process.env.NEXT_PUBLIC_MAP_STYLE;
  if (kind === "map") return `${STYLE_BASE}/${dark ? "dark" : "positron"}`;
  if (kind === "satellite") {
    return {
      version: 8,
      glyphs: GLYPHS,
      sources: {
        satellite: { type: "raster", tiles: sat.tiles, tileSize: 256, maxzoom: sat.maxzoom, attribution: sat.attribution, ...(sat.bounds ? { bounds: sat.bounds } : {}) },
      },
      // Sentinel-2 at 10 m reads better slightly desaturated; aerial-grade imagery is shown as delivered
      layers: [{ id: "satellite", type: "raster", source: "satellite", paint: { "raster-saturation": sat.id === "eox" || sat.id === "s2-2016" ? -0.1 : 0 } }],
    };
  }
  return {
    version: 8,
    glyphs: GLYPHS,
    sources: {},
    layers: [{ id: "bg", type: "background", paint: { "background-color": dark ? "#111418" : "#f4f2ec" } }],
  };
}

/**
 * OpenFreeMap's "dark" style is nearly black (background rgb 12,12,12, roads #181818), which
 * makes streets and water hard to see behind our overlays. These paint overrides lift it to a
 * readable dark palette. Layer ids that a style does not have are skipped.
 */
export const DARK_MAP_PAINT: Record<string, Record<string, string | number>> = {
  background: { "background-color": "#1a1e24" },
  water: { "fill-color": "#1f3347" },
  waterway: { "line-color": "#2b4964" },
  landuse_residential: { "fill-color": "#20252c", "fill-opacity": 0.7 },
  landcover_wood: { "fill-color": "#1f2d24", "fill-opacity": 0.8 },
  landuse_park: { "fill-color": "rgba(36, 52, 40, 0.75)" },
  landcover_glacier: { "fill-color": "#2a3038" },
  landcover_ice_shelf: { "fill-color": "#2a3038" },
  building: { "fill-color": "#2a3038", "fill-outline-color": "#353c46" },
  "aeroway-area": { "fill-color": "#262b33" },
  "aeroway-taxiway": { "line-color": "#3a414b" },
  "aeroway-runway": { "line-color": "#3a414b" },
  "aeroway-runway-casing": { "line-color": "#4a525e" },
  road_area_pier: { "fill-color": "#1a1e24" },
  road_pier: { "line-color": "#1a1e24" },
  highway_path: { "line-color": "#3c434d" },
  highway_minor: { "line-color": "#363d47" },
  highway_major_casing: { "line-color": "#505966" },
  highway_major_inner: { "line-color": "#3f4752" },
  highway_major_subtle: { "line-color": "#454d58" },
  highway_motorway_casing: { "line-color": "#5c6573" },
  highway_motorway_inner: { "line-color": "#4b5461" },
  highway_motorway_subtle: { "line-color": "#454d58" },
  railway: { "line-color": "#4a515b" },
  railway_minor: { "line-color": "#454c56" },
  railway_transit: { "line-color": "#454c56" },
  railway_dashline: { "line-color": "#1a1e24" },
  railway_minor_dashline: { "line-color": "#1a1e24" },
  railway_transit_dashline: { "line-color": "#1a1e24" },
  boundary_state: { "line-color": "#4b535e" },
  "boundary_country_z0-4": { "line-color": "#565f6b" },
  "boundary_country_z5-": { "line-color": "#565f6b" },
};

/** Label colours for the dark map: applied to every symbol layer. */
export const DARK_MAP_LABELS = { "text-color": "#a7aeb9", "text-halo-color": "#14171c", "text-halo-width": 1.2 };

/** Raster source for one imagery provider (bounds keep tiles from being requested where there are none). */
export function imagerySource(p: import("@/lib/imagery/providers").ImageryProvider) {
  return { type: "raster" as const, tiles: p.tiles, tileSize: p.tileSize, maxzoom: p.maxzoom, attribution: p.attribution, ...(p.bounds ? { bounds: p.bounds } : {}) };
}

/** Raster layer ids used by the comparison: A is drawn full, B is drawn on top and clipped to its side. */
export const COMPARE_A = "cmp-a";
export const COMPARE_B = "cmp-b";

/**
 * Style for comparing two imagery providers in one map: both raster layers are in the style; the
 * map view clips layer B to the right of the divider (see map-view.tsx). A neutral background shows
 * where a provider has no tiles.
 */
export function compareStyle(a: import("@/lib/imagery/providers").ImageryProvider, b: import("@/lib/imagery/providers").ImageryProvider | null, dark: boolean): StyleSpecification {
  const sources: StyleSpecification["sources"] = { [COMPARE_A]: imagerySource(a) };
  const layers: StyleSpecification["layers"] = [
    { id: "cmp-bg", type: "background", paint: { "background-color": dark ? "#1c2022" : "#e4e1d9" } },
    { id: COMPARE_A, type: "raster", source: COMPARE_A },
  ];
  if (b) {
    sources[COMPARE_B] = imagerySource(b);
    // just under full opacity so MapLibre draws it in the translucent pass, where the clip applies
    layers.push({ id: "cmp-b-bg", type: "background", paint: { "background-color": dark ? "#1c2022" : "#e4e1d9", "background-opacity": 0.996 } });
    layers.push({ id: COMPARE_B, type: "raster", source: COMPARE_B });
  }
  return { version: 8, glyphs: GLYPHS, sources, layers };
}

/** The Satellite basemap from an imagery provider (the user's preferred one). */
export function providerSatellite(p: import("@/lib/imagery/providers").ImageryProvider): SatelliteSource {
  return { id: p.id, tiles: p.tiles, maxzoom: p.maxzoom, attribution: p.attribution, bounds: p.bounds };
}
