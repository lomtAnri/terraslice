import { unzipSync } from "fflate";
import proj4 from "proj4";
import { epsgInfo } from "./epsg";
import type { XY } from "../geo/types";
import { ImportError, type ImportCrs, type ParsedFile, type SrcFeature, type SrcGeometry } from "./types";

/**
 * ESRI Shapefile: the .shp geometry, with attributes from the .dbf and the coordinate system from
 * the .prj when they are there. Read from a .zip, or from the loose files of one or more layers.
 * Coordinates stay in the file's own system; the .prj is passed to proj4 as it is (WKT).
 */

type Props = Record<string, string | number | boolean | null>;

/** The parts of one or more shapefiles, by lower-case base name and extension. */
export type ShapeParts = Record<string, Partial<Record<"shp" | "dbf" | "prj" | "cpg" | "shx", Uint8Array>>>;

const PART = /\.(shp|dbf|prj|cpg|shx)$/i;

export const isShapePart = (name: string) => PART.test(name);

/** Group loose files (or zip entries) into shapefile layers. Folders in zip paths are kept apart. */
export function shapeParts(files: { name: string; data: Uint8Array }[]): ShapeParts {
  const out: ShapeParts = {};
  for (const f of files) {
    const m = PART.exec(f.name);
    if (!m || /(^|\/)__MACOSX\//.test(f.name) || /(^|\/)\._/.test(f.name)) continue;
    const base = f.name.slice(0, -m[0].length);
    (out[base] ??= {})[m[1].toLowerCase() as "shp"] = f.data;
  }
  return out;
}

/** The entries of a zip whose names end like a shapefile part. */
export function zipEntries(bytes: Uint8Array): { name: string; data: Uint8Array }[] {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes); } catch { throw new ImportError("This .zip file could not be opened."); }
  return Object.entries(files).filter(([n]) => !n.endsWith("/")).map(([name, data]) => ({ name, data }));
}

const SHAPE_NAMES: Record<number, string> = {
  1: "Point", 3: "PolyLine", 5: "Polygon", 8: "MultiPoint",
  11: "PointZ", 13: "PolyLineZ", 15: "PolygonZ", 18: "MultiPointZ",
  21: "PointM", 23: "PolyLineM", 25: "PolygonM", 28: "MultiPointM", 31: "MultiPatch",
};

/** Twice the signed area: positive when anticlockwise (y up). */
function signed(r: XY[]) {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return a;
}

function inside([x, y]: XY, r: XY[]) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Shapefile polygons: clockwise outer rings, anticlockwise holes, in any order. */
function polygons(rings: XY[][]): XY[][][] {
  const outers: XY[][][] = [];
  const holes: XY[][] = [];
  for (const r of rings) { if (signed(r) < 0) outers.push([r]); else holes.push(r); }
  // a file written with the wrong winding: treat every ring as an outer one
  if (!outers.length) return rings.map((r) => [r]);
  for (const h of holes) {
    const home = outers.find((o) => inside(h[0], o[0]));
    if (home) home.push(h); else outers.push([h]);
  }
  return outers;
}

