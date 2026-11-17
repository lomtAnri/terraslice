/** Shared drawing style for every export: CAD layer names, ACI colours, and print colours/widths (mm). */
export interface LayerStyle {
  dxf: string;
  aci: number;
  stroke: string;
  width: number;
  fill?: string;
  dash?: number[];
  label: string;
}

export const STYLE = {
  boundary: { dxf: "AREA_BOUNDARY", aci: 1, stroke: "#d6452b", width: 0.35, dash: [4, 2], label: "Area boundary" },
  contourMinor: { dxf: "CONTOUR_MINOR", aci: 33, stroke: "#b07a4f", width: 0.12, label: "Contours" },
  contourIndex: { dxf: "CONTOUR_INDEX", aci: 31, stroke: "#8a4b1d", width: 0.3, label: "Index contours" },
  contourLabel: { dxf: "CONTOUR_LABELS", aci: 31, stroke: "#8a4b1d", width: 0, label: "Contour labels" },
  buildings: { dxf: "BUILDINGS", aci: 7, stroke: "#30343a", width: 0.18, fill: "#d9dce0", label: "Buildings" },
  roadMajor: { dxf: "ROADS_MAJOR", aci: 30, stroke: "#c8642c", width: 0.55, label: "Main roads" },
  roadMinor: { dxf: "ROADS_MINOR", aci: 8, stroke: "#6d7178", width: 0.35, label: "Streets" },
  paths: { dxf: "PATHS", aci: 9, stroke: "#8d9198", width: 0.18, dash: [1.2, 0.8], label: "Paths and tracks" },
  railways: { dxf: "RAILWAYS", aci: 6, stroke: "#5a4a78", width: 0.4, dash: [3, 1.5], label: "Railways" },
  waterways: { dxf: "WATERWAYS", aci: 5, stroke: "#3c7fc0", width: 0.35, label: "Rivers and streams" },
  water: { dxf: "WATER", aci: 4, stroke: "#6aa6da", width: 0.15, fill: "#d3e6f7", label: "Water" },
  vegetation: { dxf: "VEGETATION", aci: 3, stroke: "#8fb27a", width: 0.12, fill: "#e3eedb", label: "Vegetation" },
  trees: { dxf: "TREES", aci: 94, stroke: "#4f8a3a", width: 0.15, fill: "#cfe3c3", label: "Trees" },
  terrain: { dxf: "TERRAIN", aci: 8, stroke: "#8b8f96", width: 0.1, label: "Terrain" },
  buildings3d: { dxf: "BUILDINGS_3D", aci: 7, stroke: "#30343a", width: 0.1, label: "Buildings" },
  trees3d: { dxf: "TREES_3D", aci: 94, stroke: "#4f8a3a", width: 0.1, label: "Trees" },
  bridges3d: { dxf: "BRIDGES_3D", aci: 8, stroke: "#6d6a64", width: 0.1, label: "Bridges" },
  massing: { dxf: "PROPOSED_MASSING", aci: 30, stroke: "#c25b1f", width: 0.35, fill: "#f3c9a4", label: "Proposed massing" },
  massing3d: { dxf: "PROPOSED_MASSING_3D", aci: 30, stroke: "#c25b1f", width: 0.1, label: "Proposed massing" },
} satisfies Record<string, LayerStyle>;

export type StyleKey = keyof typeof STYLE;

const MAJOR = new Set(["motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link"]);
const PATHS = new Set(["footway", "path", "cycleway", "steps", "track", "bridleway", "pedestrian"]);

export function roadStyle(cls: string): StyleKey {
  if (MAJOR.has(cls)) return "roadMajor";
  if (PATHS.has(cls)) return "paths";
  return "roadMinor";
}

export const ATTRIBUTION =
  "Elevation: Mapterhorn (Copernicus GLO-30 © DLR e.V., Airbus Defence and Space, provided under COPERNICUS by the EU and ESA; national models) and Terrain Tiles on AWS. Map data © OpenStreetMap contributors, ODbL. Tree cover © ESA WorldCover 2021, CC BY 4.0.";

export const PAPER_MM: Record<string, [number, number]> = {
  A4: [210, 297],
  A3: [297, 420],
  A2: [420, 594],
  A1: [594, 841],
  A0: [841, 1189],
};

export const NICE_SCALES = [50, 100, 200, 250, 500, 1000, 1250, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000, 200000];

export function niceScaleAtLeast(s: number): number {
  for (const v of NICE_SCALES) if (v >= s - 1e-9) return v;
  return Math.ceil(s / 100000) * 100000;
}
