import proj4 from "proj4";
import { Projector, utmFor } from "../geo/projection";
import type { Area, LngLat, XY } from "../geo/types";
import { parseDxf } from "./dxf";
import { parseGeoJson } from "./geojson";
import { parseKml, parseKmz } from "./kml";
import { isShapePart, parseShapefile, shapeParts, zipEntries } from "./shapefile";
import { ImportError, UNIT_METRES, type ImportCrs, type ImportFormat, type ParsedFile, type Units } from "./types";

export * from "./types";

export const IMPORT_ACCEPT = ".dxf,.geojson,.json,.kml,.kmz,.shp,.dbf,.prj,.cpg,.shx,.zip";
export { isShapePart } from "./shapefile";
/** Largest file read in the browser. */
export const MAX_IMPORT_BYTES = 80 * 1024 * 1024;

export function formatOf(name: string): ImportFormat | null {
  const ext = name.toLowerCase().split(".").pop();
  return ext === "dxf" ? "dxf" : ext === "geojson" || ext === "json" ? "geojson" : ext === "kml" ? "kml" : ext === "kmz" ? "kmz" : ext === "shp" || ext === "zip" ? "shapefile" : null;
}

/**
 * Loose shapefile parts chosen together (.shp with its .dbf, .prj, .cpg) packed into one .zip per
 * import, so a layer is kept, saved and reopened as a single file. Other files pass through.
 */
export async function bundleShapefiles(files: File[]): Promise<{ name: string; size: number; read: () => Promise<Uint8Array> }[]> {
  const { zipSync } = await import("fflate");
  const loose = files.filter((f) => isShapePart(f.name));
  const out = files.filter((f) => !isShapePart(f.name)).map((f) => ({ name: f.name, size: f.size, read: async () => new Uint8Array(await f.arrayBuffer()) }));
  const groups = new Map<string, File[]>();
  for (const f of loose) { const base = f.name.replace(/\.[^.]+$/, ""); groups.set(base, [...(groups.get(base) ?? []), f]); }
  for (const [base, parts] of groups) {
    if (!parts.some((f) => /\.shp$/i.test(f.name))) { out.push({ name: parts[0].name, size: parts[0].size, read: async () => new Uint8Array(await parts[0].arrayBuffer()) }); continue; }
    if (parts.length === 1) { out.push({ name: parts[0].name, size: parts[0].size, read: async () => new Uint8Array(await parts[0].arrayBuffer()) }); continue; }
    const size = parts.reduce((s, f) => s + f.size, 0);
    out.push({ name: `${base}.zip`, size, read: async () => {
      const entries: Record<string, Uint8Array> = {};
      for (const f of parts) entries[f.name] = new Uint8Array(await f.arrayBuffer());
      return zipSync(entries, { level: 0 });
    } });
  }
  return out;
}

/** Read a file's bytes into features in its own coordinates. */
export function parseFile(name: string, bytes: Uint8Array): ParsedFile {
  const format = formatOf(name);
  const base = name.replace(/\.[^.]+$/, "") || "Imported";
  if (format === "kmz") return parseKmz(bytes, base);
  if (format === "shapefile") {
    if (/\.shp$/i.test(name)) return parseShapefile({ [base]: { shp: bytes } });
    const entries = zipEntries(bytes);
    const parts = shapeParts(entries);
    if (Object.values(parts).some((p) => p.shp)) return parseShapefile(parts);
    // a zip of one drawing or map file
    const inner = entries.find((e) => { const f = formatOf(e.name); return f && f !== "shapefile"; });
    if (inner) return parseFile(inner.name.split("/").pop()!, inner.data);
    if (Object.keys(parts).length) return parseShapefile(parts);
    throw new ImportError("This .zip has no shapefile (.shp) or DXF, GeoJSON, KML or KMZ file in it.");
  }
  if (!format) {
    if (/\.dwg$/i.test(name)) throw new ImportError("DWG files cannot be read in the browser. Save the drawing as DXF and import that.");
    if (/\.(dbf|shx|prj|cpg)$/i.test(name)) throw new ImportError("Select the .shp file together with its .dbf and .prj, or a .zip with them.");
    if (/\.gpkg$/i.test(name)) throw new ImportError("GeoPackage is not supported yet. Export the layer as a shapefile, GeoJSON, KML or DXF from your GIS program.");
    throw new ImportError("Choose a DXF, GeoJSON, KML, KMZ or shapefile (.shp or .zip).");
  }
  // DXF files are often in a Windows code page; decode leniently
  const text = new TextDecoder(format === "dxf" && !isUtf8(bytes) ? "windows-1252" : "utf-8").decode(bytes);
  if (format === "dxf") return parseDxf(text);
  if (format === "geojson") return parseGeoJson(text, base);
  return parseKml(text, base);
}