function readShp(b: Uint8Array, layer: string, attrs: Props[] | null, unsupported: Record<string, number>): SrcFeature[] {
  if (b.length < 100) throw new ImportError(`${layer}.shp is too short to be a shapefile.`);
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (v.getInt32(0, false) !== 9994) throw new ImportError(`${layer}.shp is not a shapefile.`);
  const out: SrcFeature[] = [];
  let off = 100, n = 0;
  while (off + 8 <= b.length) {
    const len = v.getInt32(off + 4, false) * 2;
    const at = off + 8;
    off = at + len;
    const props = attrs?.[n] ?? {};
    n++;
    if (len < 4 || at + len > b.length) break;
    const type = v.getInt32(at, true);
    if (type === 0) continue;
    const name = SHAPE_NAMES[type] ?? `Shape type ${type}`;
    const add = (g: SrcGeometry) => out.push({ layer, geometry: g, entity: name, props });
    const pt = (o: number): XY => [v.getFloat64(o, true), v.getFloat64(o + 8, true)];
    const base = type % 10;
    if (type === 31 || ![1, 3, 5, 8].includes(base)) { unsupported[name] = (unsupported[name] ?? 0) + 1; continue; }
    if (base === 1) { add({ type: "Point", coordinates: pt(at + 4) }); continue; }
    if (base === 8) {
      const np = v.getInt32(at + 36, true);
      for (let i = 0; i < np; i++) add({ type: "Point", coordinates: pt(at + 40 + i * 16) });
      continue;
    }
    const parts = v.getInt32(at + 36, true), np = v.getInt32(at + 40, true);
    if (parts < 1 || np < 1 || at + 44 + parts * 4 + np * 16 > at + len) continue;
    const starts = Array.from({ length: parts }, (_, i) => v.getInt32(at + 44 + i * 4, true));
    const p0 = at + 44 + parts * 4;
    const lines: XY[][] = starts.map((s, i) => {
      const e = i + 1 < parts ? starts[i + 1] : np;
      const l: XY[] = [];
      for (let k = s; k < e; k++) l.push(pt(p0 + k * 16));
      return l;
    });
    if (base === 3) { for (const l of lines) if (l.length > 1) add({ type: "LineString", coordinates: l }); continue; }
    const rings = lines.map((r) => {
      const last = r[r.length - 1];
      return r.length > 1 && r[0][0] === last[0] && r[0][1] === last[1] ? r.slice(0, -1) : r;
    }).filter((r) => r.length >= 3);
    for (const poly of polygons(rings)) add({ type: "Polygon", coordinates: poly });
  }
  return out;
}

function decoderFor(cpg: Uint8Array | undefined, sample: Uint8Array): TextDecoder {
  const name = cpg ? new TextDecoder().decode(cpg).trim().toLowerCase() : "";
  const label = /utf-?8/.test(name) ? "utf-8" : /^(\d{3,4})$/.test(name) ? `windows-${name}` : /^(ansi|cp|windows)[ _-]?(\d{3,4})$/.test(name) ? `windows-${/(\d{3,4})/.exec(name)![1]}` : /8859/.test(name) ? `iso-8859-${/8859[_-]?(\d+)/.exec(name)?.[1] ?? "1"}` : "";
  if (label) { try { return new TextDecoder(label); } catch { /* unknown code page */ } }
  try { new TextDecoder("utf-8", { fatal: true }).decode(sample); return new TextDecoder("utf-8"); } catch { return new TextDecoder("windows-1252"); }
}

