/** Longitude / latitude in degrees (WGS 84). */
export type LngLat = [number, number];
/** Planar coordinates in metres (local or projected). */
export type XY = [number, number];
export type XYZ = [number, number, number];

/** The export area: an axis-aligned rectangle in the local (true-north) plane around `center`. */
export interface Area {
  center: LngLat;
  /** east–west size in metres */
  width: number;
  /** north–south size in metres */
  height: number;
}

export type FeatureKind = "building" | "road" | "railway" | "waterway" | "water" | "vegetation" | "tree" | "landuse";

export type OsmGeometry =
  | { type: "Point"; coordinates: LngLat }
  | { type: "LineString"; coordinates: LngLat[] }
  | { type: "Polygon"; coordinates: LngLat[][] }
  | { type: "MultiPolygon"; coordinates: LngLat[][][] };

/** A normalised OpenStreetMap feature as returned by /api/osm. */
export interface OsmFeature {
  id: string;
  kind: FeatureKind;
  /** sub-class, e.g. road "primary", vegetation "forest", building "house" */
  cls: string;
  name?: string;
  /** building height above ground in metres, if tagged */
  height?: number;
  /** building:min_height in metres, if tagged */
  minHeight?: number;
  levels?: number;
  /** building:min_level, if tagged (converted with the level height when min_height is missing) */
  minLevel?: number;
  /** an OSM `building:part`: a 3D piece of a building whose outline is drawn separately */
  part?: boolean;
  /** an outline whose 3D shape comes from its parts (vector tiles mark these with hide_3d) */
  outline?: boolean;
  /** a road or railway on a bridge */
  bridge?: boolean;
  /** a road or railway in a tunnel (hidden in 3D views) */
  tunnel?: boolean;
  /** OSM `layer` (vertical order of crossing ways), when not 0 */
  layer?: number;
  /** tagged carriageway width in metres */
  width?: number;
  /** number of lanes, when tagged */
  lanes?: number;
  /** one carriageway of a dual road (or any one-way road) */
  oneway?: boolean;
  /** OSM bridge:structure (suspension, arch, beam…) */
  structure?: string;
  /** what a building is used for, from building:use, amenity, shop, office or tourism */
  use?: string;
  /** year a building was completed, from start_date */
  year?: number;
  geom: OsmGeometry;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}