function isUtf8(b: Uint8Array) {
  try { new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(0, Math.min(b.length, 1 << 20))); return true; } catch { return false; }
}

const WGS84 = "+proj=longlat +datum=WGS84 +no_defs";
const MERC = "+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +no_defs";

/** proj4 definition of a non-local coordinate system, or null when not supported. */
export function crsDef(c: ImportCrs): string | null {
  if (c.kind === "wgs84") return WGS84;
  if (c.kind === "utm") return `+proj=utm +zone=${c.zone}${c.south ? " +south" : ""} +datum=WGS84 +units=m +no_defs`;
  if (c.kind === "proj4") return c.def;
  if (c.kind === "epsg") {
    if (c.code === 4326) return WGS84;
    if (c.code === 3857 || c.code === 900913) return MERC;
    if (c.code >= 32601 && c.code <= 32660) return crsDef({ kind: "utm", zone: c.code - 32600, south: false });
    if (c.code >= 32701 && c.code <= 32760) return crsDef({ kind: "utm", zone: c.code - 32700, south: true });
    return null;
  }
  return null;
}

export function crsLabel(c: ImportCrs): string {
  switch (c.kind) {
    case "wgs84": return "WGS 84 (longitude, latitude)";
    case "utm": return `WGS 84 / UTM zone ${c.zone}${c.south ? "S" : "N"} (EPSG:${(c.south ? 32700 : 32600) + c.zone})`;
    case "epsg": return `EPSG:${c.code}`;
    case "local-sw": return "Terraslice local, origin at the area's south-west corner";
    case "local-center": return "Terraslice local, origin at the area's centre";
    case "proj4": return c.name ? `${c.name} (from the file)` : "Custom (proj4)";
  }
}

/** A function from file coordinates to longitude/latitude, or an error message. */
export function converter(c: ImportCrs, units: Units, area: Area | null): ((p: XY) => LngLat) | string {
  const k = c.kind === "wgs84" || (c.kind === "epsg" && c.code === 4326) ? 1 : UNIT_METRES[units];
  if (c.kind === "local-sw" || c.kind === "local-center") {
    if (!area) return "Choose an area first: local coordinates are measured from the area.";
    const p = new Projector(area), b = p.bounds();
    const ox = c.kind === "local-sw" ? b.minX : 0, oy = c.kind === "local-sw" ? b.minY : 0;
    return ([x, y]) => p.toLngLat(x * k + ox, y * k + oy);
  }
  const def = crsDef(c);
  if (!def) return c.kind === "epsg" ? `EPSG:${c.code} is not supported. Use WGS 84, Web Mercator (3857), a UTM zone (326xx/327xx) or a proj4 definition.` : "Unknown coordinate system.";
  if (def === WGS84) return ([x, y]) => [x, y];
  let t: proj4.Converter;
  try { t = proj4(def, WGS84); } catch { return "The proj4 definition could not be read."; }
  return ([x, y]) => t.forward([x * k, y * k]) as LngLat;
}

function bboxOf(parsed: ParsedFile): [number, number, number, number] | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const see = ([x, y]: XY) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const f of parsed.features) {
    const g = f.geometry;
    if (g.type === "Point") see(g.coordinates); else if (g.type === "LineString") g.coordinates.forEach(see); else g.coordinates.forEach((r) => r.forEach(see));
  }
  return Number.isFinite(x0) ? [x0, y0, x1, y1] : null;
}

/**
 * A first guess at where the file's coordinates are, from what the file states and the size of the
 * numbers. The user always sees it and can change it; nothing is moved without that choice.
 */
