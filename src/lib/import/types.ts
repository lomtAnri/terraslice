import type { XY } from "../geo/types";

/**
 * A feature read from a user file, still in the file's own coordinates (drawing units for DXF,
 * degrees or metres for GeoJSON and KML). Reprojection to WGS 84 happens afterwards, once the
 * source coordinate system is known, so the original coordinates are never altered.
 */
export type SrcGeometry =
  | { type: "Point"; coordinates: XY }
  | { type: "LineString"; coordinates: XY[] }
  | { type: "Polygon"; coordinates: XY[][] };

export interface SrcFeature {
  /** DXF layer, KML folder, or the GeoJSON file's own name */
  layer: string;
  geometry: SrcGeometry;
  /** "#rrggbb" when the file gives one (entity colour, KML style) */
  color?: string;
  /** the DXF entity or source geometry type, e.g. LWPOLYLINE, ARC, Polygon */
  entity: string;
  /** text and its height (drawing units) and rotation (degrees anticlockwise) for TEXT, MTEXT and labels */
  text?: string;
  textHeight?: number;
  rotation?: number;
  /** attributes from GeoJSON properties or KML name and description */
  props?: Record<string, string | number | boolean | null>;
}

export type ImportFormat = "dxf" | "geojson" | "kml" | "kmz" | "shapefile";

export interface SrcLayer {
  name: string;
  color?: string;
  /** off or frozen in the drawing */
  off?: boolean;
}

export interface ParsedFile {
  format: ImportFormat;
  features: SrcFeature[];
  layers: SrcLayer[];
  /** drawing units from the file header, when stated */
  units?: Units;
  /** a coordinate system stated in the file (GeoJSON "crs", KML is always WGS 84) */
  crs?: ImportCrs;
  /** entity types that were not imported, with counts */
  unsupported: Record<string, number>;
  warnings: string[];
}

export type Units = "m" | "mm" | "cm" | "dm" | "km" | "in" | "ft" | "yd";
export const UNIT_METRES: Record<Units, number> = { m: 1, mm: 0.001, cm: 0.01, dm: 0.1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144 };
export const UNIT_NAMES: Record<Units, string> = { m: "metres", mm: "millimetres", cm: "centimetres", dm: "decimetres", km: "kilometres", in: "inches", ft: "feet", yd: "yards" };

/**
 * Where the file's coordinates are:
 * - wgs84: longitude and latitude in degrees;
 * - utm: a UTM zone on WGS 84, metres;
 * - epsg: a supported EPSG code (Web Mercator, UTM);
 * - local-sw / local-center: Terraslice's own local systems (origin at the area's south-west corner or
 *   centre, true north up), the same ones its exports use;
 * - proj4: any proj4 definition.
 */
export type ImportCrs =
  | { kind: "wgs84" }
  | { kind: "utm"; zone: number; south: boolean }
  | { kind: "epsg"; code: number }
  | { kind: "local-sw" }
  | { kind: "local-center" }
  /** any proj4 definition or WKT (a .prj file); `name` is shown when given */
  | { kind: "proj4"; def: string; name?: string };

export class ImportError extends Error {}
