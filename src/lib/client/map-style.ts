import { AWS_TERRAIN_URL, MAPTERHORN_URL, type DemUrls } from "@/lib/geo/dem-source";
import type { StyleSpecification } from "maplibre-gl";

/** Fallback elevation tiles (256 px Terrarium): Terrain Tiles on AWS. */
export const TERRAIN_URL = process.env.NEXT_PUBLIC_TERRAIN_URL || AWS_TERRAIN_URL;
/** Main elevation tiles (512 px Terrarium, 404 past their deepest zoom): Mapterhorn, or a mirror of it. "none" turns it off. */
export const DEM_URL = process.env.NEXT_PUBLIC_DEM_URL === "none" ? null : process.env.NEXT_PUBLIC_DEM_URL || MAPTERHORN_URL;
export const DEM_URLS: DemUrls = { primary: DEM_URL, fallback: TERRAIN_URL };
const STYLE_BASE = process.env.NEXT_PUBLIC_MAP_STYLE_BASE || "https://tiles.openfreemap.org/styles";
const GLYPHS = process.env.NEXT_PUBLIC_MAP_GLYPHS || "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
const SATELLITE = process.env.NEXT_PUBLIC_SATELLITE_URL || "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg";

export type Basemap = "map" | "satellite" | "plain";

/** Basemap style: OpenFreeMap vector styles, Sentinel-2 cloudless imagery, or a plain background for focus. */
export function basemapStyle(kind: Basemap, dark: boolean): string | StyleSpecification {
  if (process.env.NEXT_PUBLIC_MAP_STYLE) return process.env.NEXT_PUBLIC_MAP_STYLE;
  if (kind === "map") return `${STYLE_BASE}/${dark ? "dark" : "positron"}`;
  if (kind === "satellite") {
    return {
      version: 8,
      glyphs: GLYPHS,
      sources: {
        satellite: {
          type: "raster", tiles: [SATELLITE], tileSize: 256, maxzoom: 16,
          attribution: '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless 2016 by EOX</a> (Copernicus Sentinel data 2016)',
        },
      },
      layers: [{ id: "satellite", type: "raster", source: "satellite", paint: { "raster-saturation": -0.1 } }],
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
