import type { DrapeOptions, SunModel } from "./geo/sun-model";
import type { Diagram, DiagramKind, DiagramOptions, SiteFigures } from "./geo/analysis";
import type { ParcelAnalysis } from "./geo/parcel";
import type { CoverGrid } from "./geo/landcover";
import type { SectionProfile } from "./geo/section";
import type { DemUrls } from "./geo/dem-source";
import type { Area, LngLat, OsmFeature } from "./geo/types";
import type { ExportFormat, Section, Settings } from "./settings";

export interface DemInfo {
  zoom: number;
  /** metres per DEM pixel at the area latitude */
  resolution: number;
  min: number;
  max: number;
  tiles: number;
  failedTiles: number;
  /** tiles that came with "no data" gaps, rebuilt from coarser elevation tiles */
  patchedTiles?: number;
  /** tiles that had to come from the fallback service (Terrain Tiles on AWS) */
  fallbackTiles?: number;
  source?: "mapterhorn" | "aws" | "mixed";
  /** zoom of the finest real elevation data used (below `zoom` where the area only has coarser data) */
  nativeZoom?: number;
}

export interface SceneStats {
  contours: number;
  indexContours: number;
  buildings: number;
  buildingsTagged: number;
  roads: number;
  railways: number;
  waterways: number;
  water: number;
  vegetation: number;
  trees: number;
  /** trees generated in woods and parks */
  standTrees: number;
  /** roads and railways on bridges (OSM ways) */
  bridges: number;
  minZ: number;
  maxZ: number;
  buildMs: number;
}

export interface PreviewFeature {
  type: "Feature";
  properties: Record<string, string | number | boolean>;
  geometry: { type: "LineString"; coordinates: LngLat[] } | { type: "Polygon"; coordinates: LngLat[][] } | { type: "Point"; coordinates: LngLat };
}
export interface Preview {
  contours: PreviewFeature[];
  /** footprints for the plan view */
  buildings: PreviewFeature[];
  /** 3D pieces with `base` and `top` (metres above ground) for the 3D view */
  solids: PreviewFeature[];
  lines: PreviewFeature[];
  areas: PreviewFeature[];
  /** points with `height` and ground elevation `z` (metres) */
  trees: PreviewFeature[];
  bridges: PreviewBridge[];
  /** water polygons and their surface elevation, to flatten the map's 3D terrain there */
  water: { level: number; rings: LngLat[][] }[];
}

/** A bridge deck for the 3D view: elevations in true metres, not exaggerated. */
export interface PreviewBridge {
  kind: "road" | "railway";
  cls: string;
  width: number;
  thickness: number;
  /** [lng, lat, deck top, ground, distance along] per point */
  coords: [number, number, number, number, number][];
  /** [lng, lat, distance along, ground] per pier */
  piers: [number, number, number, number][];
}

export interface FileOut { name: string; mime: string; data: ArrayBuffer }

export type EngineRequest =
  | { type: "dem"; area: Area; urls: DemUrls }
  | { type: "features"; features: OsmFeature[] }
  /** ESA WorldCover classes for the current area (null clears them) */
  | { type: "cover"; cover: CoverGrid | null }
  | { type: "mvt"; area: Area; tileJson?: string }
  | { type: "build"; settings: Settings }
  | { type: "profile"; section: Section; settings: Settings }
  | { type: "export"; title: string; settings: Settings; formats: ExportFormat[]; zip: boolean }
  | { type: "exportSection"; title: string; settings: Settings; section: Section; format: "dxf" | "svg" | "pdf" | "csv" }
  | { type: "sample"; points: LngLat[] }
  /** geometry and a plan image for the 3D sun study and the insolation sheet */
  | { type: "sunModel"; settings: Settings; drape: DrapeOptions }
  /** a new plan image for the sun study when its layers change */
  | { type: "sunDrape"; settings: Settings; drape: DrapeOptions }
  /** one site analysis diagram inside the circle */
  | { type: "diagram"; settings: Settings; kind: DiagramKind; options: DiagramOptions }
  /** the site inside the analysis circle for the 3D sketch */
  | { type: "sketchModel"; settings: Settings; radius: number; square?: boolean }
  /** areas and ratios inside the analysis frame */
  | { type: "figures"; settings: Settings; radius: number; square: boolean }
  /** the parcel with the streets, buildings and terrain around it (ring in local metres) */
  | { type: "parcel"; settings: Settings; ring: [number, number][] };

export type EngineResponse =
  | { type: "dem"; info: DemInfo }
  | { type: "features"; count: number }
  | { type: "cover"; ok: boolean }
  | { type: "mvt"; count: number }
  | { type: "build"; stats: SceneStats; preview: Preview }
  | { type: "profile"; profile: SectionProfile }
  | { type: "export"; files: FileOut[] }
  | { type: "exportSection"; file: FileOut }
  | { type: "sample"; heights: (number | null)[] }
  | { type: "sunModel"; model: SunModel }
  | { type: "sunDrape"; drape: ImageBitmap | null }
  | { type: "diagram"; diagram: Diagram }
  | { type: "sketchModel"; model: SunModel }
  | { type: "figures"; figures: SiteFigures }
  | { type: "parcel"; analysis: ParcelAnalysis };

export interface EngineEnvelope { id: number; req: EngineRequest }
export type EngineReply = { id: number; ok: true; res: EngineResponse } | { id: number; ok: false; error: string; code?: string }
  /** how far a long request has got (0–1), sent before its answer */
  | { id: number; progress: number };
