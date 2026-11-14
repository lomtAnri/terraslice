"use client";

import { Map as MlMap, NavigationControl, ScaleControl, getVersion, setWorkerUrl, type AddLayerObject, type FilterSpecification, type GeoJSONSource, type LngLatLike, type MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Projector } from "@/lib/geo/projection";
import type { Area, LngLat } from "@/lib/geo/types";
import type { Preview } from "@/lib/engine-protocol";
import { basemapStyle, COMPARE_A, COMPARE_B, compareStyle, DARK_MAP_LABELS, DARK_MAP_PAINT, type Basemap, type SatelliteSource } from "@/lib/client/map-style";
import type { ImageryProvider } from "@/lib/imagery/providers";
import { SideMap } from "./compare-side-map";
import { demTileUrl, registerDemProtocol, setDemWater } from "@/lib/client/dem-protocol";
import type { Section, Settings } from "@/lib/settings";
import { MAX_AREA_KM2, MAX_SIDE_M, MIN_SIDE_M } from "@/lib/settings";
import { BridgeLayer } from "./bridge-layer";
import { distance, pathLength, polygonArea } from "@/lib/geo/measure";
import type { ImportFeatureCollection } from "@/lib/import";
import { TreeLayer, type TreeInstance } from "./tree-layer";
import { classesFor, type BuildingMode } from "@/lib/geo/building-style";

export type MapMode = "idle" | "draw-area" | "draw-section" | "measure" | "draw-parcel" | "pick-parcel" | "edit-parcel";

/** How an edit changed the parcel's corners: a corner added at, or removed from, an index. */
export interface ParcelChange { insert?: number; remove?: number }

/** The parcel as the map draws it: outline, buildable area and side lengths. */
export interface MapParcel {
  ring: LngLat[];
  buildable: LngLat[][][];
  edges: { a: LngLat; b: LngLat; front: boolean; label: string }[];
}

/** An imported file as the map draws it. */
export interface MapImport {
  id: string;
  name: string;
  fc: ImportFeatureCollection;
  visible: boolean;
  opacity: number;
  /** layer names that are switched off */
  hidden: string[];
  /** colour chosen per layer, over the file's own colours */
  colors: Record<string, string>;
  /** latitude for sizing texts in metres */
  lat: number;
}

export interface Measurement { points: number; length: number; closed: boolean; area: number; perimeter: number }

/** Two imagery providers compared over the same view: A left (or the left pane), B right. */
export interface CompareView {
  mode: "swipe" | "side";
  a: ImageryProvider;
  b: ImageryProvider;
  /** divider position across the map, 0–1 (swipe only) */
  split: number;
}

/** Tiles of one compared provider: still loading, and how many failed. */
export interface ImageryStatus { loading: boolean; failed: number }

export interface MapViewHandle {
  fitArea: (a: Area) => void;
  fitBox: (bbox: [number, number, number, number]) => void;
  flyTo: (c: LngLat, zoom?: number) => void;
  viewArea: () => Area | null;
}

interface Props {
  area: Area | null;
  onAreaChange: (a: Area) => void;
  mode: MapMode;
  onModeDone: () => void;
  sections: Section[];
  activeSection: string | null;
  onSectionCreate: (a: LngLat, b: LngLat) => void;
  onSectionClick: (id: string) => void;
  preview: Preview | null;
  layers: Settings["layers"];
  view3d: boolean;
  exaggeration: number;
  basemap: Basemap;
  dark: boolean;
  onCursor: (p: LngLat | null) => void;
  /** the site analysis circle as a closed ring, or null */
  circle?: LngLat[] | null;
  imports?: MapImport[];
  onMeasure?: (m: Measurement | null) => void;
  parcel?: MapParcel | null;
  /** a parcel drawn on the map (draw-parcel mode) */
  onPolygonDone?: (ring: LngLat[]) => void;
  /** a polygon of an imported file clicked in pick-parcel mode, or null when there was none */
  onPickPolygon?: (pick: { ring: LngLat[]; label: string } | null) => void;
  /** the parcel after a corner was dragged, added or removed (edit-parcel mode) */
  onParcelEdit?: (ring: LngLat[], change: ParcelChange) => void;
  /** how buildings are coloured, which classes are hidden, and the selected building */
  buildingMode?: BuildingMode;
  buildingHidden?: string[];
  selectedBuilding?: string | null;
  /** a building clicked on the map (its id), or null for a click on empty ground */
  onBuildingClick?: (id: string | null) => void;
  /** imagery for the Satellite basemap (the user's preferred provider) */
  satellite?: SatelliteSource;
  /** imagery comparison; replaces the basemap while set */
  compare?: CompareView | null;
  onImageryStatus?: (s: { a: ImageryStatus; b: ImageryStatus }) => void;
  /** the camera moved (centre, zoom); used to look up imagery metadata for the view */
  onViewChange?: (v: { center: LngLat; zoom: number; bounds: [number, number, number, number] }) => void;
}

/** Style for the current props: the comparison when one is open, otherwise the chosen basemap. */
function styleFor(P: { basemap: Basemap; dark: boolean; satellite?: SatelliteSource; compare?: CompareView | null }) {
  if (P.compare) return compareStyle(P.compare.a, P.compare.mode === "swipe" ? P.compare.b : null, P.dark);
  return basemapStyle(P.basemap, P.dark, P.satellite);
}

/**
 * Swipe clipping: MapLibre draws custom layers in style order inside its render pass, and it only
 * uses the WebGL scissor test for debug drawing. So a custom layer that turns the scissor on just
 * below provider B, and one that turns it off just above, clip B (and its blank background) to the
 * right of the divider while every other layer draws in full. One map, one camera, no copies.
 */
function clipLayers(split: { current: number }) {
  const on = {
    id: "cmp-clip-on", type: "custom" as const, renderingMode: "2d" as const,
    render(gl: WebGLRenderingContext | WebGL2RenderingContext) {
      const w = gl.drawingBufferWidth, x = Math.round(Math.min(1, Math.max(0, split.current)) * w);
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x, 0, Math.max(0, w - x), gl.drawingBufferHeight);
    },
  };
  const off = {
    id: "cmp-clip-off", type: "custom" as const, renderingMode: "2d" as const,
    render(gl: WebGLRenderingContext | WebGL2RenderingContext) { gl.disable(gl.SCISSOR_TEST); },
  };
  return { on, off };
}

const SELECTED = "#e5532a";

/** Fill colour of buildings for a colour mode (with the selected one picked out). */
function buildingColor(mode: BuildingMode, dark: boolean, d3: boolean, sel: string | null | undefined): unknown {
  const plain = d3 ? (dark ? "#6b7380" : "#e4e6ea") : dark ? "#4b525e" : "#c9ccd2";
  const cls = classesFor(mode);
  const base: unknown = mode === "figure" ? (dark ? "#eceef1" : "#1d1f23") : cls.length ? ["match", ["get", `b_${mode}`], ...cls.flatMap((c) => [c.key, c.color]), plain] : plain;
  return sel ? ["case", ["==", ["get", "id"], sel], SELECTED, base] : base;
}

