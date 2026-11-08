import type { XY } from "../geo/types";
import { ImportError, type ImportCrs, type ParsedFile, type SrcFeature, type SrcGeometry } from "./types";

type Props = Record<string, string | number | boolean | null>;

/** GeoJSON (RFC 7946) or the older form with a "crs" member naming an EPSG code. */
export function parseGeoJson(text: string, layerName: string): ParsedFile {
  let doc: unknown;
  try { doc = JSON.parse(text); } catch { throw new ImportError("This file is not valid JSON."); }
  if (!doc || typeof doc !== "object") throw new ImportError("This file is not GeoJSON.");
  const d = doc as { type?: string; features?: unknown[]; geometry?: unknown; crs?: { properties?: { name?: string } } };
  const features: SrcFeature[] = [];
  const unsupported: Record<string, number> = {};
  const warnings: string[] = [];
  const list = d.type === "FeatureCollection" ? d.features ?? [] : d.type === "Feature" ? [d] : d.type ? [{ type: "Feature", geometry: d, properties: {} }] : null;
  if (!list) throw new ImportError("This file is not GeoJSON: no FeatureCollection, Feature or geometry.");

  const pt = (c: unknown): XY | null => (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number" ? [c[0], c[1]] : null);
  const line = (c: unknown): XY[] => (Array.isArray(c) ? c.map(pt).filter((p): p is XY => !!p) : []);
  const ring = (c: unknown): XY[] => { const r = line(c); if (r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop(); return r; };
  const add = (g: SrcGeometry, entity: string, props: Props) => {
    const name = props.name ?? props.Name ?? props.NAME;
    const f: SrcFeature = { layer: layerName, geometry: g, entity, props };
    if (typeof props.layer === "string" && props.layer) f.layer = props.layer;
    if (typeof props.color === "string" && /^#[0-9a-f]{6}$/i.test(props.color)) f.color = props.color;
    if (g.type === "Point" && typeof name === "string") f.text = name;
    features.push(f);
  };
  const visit = (g: { type?: string; coordinates?: unknown; geometries?: unknown[] } | null, props: Props) => {
    if (!g || !g.type) return;
    switch (g.type) {
      case "Point": { const p = pt(g.coordinates); if (p) add({ type: "Point", coordinates: p }, "Point", props); break; }
      case "MultiPoint": for (const c of (g.coordinates as unknown[]) ?? []) { const p = pt(c); if (p) add({ type: "Point", coordinates: p }, "MultiPoint", props); } break;
      case "LineString": { const l = line(g.coordinates); if (l.length > 1) add({ type: "LineString", coordinates: l }, "LineString", props); break; }
      case "MultiLineString": for (const c of (g.coordinates as unknown[]) ?? []) { const l = line(c); if (l.length > 1) add({ type: "LineString", coordinates: l }, "MultiLineString", props); } break;
      case "Polygon": { const r = ((g.coordinates as unknown[]) ?? []).map(ring).filter((x) => x.length >= 3); if (r.length) add({ type: "Polygon", coordinates: r }, "Polygon", props); break; }
      case "MultiPolygon": for (const poly of (g.coordinates as unknown[]) ?? []) { const r = ((poly as unknown[]) ?? []).map(ring).filter((x) => x.length >= 3); if (r.length) add({ type: "Polygon", coordinates: r }, "MultiPolygon", props); } break;
      case "GeometryCollection": for (const sub of g.geometries ?? []) visit(sub as typeof g, props); break;
      default: unsupported[g.type] = (unsupported[g.type] ?? 0) + 1;
    }
  };
  for (const f of list as { geometry?: unknown; properties?: Record<string, unknown> | null }[]) {
    const props: Props = {};
    for (const [k, v] of Object.entries(f?.properties ?? {})) props[k] = v === null || ["string", "number", "boolean"].includes(typeof v) ? (v as Props[string]) : JSON.stringify(v);
    visit(f?.geometry as never, props);
  }
  let crs: ImportCrs | undefined;
  const name = d.crs?.properties?.name;
  if (name) {
    const m = /EPSG:{1,2}(\d+)/i.exec(name);
    if (m) crs = Number(m[1]) === 4326 ? { kind: "wgs84" } : { kind: "epsg", code: Number(m[1]) };
    else if (/CRS84/i.test(name)) crs = { kind: "wgs84" };
    else warnings.push(`The file names a coordinate system that is not recognised (${name}).`);
  }
  if (!features.length) warnings.push("No geometry was found in this file.");
  const layers = [...new Set(features.map((f) => f.layer))].map((n) => ({ name: n }));
  return { format: "geojson", features, layers, crs, unsupported, warnings };
}