/** dBase III attributes, one record per shape. */
function readDbf(b: Uint8Array, cpg?: Uint8Array): Props[] {
  if (b.length < 32) return [];
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const count = v.getUint32(4, true), headLen = v.getUint16(8, true), recLen = v.getUint16(10, true);
  const fields: { name: string; type: string; len: number; at: number }[] = [];
  let at = 1;
  for (let o = 32; o + 32 <= headLen && b[o] !== 0x0d; o += 32) {
    let end = o; while (end < o + 11 && b[end]) end++;
    const name = new TextDecoder("latin1").decode(b.subarray(o, end)).trim();
    const len = b[o + 16];
    fields.push({ name, type: String.fromCharCode(b[o + 11]), len, at });
    at += len;
  }
  const dec = decoderFor(cpg, b.subarray(headLen, Math.min(b.length, headLen + recLen * 200)));
  const out: Props[] = [];
  for (let i = 0; i < count; i++) {
    const r = headLen + i * recLen;
    if (r + recLen > b.length) break;
    const props: Props = {};
    for (const f of fields) {
      const raw = dec.decode(b.subarray(r + f.at, r + f.at + f.len)).trim();
      if (f.type === "N" || f.type === "F") { const x = parseFloat(raw); props[f.name] = raw && Number.isFinite(x) ? x : null; }
      else if (f.type === "L") props[f.name] = /^[TtYy]$/.test(raw) ? true : /^[FfNn]$/.test(raw) ? false : null;
      else if (f.type === "D") props[f.name] = /^\d{8}$/.test(raw) ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}` : raw || null;
      else props[f.name] = raw || null;
    }
    // deleted records keep their place, so attributes stay in step with the shapes
    out.push(b[r] === 0x2a ? {} : props);
  }
  return out;
}

/** A coordinate system from a .prj (WKT), recognising WGS 84 and its UTM zones by name. */
export function crsFromPrj(wkt: string): { crs?: ImportCrs; warning?: string } {
  const s = wkt.trim();
  if (!s) return {};
  const name = /^(?:PROJCS|PROJCRS|GEOGCS|GEOGCRS|GEODCRS)\["([^"]+)"/i.exec(s)?.[1] ?? "";
  const wgs = /WGS[ _]?(19)?84/i.test(s);
  if (/^(GEOGCS|GEOGCRS|GEODCRS)\[/i.test(s) && wgs) return { crs: { kind: "wgs84" } };
  const utm = /UTM[ _]zone[ _](\d{1,2})([NS])/i.exec(name);
  if (utm && wgs && /^PROJCS/i.test(s)) return { crs: { kind: "utm", zone: Number(utm[1]), south: utm[2].toUpperCase() === "S" } };
  // an EPSG code for the whole system (the last AUTHORITY or ID) in the built-in list: its definition carries the datum shift, which ESRI .prj files often leave out
  const ids = [...s.matchAll(/(?:AUTHORITY|ID)\["EPSG",\s*"?(\d{4,5})"?\]/gi)];
  const code = ids.length ? Number(ids[ids.length - 1][1]) : 0;
  if (code && epsgInfo(code)) return { crs: code === 4326 ? { kind: "wgs84" } : { kind: "epsg", code } };
  try {
    proj4(s, "+proj=longlat +datum=WGS84 +no_defs");
    return { crs: { kind: "proj4", def: s, ...(name ? { name: name.replace(/_/g, " ") } : {}) } };
  } catch {
    return { warning: `The .prj file names a coordinate system that could not be read${name ? ` (${name.replace(/_/g, " ")})` : ""}. Choose it under Coordinates.` };
  }
}

/** One or more shapefile layers as one imported file (each layer keeps its name). */
export function parseShapefile(parts: ShapeParts): ParsedFile {
  const bases = Object.keys(parts).filter((k) => parts[k].shp).sort();
  if (!bases.length) {
    const any = Object.keys(parts)[0];
    throw new ImportError(any ? `The .shp file for ${any.split("/").pop()} is missing. Select the .shp, .dbf and .prj files together, or a .zip with them.` : "No shapefile was found.");
  }
  const features: SrcFeature[] = [];
  const unsupported: Record<string, number> = {};
  const warnings: string[] = [];
  let crs: ImportCrs | undefined;
  for (const base of bases) {
    const p = parts[base];
    const layer = base.split("/").pop() || "Shapefile";
    const attrs = p.dbf ? readDbf(p.dbf, p.cpg) : null;
    if (!p.dbf) warnings.push(`${layer}: no .dbf file, so the shapes have no attributes.`);
    features.push(...readShp(p.shp!, layer, attrs, unsupported));
    if (p.prj) {
      const r = crsFromPrj(new TextDecoder().decode(p.prj));
      if (r.warning) warnings.push(r.warning);
      if (r.crs && !crs) crs = r.crs;
      else if (r.crs && crs && JSON.stringify(r.crs) !== JSON.stringify(crs)) warnings.push(`${layer} is in a different coordinate system from the first layer; it is placed with the first one's.`);
    } else warnings.push(`${layer}: no .prj file, so the coordinate system is guessed.`);
  }
  if (!features.length) warnings.push("No geometry was found in this file.");
  return { format: "shapefile", features, layers: bases.map((b) => ({ name: b.split("/").pop() || "Shapefile" })), crs, unsupported, warnings };
}