export function guessCrs(parsed: ParsedFile, hint: LngLat | null): { crs: ImportCrs; reason: string } {
  if (parsed.crs) return { crs: parsed.crs, reason: "stated in the file" };
  const b = bboxOf(parsed);
  if (!b) return { crs: { kind: "wgs84" }, reason: "no coordinates" };
  const [x0, y0, x1, y1] = b;
  const lonLat = x0 >= -180 && x1 <= 180 && y0 >= -90 && y1 <= 90;
  if (parsed.format !== "dxf" && lonLat) return { crs: { kind: "wgs84" }, reason: "the numbers are longitudes and latitudes" };
  if (parsed.format === "dxf" && lonLat && hint && Math.abs(x0 - hint[0]) < 3 && Math.abs(y0 - hint[1]) < 3 && x1 - x0 < 2) return { crs: { kind: "wgs84" }, reason: "the numbers look like longitudes and latitudes near the map" };
  if (x0 > 100_000 && x1 < 900_000 && y0 > 0 && y1 < 10_000_000) {
    const z = hint ? utmFor(hint[0], hint[1]) : { zone: 38, south: false };
    return { crs: { kind: "utm", zone: z.zone, south: z.south }, reason: `the numbers look like UTM metres; zone ${z.zone}${z.south ? "S" : "N"} is where the map is` };
  }
  return { crs: { kind: "local-center" }, reason: "the numbers are small, like a local drawing; it is placed at the area's centre until you choose" };
}

export type ImportFeatureCollection = GeoJSON.FeatureCollection<GeoJSON.Point | GeoJSON.LineString | GeoJSON.Polygon, {
  layer: string; color: string | null; entity: string; text?: string;
  /** text height in metres */
  h?: number; rot?: number; [k: string]: unknown;
}>;

/** The file in longitude/latitude for the map, with its bounding box. */
export function toLngLat(parsed: ParsedFile, crs: ImportCrs, units: Units, area: Area | null): { fc: ImportFeatureCollection; bbox: [number, number, number, number] | null } | { error: string } {
  const conv = converter(crs, units, area);
  if (typeof conv === "string") return { error: conv };
  const k = crs.kind === "wgs84" ? 1 : UNIT_METRES[units];
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity, bad = 0;
  const P = (p: XY): [number, number] => {
    const q = conv(p);
    if (!Number.isFinite(q[0]) || !Number.isFinite(q[1]) || Math.abs(q[1]) > 90) { bad++; return [0, 0]; }
    if (q[0] < w) w = q[0]; if (q[0] > e) e = q[0]; if (q[1] < s) s = q[1]; if (q[1] > n) n = q[1];
    return [q[0], q[1]];
  };
  const features: ImportFeatureCollection["features"] = parsed.features.map((f, i) => {
    const g = f.geometry;
    const geometry = g.type === "Point" ? { type: "Point" as const, coordinates: P(g.coordinates) }
      : g.type === "LineString" ? { type: "LineString" as const, coordinates: g.coordinates.map(P) }
      : { type: "Polygon" as const, coordinates: g.coordinates.map((r) => { const ring = r.map(P); return [...ring, ring[0]]; }) };
    return {
      type: "Feature", id: i, geometry,
      properties: { ...(f.props ?? {}), layer: f.layer, color: f.color ?? null, entity: f.entity, ...(f.text !== undefined ? { text: f.text, h: (f.textHeight ?? 1) * k, rot: f.rotation ?? 0 } : {}) },
    };
  });
  if (bad) return { error: `${bad.toLocaleString("en-US")} points fall outside the globe in this coordinate system. Choose another one.` };
  return { fc: { type: "FeatureCollection", features }, bbox: Number.isFinite(w) ? [w, s, e, n] : null };
}

/** An area (clamped later by the caller) around a bounding box, with a margin. */
export function areaAround(bbox: [number, number, number, number], margin = 0.25): Area {
  const center: LngLat = [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2];
  const p = new Projector({ center, width: 100, height: 100 });
  const a = p.toLocal(bbox[0], bbox[1]), b = p.toLocal(bbox[2], bbox[3]);
  const w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
  return { center, width: Math.max(200, w * (1 + 2 * margin)), height: Math.max(200, h * (1 + 2 * margin)) };
}

export function summarize(parsed: ParsedFile) {
  const byLayer: Record<string, { points: number; lines: number; polygons: number; texts: number }> = {};
  for (const f of parsed.features) {
    const s = (byLayer[f.layer] ??= { points: 0, lines: 0, polygons: 0, texts: 0 });
    if (f.text !== undefined) s.texts++; else if (f.geometry.type === "Point") s.points++; else if (f.geometry.type === "LineString") s.lines++; else s.polygons++;
  }
  return byLayer;
}