// MapLibre looks for its worker next to its own module, which no longer exists
// once the bundler has hashed it into a chunk. We serve a copy from /vendor
// (see scripts/copy-vendor.mjs) and point MapLibre at it once per page load.
let workerConfigured = false;
function configureWorker() {
  if (workerConfigured || typeof window === "undefined") return;
  setWorkerUrl(`/vendor/maplibre-gl-worker.mjs?v=${getVersion()}`);
  workerConfigured = true;
}

const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

function polygonOf(a: Area): GeoJSON.Feature<GeoJSON.Polygon> {
  const c = new Projector(a).cornersLngLat();
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...c, c[0]]] } };
}

/** Clamp a rectangle to the allowed side lengths and total area. */
export function clampArea(a: Area): Area {
  let w = Math.min(MAX_SIDE_M, Math.max(MIN_SIDE_M, a.width));
  let h = Math.min(MAX_SIDE_M, Math.max(MIN_SIDE_M, a.height));
  const km2 = (w * h) / 1e6;
  if (km2 > MAX_AREA_KM2) { const k = Math.sqrt(MAX_AREA_KM2 / km2) * 0.9999; w *= k; h *= k; }
  return { center: [a.center[0], Math.max(-84, Math.min(84, a.center[1]))], width: Math.round(w), height: Math.round(h) };
}

function areaFromCorners(p: LngLat, q: LngLat): Area {
  const mid: LngLat = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const pr = new Projector({ center: mid, width: 100, height: 100 });
  const a = pr.toLocal(p[0], p[1]), b = pr.toLocal(q[0], q[1]);
  const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
  return { center: pr.toLngLat(cx, cy), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]) };
}

export const MapView = forwardRef<MapViewHandle, Props>(function MapView(props, ref) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [mapReady, setMapReady] = useState<MlMap | null>(null);
  const latest = useRef(props);
  const splitRef = useRef(props.compare?.split ?? 0.5);
  /** the basemap's own filters of its road layers, restored when leaving 3D */
  const baseFilters = useRef(new Map<string, FilterSpecification | null>());
  useEffect(() => { latest.current = props; });
  const drag = useRef<{ kind: "draw" | "corner" | "move"; start: LngLat; fixed?: LngLat; offset?: [number, number]; area?: Area } | null>(null);
  const sectionStart = useRef<LngLat | null>(null);
  /** a parcel corner being dragged: its index, the ring as it is now, and whether a corner was added */
  const cornerDrag = useRef<{ i: number; ring: LngLat[]; change: ParcelChange; moved: boolean } | null>(null);
  /** measure tool: points so far, and whether the shape is finished */
  const measure = useRef<{ pts: LngLat[]; done: boolean; closed: boolean }>({ pts: [], done: false, closed: false });
  /** which feature collection each import's map source holds */
  const importData = useRef(new Map<string, ImportFeatureCollection>());
  const [treeLayer] = useState(() => new TreeLayer());
  const [bridgeLayer] = useState(() => new BridgeLayer());

  const setData = useCallback((id: string, data: GeoJSON.FeatureCollection | GeoJSON.Feature) => {
    const src = mapRef.current?.getSource(id) as GeoJSONSource | undefined;
    src?.setData(data);
  }, []);

  /** Lift the near-black OpenFreeMap dark style to readable colours. */
  const brightenDark = useCallback((map: MlMap) => {
    const P = latest.current;
    if (!P.dark || P.basemap !== "map" || P.compare) return;
    for (const [id, paint] of Object.entries(DARK_MAP_PAINT)) {
      if (!map.getLayer(id)) continue;
      for (const [k, v] of Object.entries(paint)) {
        try { map.setPaintProperty(id, k as Parameters<MlMap["setPaintProperty"]>[1], v); } catch { /* property not valid for this layer */ }
      }
    }
    for (const l of map.getStyle().layers ?? []) {
      if (l.type !== "symbol" || l.id.startsWith("ts-")) continue;
      for (const [k, v] of Object.entries(DARK_MAP_LABELS)) {
        try { map.setPaintProperty(l.id, k as Parameters<MlMap["setPaintProperty"]>[1], v); } catch { /* no text on this layer */ }
      }
    }
  }, []);

  /** (Re)create our sources and layers — called after every style load. */
  const addOverlays = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const P = latest.current;
    baseFilters.current.clear(); // a new style: its own filters
    brightenDark(map);
    if (P.compare?.mode === "swipe" && map.getLayer(COMPARE_B)) {
      const { on, off } = clipLayers(splitRef);
      if (!map.getLayer(on.id)) map.addLayer(on, "cmp-b-bg");
      if (!map.getLayer(off.id)) map.addLayer(off); // right above provider B: overlays are added after it
    }
    const add = (id: string, data: GeoJSON.FeatureCollection | GeoJSON.Feature = EMPTY) => { if (!map.getSource(id)) map.addSource(id, { type: "geojson", data }); };
    // elevation tiles go through our protocol, which levels lakes and rivers
    if (!map.getSource("ts-dem")) map.addSource("ts-dem", { type: "raster-dem", tiles: [demTileUrl()], tileSize: 256, maxzoom: 15, encoding: "terrarium", attribution: '<a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a> · <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a>' });
    // MapLibre renders hillshade and 3D terrain better from separate sources
    if (!map.getSource("ts-dem-3d")) map.addSource("ts-dem-3d", { type: "raster-dem", tiles: [demTileUrl()], tileSize: 256, maxzoom: 15, encoding: "terrarium" });
    // the area outline is always visible, so its source carries the credit for generated trees
    if (!map.getSource("ts-area")) map.addSource("ts-area", { type: "geojson", data: EMPTY, attribution: '<a href="https://esa-worldcover.org" target="_blank" rel="noopener">ESA WorldCover</a>' });
    add("ts-mask"); add("ts-trees"); add("ts-handles"); add("ts-contours"); add("ts-buildings"); add("ts-solids"); add("ts-lines"); add("ts-areas"); add("ts-sections"); add("ts-section-ends"); add("ts-draft"); add("ts-circle"); add("ts-measure"); add("ts-measure-pts"); add("ts-parcel"); add("ts-buildable"); add("ts-parcel-edges"); add("ts-parcel-handles");
    const layer = (spec: AddLayerObject) => { if (!map.getLayer(spec.id)) map.addLayer(spec); };
    layer({ id: "ts-hillshade", type: "hillshade", source: "ts-dem", paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": P.dark ? "#000000" : "#5a4a3a", "hillshade-highlight-color": P.dark ? "#3a3f48" : "#ffffff" } });
    layer({ id: "ts-mask", type: "fill", source: "ts-mask", paint: { "fill-color": P.dark ? "#000" : "#1b1d22", "fill-opacity": P.dark ? 0.35 : 0.18 } });
    layer({ id: "ts-areas-fill", type: "fill", source: "ts-areas", paint: { "fill-color": ["match", ["get", "kind"], "water", "#8ec1ea", "#a9cf95"], "fill-opacity": 0.45 } });
    layer({ id: "ts-contours-minor", type: "line", source: "ts-contours", filter: ["!", ["get", "index"]], paint: { "line-color": P.dark ? "#d79a6a" : "#a8683a", "line-width": 0.8, "line-opacity": 0.75 } });
    layer({ id: "ts-contours-index", type: "line", source: "ts-contours", filter: ["get", "index"], paint: { "line-color": P.dark ? "#f0b88a" : "#7f461b", "line-width": 1.6 } });
    layer({
      id: "ts-contour-labels", type: "symbol", source: "ts-contours", filter: ["get", "index"],
      layout: { "symbol-placement": "line", "text-field": ["to-string", ["get", "elev"]], "text-size": 11, "text-font": ["Noto Sans Regular"], "symbol-spacing": 280, "text-keep-upright": true },
      paint: { "text-color": P.dark ? "#f0b88a" : "#7f461b", "text-halo-color": P.dark ? "#13161b" : "#ffffff", "text-halo-width": 1.4 },
    });
    layer({ id: "ts-lines", type: "line", source: "ts-lines", paint: {
      "line-color": ["match", ["get", "kind"], "waterway", "#3c7fc0", "railway", "#6b4fa0", "#d0632f"],
      "line-width": ["match", ["get", "kind"], "railway", 1.6, "waterway", 1.8, ["match", ["get", "cls"], ["footway", "path", "cycleway", "steps", "track", "bridleway", "pedestrian"], 0.9, 2]],
      "line-dasharray": ["match", ["get", "kind"], "railway", ["literal", [3, 2]], ["literal", [1]]],
      "line-opacity": 0.9,
    } });
    layer({ id: "ts-buildings", type: "fill", source: "ts-buildings", paint: { "fill-color": P.dark ? "#4b525e" : "#c9ccd2", "fill-outline-color": P.dark ? "#9aa3b1" : "#30343a", "fill-opacity": 0.92 } });
    layer({ id: "ts-buildings-3d", type: "fill-extrusion", source: "ts-solids", layout: { visibility: "none" }, paint: { "fill-extrusion-color": P.dark ? "#6b7380" : "#e4e6ea", "fill-extrusion-height": ["get", "top"], "fill-extrusion-base": ["get", "base"], "fill-extrusion-opacity": 0.95, "fill-extrusion-vertical-gradient": true } });
    layer({ id: "ts-building-sel", type: "line", source: "ts-buildings", filter: ["==", ["get", "id"], ""], paint: { "line-color": SELECTED, "line-width": 2.5 } });
    layer({ id: "ts-trees", type: "circle", source: "ts-trees", filter: ["!", ["has", "gen"]], paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 1.5, 18, 6], "circle-color": "#5f9a48", "circle-stroke-color": "#2f5a22", "circle-stroke-width": 0.6, "circle-opacity": 0.85 } });
    layer({ id: "ts-area-line", type: "line", source: "ts-area", paint: { "line-color": "#e5532a", "line-width": 2.2 } });
    layer({ id: "ts-buildable-fill", type: "fill", source: "ts-buildable", paint: { "fill-color": "#2f9e44", "fill-opacity": 0.16 } });
    layer({ id: "ts-buildable-line", type: "line", source: "ts-buildable", paint: { "line-color": "#2f9e44", "line-width": 1.6, "line-dasharray": [2, 1.5] } });
    layer({ id: "ts-parcel-fill", type: "fill", source: "ts-parcel", paint: { "fill-color": "#e5532a", "fill-opacity": 0.06 } });
    layer({ id: "ts-parcel-line", type: "line", source: "ts-parcel-edges", paint: { "line-color": "#e5532a", "line-width": ["case", ["get", "front"], 4.5, 2.4] as never } });
    layer({
      id: "ts-parcel-labels", type: "symbol", source: "ts-parcel-edges",
      layout: { "symbol-placement": "line-center", "text-field": ["get", "label"], "text-font": ["Noto Sans Regular"], "text-size": 12, "text-offset": [0, -0.9], "text-allow-overlap": true, "text-keep-upright": true },
      paint: { "text-color": "#b2391a", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
    });
    layer({
      id: "ts-parcel-handles", type: "circle", source: "ts-parcel-handles",
      paint: { "circle-radius": ["case", ["==", ["get", "role"], "v"], 6, 4.5] as never, "circle-color": ["case", ["==", ["get", "role"], "v"], "#ffffff", "#e5532a"] as never, "circle-opacity": ["case", ["==", ["get", "role"], "v"], 1, 0.75] as never, "circle-stroke-color": ["case", ["==", ["get", "role"], "v"], "#e5532a", "#ffffff"] as never, "circle-stroke-width": 2 },
    });
    layer({ id: "ts-measure-fill", type: "fill", source: "ts-measure", filter: ["==", ["geometry-type"], "Polygon"], paint: { "fill-color": "#1f6feb", "fill-opacity": 0.12 } });
    layer({ id: "ts-measure-line", type: "line", source: "ts-measure", filter: ["!", ["to-boolean", ["get", "preview"]]], paint: { "line-color": "#1f6feb", "line-width": 2.4 } });
    layer({ id: "ts-measure-preview", type: "line", source: "ts-measure", filter: ["to-boolean", ["get", "preview"]], paint: { "line-color": "#1f6feb", "line-width": 2.4, "line-dasharray": [2, 1.5] } });
    layer({ id: "ts-measure-pts", type: "circle", source: "ts-measure-pts", paint: { "circle-radius": 4.5, "circle-color": "#ffffff", "circle-stroke-color": "#1f6feb", "circle-stroke-width": 2 } });
    layer({ id: "ts-circle-line", type: "line", source: "ts-circle", paint: { "line-color": "#e5532a", "line-width": 2.2, "line-dasharray": [2.5, 1.5] } });
    layer({ id: "ts-draft", type: "line", source: "ts-draft", paint: { "line-color": "#e5532a", "line-width": 2, "line-dasharray": [2, 1.5] } });
    layer({ id: "ts-sections", type: "line", source: "ts-sections", paint: { "line-color": ["case", ["get", "active"], "#e5532a", P.dark ? "#ffffff" : "#15171b"], "line-width": ["case", ["get", "active"], 3, 2], "line-dasharray": [3, 1.5] } });
    layer({ id: "ts-section-ends", type: "circle", source: "ts-section-ends", paint: { "circle-radius": 10, "circle-color": ["case", ["get", "active"], "#e5532a", P.dark ? "#ffffff" : "#15171b"], "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5 } });
    layer({ id: "ts-section-labels", type: "symbol", source: "ts-section-ends", layout: { "text-field": ["get", "label"], "text-size": 11, "text-font": ["Noto Sans Bold"], "text-allow-overlap": true, "text-ignore-placement": true }, paint: { "text-color": ["case", ["get", "active"], "#ffffff", P.dark ? "#15171b" : "#ffffff"] } });
    layer({ id: "ts-handles", type: "circle", source: "ts-handles", paint: { "circle-radius": ["case", ["==", ["get", "role"], "move"], 7, 6], "circle-color": "#ffffff", "circle-stroke-color": "#e5532a", "circle-stroke-width": 2.5 } });
    // 3D bridges and round trees draw last so draped 2D layers (rendered onto the terrain) cannot paint over them
    if (!map.getLayer(bridgeLayer.id)) map.addLayer(bridgeLayer);
    if (!map.getLayer(treeLayer.id)) map.addLayer(treeLayer);
    syncAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brightenDark, treeLayer, bridgeLayer]);

  const syncArea = useCallback((a: Area | null) => {
    if (!a) { setData("ts-area", EMPTY); setData("ts-handles", EMPTY); setData("ts-mask", EMPTY); return; }
    const poly = polygonOf(a);
    setData("ts-area", poly);
    const ring = poly.geometry.coordinates[0];
    setData("ts-mask", { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], [...ring].reverse()] } });
    setData("ts-handles", {
      type: "FeatureCollection",
      features: [
        ...ring.slice(0, 4).map((c, i) => ({ type: "Feature" as const, properties: { role: "corner", i }, geometry: { type: "Point" as const, coordinates: c } })),
        { type: "Feature", properties: { role: "move" }, geometry: { type: "Point", coordinates: a.center } },
      ],
    });
  }, [setData]);

  const syncPreview = useCallback(() => {
    const P = latest.current;
    const pv = P.preview;
    const fc = (fs: unknown[] | undefined, on = true): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features: on && fs ? (fs as GeoJSON.Feature[]) : [] });
    setData("ts-contours", fc(pv?.contours, P.layers.contours));
    setData("ts-buildings", fc(pv?.buildings, P.layers.buildings));
    setData("ts-solids", fc(pv?.solids, P.layers.buildings));
    setData("ts-lines", fc(pv?.lines));
    setData("ts-areas", fc(pv?.areas));
    // the 2D map shows mapped trees only; generated woodland (tens of thousands of points) is drawn in 3D
    setData("ts-trees", fc(pv?.trees.filter((f) => !f.properties.gen), P.layers.trees));
    // the scene only contains the kinds of trees whose layers are on
    const trees: TreeInstance[] = (P.layers.trees || P.layers.woodTrees) && pv ? pv.trees.flatMap((f) => {
      if (f.geometry.type !== "Point") return [];
      const [lng, lat] = f.geometry.coordinates;
      return [{ lng, lat, z: Number(f.properties.z) || 0, height: Number(f.properties.height) || 8 }];
    }) : [];
    treeLayer.setTrees(trees);
    bridgeLayer.setBridges(pv?.bridges ?? []);
    // flat water in the 3D view: reload the elevation tiles when the levels change
    const map = mapRef.current;
    if (setDemWater(pv?.water ?? []) && map) {
      for (const id of ["ts-dem", "ts-dem-3d"]) (map.getSource(id) as unknown as { setTiles?: (t: string[]) => void } | undefined)?.setTiles?.([demTileUrl()]);
    }
  }, [setData, treeLayer, bridgeLayer]);

  const syncSections = useCallback(() => {
    const P = latest.current;
    setData("ts-sections", { type: "FeatureCollection", features: P.sections.map((s) => ({ type: "Feature", properties: { id: s.id, active: s.id === P.activeSection }, geometry: { type: "LineString", coordinates: [s.a, s.b] } })) });
    setData("ts-section-ends", {
      type: "FeatureCollection",
      features: P.sections.flatMap((s) => [
        { type: "Feature" as const, properties: { id: s.id, label: s.name, active: s.id === P.activeSection }, geometry: { type: "Point" as const, coordinates: s.a } },
        { type: "Feature" as const, properties: { id: s.id, label: s.name + "′", active: s.id === P.activeSection }, geometry: { type: "Point" as const, coordinates: s.b } },
      ]),
    });
  }, [setData]);

  const sync3d = useCallback(() => {
    const map = mapRef.current;
    const P = latest.current;
    if (!map || !map.getLayer("ts-buildings")) return;
    map.setLayoutProperty("ts-buildings", "visibility", P.view3d ? "none" : "visible");
    map.setLayoutProperty("ts-buildings-3d", "visibility", P.view3d ? "visible" : "none");
    map.setLayoutProperty("ts-trees", "visibility", P.view3d ? "none" : "visible");
    // in 3D, roads on bridges are drawn as decks and roads in tunnels are underground; the basemap's
    // own bridge and tunnel lines would be draped over valleys and rivers, so they are hidden too
    map.setFilter("ts-lines", P.view3d ? ["!", ["any", ["has", "bridge"], ["has", "tunnel"]]] : null);
    for (const l of map.getStyle()?.layers ?? []) {
      // (road_area_pattern holds the outlines of bridges, mapped as areas, among other paved areas)
      if (/^road_area_pattern$/.test(l.id)) map.setLayoutProperty(l.id, "visibility", P.view3d ? "none" : "visible");
      if ((l as { "source-layer"?: string })["source-layer"] !== "transportation" || (l.type !== "line" && l.type !== "fill")) continue;
      if (!baseFilters.current.has(l.id)) baseFilters.current.set(l.id, (map.getFilter(l.id) as FilterSpecification | undefined) ?? null);
      const orig = baseFilters.current.get(l.id) ?? null;
      if (!P.view3d) { map.setFilter(l.id, orig); continue; }
      // styles mix the legacy filter syntax and expressions; the added condition must match the original's
      const expression = !!orig && /\["(get|geometry-type|match|case|coalesce|literal)"/.test(JSON.stringify(orig));
      const solid = (expression ? ["!", ["in", ["get", "brunnel"], ["literal", ["bridge", "tunnel"]]]] : ["!in", "brunnel", "bridge", "tunnel"]) as FilterSpecification;
      map.setFilter(l.id, orig ? (["all", orig, solid] as FilterSpecification) : solid);
    }
    treeLayer.setView(P.view3d, P.exaggeration);
    bridgeLayer.setView(P.view3d, P.exaggeration);
    if (P.view3d) map.setTerrain({ source: "ts-dem-3d", exaggeration: P.exaggeration });
    else map.setTerrain(null);
  }, [treeLayer, bridgeLayer]);

  const syncCircle = useCallback(() => {
    const c = latest.current.circle;
    setData("ts-circle", c && c.length > 3 ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: c } } : EMPTY);
  }, [setData]);

  /** Imported files: one source per file; fill, line, point and text layers under the area outline. */
  const syncImports = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer("ts-area-line")) return;
    const list = latest.current.imports ?? [];
    const ids = new Set(list.map((i) => i.id));
    for (const l of map.getStyle()?.layers ?? []) {
      const m = /^imp-(.+)-(fill|line|pt|txt)$/.exec(l.id);
      if (m && !ids.has(m[1])) map.removeLayer(l.id);
    }
    for (const id of [...importData.current.keys()]) if (!ids.has(id)) { if (map.getSource(`imp-${id}`)) map.removeSource(`imp-${id}`); importData.current.delete(id); }
    for (const imp of list) {
      const src = `imp-${imp.id}`;
      // tiles up to zoom 22, so texts sized in metres keep growing as you zoom in
      if (!map.getSource(src)) { map.addSource(src, { type: "geojson", data: imp.fc, maxzoom: 22 }); importData.current.set(imp.id, imp.fc); }
      else if (importData.current.get(imp.id) !== imp.fc) { (map.getSource(src) as GeoJSONSource).setData(imp.fc); importData.current.set(imp.id, imp.fc); }
      const entries = Object.entries(imp.colors);
      // DXF colour 7 is white on a dark screen; on the map it is drawn dark
      const own: unknown = ["match", ["coalesce", ["get", "color"], ""], "#ffffff", "#1f2328", "", "#d0632f", ["get", "color"]];
      const color = (entries.length ? ["match", ["get", "layer"], ...entries.flat(), own] : own) as never;
      const shown = (["!", ["in", ["get", "layer"], ["literal", imp.hidden]]]) as unknown[];
      const of = (t: string) => ["all", ["==", ["geometry-type"], t], shown] as never;
      const k0 = 256 / (40075016.686 * Math.cos((imp.lat * Math.PI) / 180));
      const before = map.getLayer("ts-area-line") ? "ts-area-line" : undefined;
      const add = (spec: AddLayerObject) => { if (!map.getLayer(spec.id)) map.addLayer(spec, before); };
      add({ id: `${src}-fill`, type: "fill", source: src, filter: of("Polygon"), paint: { "fill-color": color, "fill-opacity": ["case", ["==", ["get", "entity"], "HATCH"], 0.5, 0.14] as never } });
      add({ id: `${src}-line`, type: "line", source: src, filter: ["all", ["!=", ["geometry-type"], "Point"], shown] as never, paint: { "line-color": color, "line-width": 1.4 } });
      add({ id: `${src}-pt`, type: "circle", source: src, filter: ["all", of("Point"), ["!", ["has", "text"]]] as never, paint: { "circle-radius": 3, "circle-color": color, "circle-stroke-color": "#ffffff", "circle-stroke-width": 1 } });
      add({
        id: `${src}-txt`, type: "symbol", source: src, filter: ["all", of("Point"), ["has", "text"]] as never,
        layout: {
          "text-field": ["get", "text"], "text-font": ["Noto Sans Regular"], "text-allow-overlap": true, "text-ignore-placement": true,
          "text-size": ["interpolate", ["exponential", 2], ["zoom"], 0, ["*", ["get", "h"], k0 * 1.3], 24, ["*", ["get", "h"], k0 * 1.3 * 2 ** 24]] as never,
          "text-rotate": ["*", -1, ["get", "rot"]] as never, "text-rotation-alignment": "map", "text-anchor": "bottom-left",
        },
        paint: { "text-color": color, "text-halo-color": "#ffffff", "text-halo-width": 1 },
      });
      for (const t of ["fill", "line", "pt", "txt"]) {
        const lid = `${src}-${t}`;
        map.setLayoutProperty(lid, "visibility", imp.visible ? "visible" : "none");
        map.setFilter(lid, t === "fill" ? of("Polygon") : t === "line" ? (["all", ["!=", ["geometry-type"], "Point"], shown] as never) : t === "pt" ? (["all", of("Point"), ["!", ["has", "text"]]] as never) : (["all", of("Point"), ["has", "text"]] as never));
        if (t === "fill") { map.setPaintProperty(lid, "fill-color", color); map.setPaintProperty(lid, "fill-opacity", ["case", ["==", ["get", "entity"], "HATCH"], 0.5 * imp.opacity, 0.14 * imp.opacity] as never); }
        if (t === "line") { map.setPaintProperty(lid, "line-color", color); map.setPaintProperty(lid, "line-opacity", imp.opacity); }
        if (t === "pt") { map.setPaintProperty(lid, "circle-color", color); map.setPaintProperty(lid, "circle-opacity", imp.opacity); }
        if (t === "txt") { map.setPaintProperty(lid, "text-color", color); map.setPaintProperty(lid, "text-opacity", imp.opacity); }
      }
    }
  }, []);

  /** The measure tool's shape and the numbers for the readout. */
  const syncMeasure = useCallback((cursor?: LngLat) => {
    const m = measure.current;
    const pts = m.pts;
    const feats: GeoJSON.Feature[] = [];
    if (pts.length >= 2 || (pts.length === 1 && cursor)) {
      const path = !m.done && cursor ? [...pts, cursor] : pts;
      if (m.closed) feats.push({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...pts, pts[0]]] } });
      else feats.push({ type: "Feature", properties: { preview: !m.done && !!cursor }, geometry: { type: "LineString", coordinates: path } });
    }
    setData("ts-measure", { type: "FeatureCollection", features: feats });
    setData("ts-measure-pts", { type: "FeatureCollection", features: pts.map((p) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p } })) });
    const P = latest.current;
    if (!pts.length) { P.onMeasure?.(null); return; }
    const live = !m.done && cursor ? [...pts, cursor] : pts;
    P.onMeasure?.({ points: pts.length, length: pathLength(live), closed: m.closed, area: m.closed ? polygonArea(pts) : live.length >= 3 ? polygonArea(live) : 0, perimeter: m.closed ? pathLength(pts, true) : 0 });
  }, [setData]);

  /** Corners (role v) and side midpoints (role m) to drag while editing the parcel. */
  const syncCornerHandles = useCallback((ring: LngLat[] | null) => {
    if (!ring || latest.current.mode !== "edit-parcel") { setData("ts-parcel-handles", EMPTY); return; }
    const features: GeoJSON.Feature[] = [];
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      features.push({ type: "Feature", properties: { role: "m", i }, geometry: { type: "Point", coordinates: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] } });
    });
    ring.forEach((p, i) => features.push({ type: "Feature", properties: { role: "v", i }, geometry: { type: "Point", coordinates: p } }));
    setData("ts-parcel-handles", { type: "FeatureCollection", features });
  }, [setData]);

  const syncParcel = useCallback(() => {
    const p = latest.current.parcel;
    setData("ts-parcel", p ? { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...p.ring, p.ring[0]]] } } : EMPTY);
    setData("ts-buildable", p ? { type: "FeatureCollection", features: p.buildable.map((poly) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: poly.map((r) => [...r, r[0]]) } })) } : EMPTY);
    setData("ts-parcel-edges", p ? { type: "FeatureCollection", features: p.edges.map((e) => ({ type: "Feature", properties: { front: e.front, label: e.label }, geometry: { type: "LineString", coordinates: [e.a, e.b] } })) } : EMPTY);
    syncCornerHandles(p?.ring ?? null);
  }, [setData, syncCornerHandles]);

  /** The parcel while a corner moves: outline and handles only, without the side labels. */
  const syncParcelDraft = useCallback((ring: LngLat[]) => {
    setData("ts-parcel", { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] } });
    setData("ts-parcel-edges", { type: "FeatureCollection", features: ring.map((a, i) => ({ type: "Feature", properties: { front: false, label: "" }, geometry: { type: "LineString", coordinates: [a, ring[(i + 1) % ring.length]] } })) });
    setData("ts-buildable", EMPTY);
    syncCornerHandles(ring);
  }, [setData, syncCornerHandles]);

  const syncBuildingStyle = useCallback(() => {
    const map = mapRef.current;
    const P = latest.current;
    if (!map || !map.getLayer("ts-buildings")) return;
    const mode = P.buildingMode ?? "plain";
    const hidden = classesFor(mode).length ? (P.buildingHidden ?? []) : [];
    const filter = (hidden.length ? ["!", ["in", ["get", `b_${mode}`], ["literal", hidden]]] : null) as FilterSpecification | null;
    map.setPaintProperty("ts-buildings", "fill-color", buildingColor(mode, P.dark, false, P.selectedBuilding) as never);
    map.setPaintProperty("ts-buildings", "fill-outline-color", mode === "plain" ? (P.dark ? "#9aa3b1" : "#30343a") : (P.dark ? "#2b2f36" : "#ffffff"));
    map.setPaintProperty("ts-buildings-3d", "fill-extrusion-color", buildingColor(mode, P.dark, true, P.selectedBuilding) as never);
    map.setFilter("ts-buildings", filter);
    map.setFilter("ts-buildings-3d", filter);
    map.setFilter("ts-building-sel", ["==", ["get", "id"], P.selectedBuilding ?? ""]);
    map.setLayoutProperty("ts-building-sel", "visibility", P.view3d ? "none" : "visible");
  }, []);

  const syncAll = useCallback(() => {
    syncBuildingStyle();
    syncParcel();
    syncArea(latest.current.area);
    syncPreview();
    syncSections();
    syncCircle();
    syncImports();
    syncMeasure();
    sync3d();
  }, [syncArea, syncPreview, syncSections, syncCircle, syncImports, syncMeasure, sync3d, syncParcel, syncBuildingStyle]);

  // create the map once
  useEffect(() => {
    if (!box.current) return;
    const P = latest.current;
    configureWorker();
    registerDemProtocol();
    const map = new MlMap({
      container: box.current,
      style: styleFor(P),
      center: P.area?.center ?? [12, 30],
      zoom: P.area ? 13 : 1.6,
      attributionControl: { compact: true },
      maxPitch: 75,
      dragRotate: true,
      fadeDuration: 0,
    });
    mapRef.current = map;
    setMapReady(map);
    map.addControl(new NavigationControl({ visualizePitch: true }), "top-right");
    map.addControl(new ScaleControl({ unit: "metric", maxWidth: 120 }), "bottom-left");
    map.on("style.load", addOverlays);
    if (P.area) {
      const c = new Projector(P.area).cornersLngLat();
      const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
      map.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: 80, duration: 0 });
    }
    let lastMove = 0;
    map.on("mousemove", (e: MapMouseEvent) => {
      const now = performance.now();
      if (now - lastMove > 90) { lastMove = now; latest.current.onCursor([e.lngLat.lng, e.lngLat.lat]); }
    });
    map.on("mouseout", () => latest.current.onCursor(null));

    const canvas = map.getCanvasContainer();
    const ll = (e: MapMouseEvent): LngLat => [e.lngLat.lng, e.lngLat.lat];

    const cornerAt = (e: MapMouseEvent) => (map.getLayer("ts-parcel-handles") ? map.queryRenderedFeatures([[e.point.x - 7, e.point.y - 7], [e.point.x + 7, e.point.y + 7]], { layers: ["ts-parcel-handles"] }) : [])
      .sort((a, b) => (a.properties?.role === "v" ? -1 : 1) - (b.properties?.role === "v" ? -1 : 1))[0];
    map.on("mousedown", (e: MapMouseEvent) => {
      const P2 = latest.current;
      if (e.originalEvent.button !== 0) return;
      if (P2.mode === "edit-parcel" && P2.parcel) {
        const hit = cornerAt(e);
        if (!hit) return;
        e.preventDefault();
        map.dragPan.disable();
        const ring = [...P2.parcel.ring];
        const i = Number(hit.properties?.i ?? 0);
        if (hit.properties?.role === "m") {
          ring.splice(i + 1, 0, ll(e));
          cornerDrag.current = { i: i + 1, ring, change: { insert: i + 1 }, moved: true };
          syncParcelDraft(ring);
        } else cornerDrag.current = { i, ring, change: {}, moved: false };
        return;
      }
      if (P2.mode === "draw-area") {
        e.preventDefault();
        map.dragPan.disable();
        drag.current = { kind: "draw", start: ll(e) };
        return;
      }
      if (P2.mode === "idle" && P2.area && map.getLayer("ts-handles")) {
        const hit = map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], { layers: ["ts-handles"] })[0];
        if (!hit) return;
        e.preventDefault();
        map.dragPan.disable();
        const corners = new Projector(P2.area).cornersLngLat();
        if (hit.properties?.role === "move") {
          drag.current = { kind: "move", start: ll(e), offset: [P2.area.center[0] - e.lngLat.lng, P2.area.center[1] - e.lngLat.lat], area: P2.area };
        } else {
          const i = Number(hit.properties?.i ?? 0);
          drag.current = { kind: "corner", start: ll(e), fixed: corners[(i + 2) % 4], area: P2.area };
        }
      }
    });
    map.on("mousemove", (e: MapMouseEvent) => {
      const d = drag.current;
      const P2 = latest.current;
      const c = cornerDrag.current;
      if (c) {
        c.ring[c.i] = ll(e);
        c.moved = true;
        syncParcelDraft(c.ring);
        return;
      }
      if (P2.mode === "edit-parcel") {
        const hit = cornerAt(e);
        canvas.style.cursor = hit ? (hit.properties?.role === "v" ? "move" : "copy") : "";
        return;
      }
      if (d) {
        let a: Area;
        if (d.kind === "move") a = { ...d.area!, center: [e.lngLat.lng + d.offset![0], e.lngLat.lat + d.offset![1]] };
        else a = areaFromCorners(d.kind === "draw" ? d.start : d.fixed!, ll(e));
        syncArea(clampArea(a));
        return;
      }
      if ((P2.mode === "measure" || P2.mode === "draw-parcel") && measure.current.pts.length && !measure.current.done) syncMeasure(ll(e));
      if (P2.mode === "draw-section" && sectionStart.current) {
        setData("ts-draft", { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [sectionStart.current, ll(e)] } });
      }
      if (P2.mode === "idle" && map.getLayer("ts-handles")) {
        const hit = map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], { layers: ["ts-handles"] })[0];
        canvas.style.cursor = hit ? (hit.properties?.role === "move" ? "move" : "nwse-resize") : "";
      }
    });
    const finish = (e: MapMouseEvent) => {
      const corner = cornerDrag.current;
      if (corner) {
        cornerDrag.current = null;
        map.dragPan.enable();
        if (corner.moved) latest.current.onParcelEdit?.(corner.ring, corner.change);
        return;
      }
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      map.dragPan.enable();
      let a: Area;
      if (d.kind === "move") a = { ...d.area!, center: [e.lngLat.lng + d.offset![0], e.lngLat.lat + d.offset![1]] };
      else a = areaFromCorners(d.kind === "draw" ? d.start : d.fixed!, ll(e));
      if (d.kind === "draw" && (a.width < 20 || a.height < 20)) { syncArea(latest.current.area); return; }
      const c = clampArea(a);
      latest.current.onAreaChange(c);
      if (d.kind === "draw") latest.current.onModeDone();
    };
    map.on("mouseup", finish);
    // a hand over buildings that can be picked (other tools keep their own cursors)
    map.on("mousemove", (e: MapMouseEvent) => {
      const P2 = latest.current, canvas = map.getCanvas();
      if (P2.mode !== "idle" || !P2.onBuildingClick) return;
      const layer = P2.view3d ? "ts-buildings-3d" : "ts-buildings";
      const over = !!map.getLayer(layer) && map.queryRenderedFeatures(e.point, { layers: [layer] }).length > 0;
      if (over && !canvas.style.cursor) canvas.style.cursor = "pointer";
      else if (!over && canvas.style.cursor === "pointer") canvas.style.cursor = "";
    });
    map.on("click", (e: MapMouseEvent) => {
      const P2 = latest.current;
      if (P2.mode === "pick-parcel") {
        const layers = (map.getStyle()?.layers ?? []).filter((l) => /^imp-.+-fill$/.test(l.id) && map.getLayoutProperty(l.id, "visibility") !== "none").map((l) => l.id);
        const hit = layers.length ? map.queryRenderedFeatures(e.point, { layers }).find((f) => f.geometry.type === "Polygon") : undefined;
        if (!hit) { P2.onPickPolygon?.(null); return; }
        const imp = (P2.imports ?? []).find((i) => `imp-${i.id}` === hit.source);
        // the full-precision ring from the file, not the tiled copy the map drew
        const id = hit.id;
        const src = imp?.fc.features.find((f) => f.id === id && f.geometry.type === "Polygon");
        const ring = ((src?.geometry ?? hit.geometry) as GeoJSON.Polygon).coordinates[0].slice(0, -1) as LngLat[];
        P2.onPickPolygon?.({ ring, label: `${imp?.name ?? "Imported file"} · ${String(hit.properties?.layer ?? "")}` });
        return;
      }
      if (P2.mode === "measure" || P2.mode === "draw-parcel") {
        const m = measure.current;
        if (m.done) { m.pts = []; m.done = false; m.closed = false; }
        const p = ll(e);
        // clicking the first point again closes an area
        if (m.pts.length >= 3) {
          const first = map.project(m.pts[0] as LngLatLike);
          if (Math.hypot(first.x - e.point.x, first.y - e.point.y) < 10) {
            if (P2.mode === "draw-parcel") { const ring = [...m.pts]; measure.current = { pts: [], done: false, closed: false }; syncMeasure(); P2.onPolygonDone?.(ring); return; }
            m.closed = true; m.done = true; syncMeasure(); return;
          }
        }
        const last = m.pts[m.pts.length - 1];
        if (!last || distance(last, p) > 0.01) m.pts.push(p);
        syncMeasure(p);
        return;
      }
      if (P2.mode === "draw-section") {
        if (!sectionStart.current) { sectionStart.current = ll(e); return; }
        const a = sectionStart.current;
        sectionStart.current = null;
        setData("ts-draft", EMPTY);
        P2.onSectionCreate(a, ll(e));
        P2.onModeDone();
        return;
      }
      if (P2.mode === "idle" && map.getLayer("ts-sections")) {
        const hit = map.queryRenderedFeatures([[e.point.x - 5, e.point.y - 5], [e.point.x + 5, e.point.y + 5]], { layers: ["ts-sections", "ts-section-ends"] })[0];
        if (hit?.properties?.id) { P2.onSectionClick(String(hit.properties.id)); return; }
        // a building: the nearest one under the pointer, in whichever view is shown
        if (P2.onBuildingClick) {
          const layer = P2.view3d ? "ts-buildings-3d" : "ts-buildings";
          const b = map.getLayer(layer) ? map.queryRenderedFeatures(e.point, { layers: [layer] })[0] : undefined;
          P2.onBuildingClick(b?.properties?.id ? String(b.properties.id) : null);
        }
      }
    });
    map.on("dblclick", (e: MapMouseEvent) => {
      const mode = latest.current.mode;
      if (mode === "edit-parcel") {
        // double-clicking a corner removes it (a parcel keeps at least three)
        e.preventDefault();
        const ring = latest.current.parcel?.ring;
        const hit = cornerAt(e);
        if (!ring || !hit || hit.properties?.role !== "v" || ring.length <= 3) return;
        const i = Number(hit.properties.i);
        latest.current.onParcelEdit?.(ring.filter((_, j) => j !== i), { remove: i });
        return;
      }
      if (mode !== "measure" && mode !== "draw-parcel") return;
      e.preventDefault();
      const m = measure.current;
      if (mode === "draw-parcel") {
        if (m.pts.length >= 3) { const ring = [...m.pts]; measure.current = { pts: [], done: false, closed: false }; syncMeasure(); latest.current.onPolygonDone?.(ring); }
        return;
      }
      // the double-click's two clicks added the same point twice at most; finish the line there
      if (m.pts.length >= 2) { m.done = true; syncMeasure(); }
    });
    // imagery status for the comparison labels, and the view for metadata lookups
    const failures = new Map<string, number>();
    map.on("error", (e) => {
      const id = (e as unknown as { sourceId?: string }).sourceId;
      if (id === COMPARE_A || id === COMPARE_B) { failures.set(id, (failures.get(id) ?? 0) + 1); report(); return; }
      // any listener stops MapLibre's own logging; keep it for everything but compared imagery
      console.error((e as unknown as { error?: unknown }).error ?? e);
    });
    let lastReport = "";
    const report = () => {
      const cb = latest.current.onImageryStatus;
      if (!cb || !latest.current.compare) return;
      const st = (id: string): ImageryStatus => ({ loading: !!map.getSource(id) && !map.isSourceLoaded(id), failed: failures.get(id) ?? 0 });
      const s = { a: st(COMPARE_A), b: st(COMPARE_B) };
      const key = JSON.stringify(s);
      if (key !== lastReport) { lastReport = key; cb(s); }
    };
    map.on("sourcedata", report);
    map.on("idle", report);
    map.on("style.load", () => { failures.clear(); report(); });
    const view = () => {
      const b = map.getBounds(), c = map.getCenter();
      // the camera, readable by tests and tools: "lng,lat,zoom"
      map.getContainer().dataset.camera = `${c.lng.toFixed(5)},${c.lat.toFixed(5)},${map.getZoom().toFixed(2)}`;
      latest.current.onViewChange?.({ center: [c.lng, c.lat], zoom: map.getZoom(), bounds: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] });
    };
    map.on("moveend", view);
    map.once("load", view);
    return () => { map.remove(); mapRef.current = null; setMapReady(null); };
  }, [addOverlays, setData, syncArea, syncMeasure, syncParcelDraft]);

  // basemap / theme / satellite provider / comparison
  const cmp = props.compare;
  const styleKey = cmp
    ? `cmp:${cmp.mode}:${props.dark}:${cmp.a.id}:${cmp.a.tiles[0]}:${cmp.mode === "swipe" ? `${cmp.b.id}:${cmp.b.tiles[0]}` : ""}`
    : `${props.basemap}:${props.dark}:${props.basemap === "satellite" ? props.satellite?.tiles[0] ?? "" : ""}`;
  const lastStyle = useRef(styleKey);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || lastStyle.current === styleKey) return;
    lastStyle.current = styleKey;
    // a full reload (no diff) so "style.load" fires and our overlays are added back
    map.setStyle(styleFor(latest.current), { diff: false });
  }, [styleKey]);
  // moving the divider only repaints: the clip reads the position on the next frame
  useEffect(() => {
    splitRef.current = props.compare?.split ?? 0.5;
    mapRef.current?.triggerRepaint();
  }, [props.compare?.split]);

  useEffect(() => { syncArea(props.area); }, [props.area, syncArea]);
  useEffect(() => { syncPreview(); }, [props.preview, props.layers, syncPreview]);
  useEffect(() => { syncBuildingStyle(); }, [props.buildingMode, props.buildingHidden, props.selectedBuilding, props.view3d, props.dark, syncBuildingStyle]);
  useEffect(() => { syncSections(); }, [props.sections, props.activeSection, syncSections]);
  useEffect(() => { syncCircle(); }, [props.circle, syncCircle]);
  useEffect(() => { syncImports(); }, [props.imports, syncImports]);
  useEffect(() => { syncParcel(); }, [props.parcel, syncParcel]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    sync3d();
    map.easeTo({ pitch: props.view3d ? 62 : 0, bearing: props.view3d ? map.getBearing() || -20 : 0, duration: 700 });
  }, [props.view3d, sync3d]);
  useEffect(() => {
    if (props.view3d) mapRef.current?.setTerrain({ source: "ts-dem-3d", exaggeration: props.exaggeration });
    treeLayer.setView(props.view3d, props.exaggeration);
    bridgeLayer.setView(props.view3d, props.exaggeration);
  }, [props.exaggeration, props.view3d, treeLayer, bridgeLayer]);

  // cursor + escape handling per mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvasContainer().style.cursor = props.mode === "idle" || props.mode === "edit-parcel" ? "" : "crosshair";
    syncCornerHandles(latest.current.parcel?.ring ?? null);
    if (props.mode !== "draw-section") { sectionStart.current = null; setData("ts-draft", EMPTY); }
    if (props.mode === "draw-area") map.dragPan.disable(); else if (!drag.current) map.dragPan.enable();
    const drawing = props.mode === "measure" || props.mode === "draw-parcel";
    if (drawing || props.mode === "edit-parcel") map.doubleClickZoom.disable(); else map.doubleClickZoom.enable();
    if (!drawing && measure.current.pts.length) { measure.current = { pts: [], done: false, closed: false }; syncMeasure(); }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && latest.current.mode !== "idle") {
        sectionStart.current = null; drag.current = null; cornerDrag.current = null; setData("ts-draft", EMPTY); map.dragPan.enable(); syncArea(latest.current.area); latest.current.onModeDone();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.mode, setData, syncArea, syncMeasure, syncCornerHandles]);

  useImperativeHandle(ref, () => ({
    fitArea(a: Area) {
      const c = new Projector(a).cornersLngLat();
      const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
      mapRef.current?.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], { padding: { top: 80, bottom: 80, left: 80, right: 80 }, duration: 900 });
    },
    fitBox(b: [number, number, number, number]) {
      mapRef.current?.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: 80, duration: 900, maxZoom: 19 });
    },
    flyTo(c: LngLat, zoom = 14) { mapRef.current?.flyTo({ center: c as LngLatLike, zoom, duration: 1200 }); },
    viewArea() {
      const map = mapRef.current;
      if (!map) return null;
      const b = map.getBounds();
      const inset = 0.08;
      const w = b.getEast() - b.getWest(), h = b.getNorth() - b.getSouth();
      return clampArea(areaFromCorners([b.getWest() + w * inset, b.getSouth() + h * inset], [b.getEast() - w * inset, b.getNorth() - h * inset]));
    },
  }), []);

  // MapLibre's stylesheet sets `.maplibregl-map { position: relative }` outside any
  // cascade layer, which beats Tailwind utilities; so position a wrapper instead.
  const side = props.compare?.mode === "side";
  return (
    <div className="absolute inset-0 flex flex-col md:flex-row">
      <div className={side ? "relative h-1/2 w-full md:h-full md:w-1/2" : "relative h-full w-full"}>
        <div ref={box} className="h-full w-full" role="application" aria-label="Map. Use the side panel to set the area; drag the orange handles to resize." />
      </div>
      {side && props.compare && (
        <div className="relative h-1/2 w-full border-t-2 border-fg md:h-full md:w-1/2 md:border-l-2 md:border-t-0" data-testid="compare-side">
          <SideMap main={mapReady} provider={props.compare.b} dark={props.dark} />
        </div>
      )}
    </div>
  );
});
