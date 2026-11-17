import { orient } from "../geo/clip";
import type { Mesh } from "../geo/mesh";
import type { XY } from "../geo/types";

const B64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";

/** IFC compressed GlobalId (22 characters) from 16 random bytes. */
export function ifcGuid(rand: () => number = Math.random): string {
  const bytes = Array.from({ length: 16 }, () => Math.floor(rand() * 256) & 255);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // uuid v4
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  let s = "";
  for (let i = 0; i < 22; i++) { s = B64[Number(n & 63n)] + s; n >>= 6n; }
  return s;
}

/** STEP string literal with ISO 10303-21 escapes. */
export function ifcString(s: string | undefined | null): string {
  if (s === undefined || s === null) return "$";
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ch === "'") out += "''";
    else if (ch === "\\") out += "\\\\";
    else if (c >= 32 && c < 127) out += ch;
    else if (c <= 0xffff) out += `\\X2\\${c.toString(16).toUpperCase().padStart(4, "0")}\\X0\\`;
    else out += `\\X4\\${c.toString(16).toUpperCase().padStart(8, "0")}\\X0\\`;
  }
  return `'${out}'`;
}

export function ifcReal(v: number): string {
  const r = Math.round(v * 1e6) / 1e6;
  if (Number.isInteger(r)) return `${r}.`;
  const s = String(r);
  if (s.includes("e")) { const [m, e] = s.split("e"); return `${m.includes(".") ? m : m + "."}E${e}`; }
  return s;
}

function compoundAngle(deg: number): string {
  const sign = deg < 0 ? -1 : 1;
  let a = Math.abs(deg);
  const d = Math.floor(a); a = (a - d) * 60;
  const m = Math.floor(a); a = (a - m) * 60;
  const s = Math.floor(a);
  const us = Math.round((a - s) * 1e6);
  return `(${sign * d},${sign * m},${sign * s},${sign * us})`;
}

export interface IfcBuilding { name?: string; rings: XY[][]; z0: number; z1: number }

export interface IfcInput {
  projectName: string;
  siteName: string;
  latitude: number;
  longitude: number;
  elevation: number;
  terrain: Mesh | null;
  buildings: IfcBuilding[];
  /** closed triangle meshes, one per bridge (deck and piers) */
  bridges?: { name?: string; mesh: Mesh }[];
  /** proposed massing volumes: extruded footprints (flat to the eaves) */
  proposed?: IfcBuilding[];
  crs: { epsg: number; name: string; zone: string };
  map: { eastings: number; northings: number; xAxisAbscissa: number; xAxisOrdinate: number; scale: number };
  timestamp?: Date;
}

/** IFC 4 (Reference View) site model: georeferenced site, triangulated terrain, extruded context buildings. */
export function buildIfc(inp: IfcInput, rand: () => number = Math.random): string {
  const lines: string[] = [];
  let id = 0;
  const add = (body: string) => { id++; lines.push(`#${id}=${body};`); return `#${id}`; };
  const guid = () => `'${ifcGuid(rand)}'`;

  const ts = inp.timestamp ?? new Date();
  const origin = add("IFCCARTESIANPOINT((0.,0.,0.))");
  const zDir = add("IFCDIRECTION((0.,0.,1.))");
  const xDir = add("IFCDIRECTION((1.,0.,0.))");
  const place3d = add(`IFCAXIS2PLACEMENT3D(${origin},${zDir},${xDir})`);
  const north = add("IFCDIRECTION((0.,1.))");
  const ctx = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${place3d},${north})`);
  const body = add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
  const uLen = add("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)");
  const uArea = add("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)");
  const uVol = add("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)");
  const uAng = add("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)");
  const units = add(`IFCUNITASSIGNMENT((${uLen},${uArea},${uVol},${uAng}))`);
  const project = add(`IFCPROJECT(${guid()},$,${ifcString(inp.projectName)},${ifcString("Site context generated with TOPOLUMA")},$,$,$,(${ctx}),${units})`);
  const crs = add(`IFCPROJECTEDCRS(${ifcString(`EPSG:${inp.crs.epsg}`)},${ifcString(inp.crs.name)},'WGS84',$,'UTM',${ifcString(inp.crs.zone)},${uLen})`);
  add(
    `IFCMAPCONVERSION(${ctx},${crs},${ifcReal(inp.map.eastings)},${ifcReal(inp.map.northings)},0.,${ifcReal(inp.map.xAxisAbscissa)},${ifcReal(inp.map.xAxisOrdinate)},${ifcReal(inp.map.scale)})`,
  );
  const sitePlacement = add(`IFCLOCALPLACEMENT($,${place3d})`);
  const site = add(
    `IFCSITE(${guid()},$,${ifcString(inp.siteName)},$,$,${sitePlacement},$,$,.ELEMENT.,${compoundAngle(inp.latitude)},${compoundAngle(inp.longitude)},${ifcReal(inp.elevation)},$,$)`,
  );
  add(`IFCRELAGGREGATES(${guid()},$,$,$,${project},(${site}))`);

  const elements: string[] = [];
  const elementPlacement = add(`IFCLOCALPLACEMENT(${sitePlacement},${place3d})`);

  /** a triangle mesh as a tessellated body; `closed` marks a watertight shell */
  const tessellated = (m: Mesh, closed: boolean) => {
    const P = m.positions;
    const pts: string[] = [];
    for (let i = 0; i < P.length; i += 3) pts.push(`(${ifcReal(P[i])},${ifcReal(P[i + 1])},${ifcReal(P[i + 2])})`);
    const list = add(`IFCCARTESIANPOINTLIST3D((${pts.join(",")}),$)`);
    const tris: string[] = [];
    const I = m.indices;
    for (let t = 0; t < I.length; t += 3) tris.push(`(${I[t] + 1},${I[t + 1] + 1},${I[t + 2] + 1})`);
    const fs = add(`IFCTRIANGULATEDFACESET(${list},$,${closed ? ".T." : ".F."},(${tris.join(",")}),$)`);
    const rep = add(`IFCSHAPEREPRESENTATION(${body},'Body','Tessellation',(${fs}))`);
    return add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
  };

  if (inp.terrain && inp.terrain.indices.length) {
    const pds = tessellated(inp.terrain, false);
    elements.push(add(`IFCGEOGRAPHICELEMENT(${guid()},$,'Terrain',${ifcString("Digital terrain model")},$,${elementPlacement},${pds},$,.TERRAIN.)`));
  }

  for (const br of inp.bridges ?? []) {
    if (!br.mesh.indices.length) continue;
    const pds = tessellated(br.mesh, true);
    elements.push(add(`IFCBUILDINGELEMENTPROXY(${guid()},$,${ifcString(br.name || "Bridge")},$,'Bridge',${elementPlacement},${pds},$,.NOTDEFINED.)`));
  }

  for (const [b, proposed] of [...inp.buildings.map((x) => [x, false] as const), ...(inp.proposed ?? []).map((x) => [x, true] as const)]) {
    if (!b.rings.length || b.rings[0].length < 3 || !(b.z1 > b.z0)) continue;
    const curve = (r: XY[]) => {
      const pts = r.map(([x, y]) => `(${ifcReal(x)},${ifcReal(y)})`);
      const pl = add(`IFCCARTESIANPOINTLIST2D((${pts.join(",")}),$)`);
      const idx = r.map((_, k) => k + 1).concat([1]);
      return add(`IFCINDEXEDPOLYCURVE(${pl},(IFCLINEINDEX((${idx.join(",")}))),.F.)`);
    };
    const outer = curve(orient(b.rings[0], true));
    const holes = b.rings.slice(1).filter((r) => r.length >= 3).map((r) => curve(orient(r, false)));
    const profile = holes.length
      ? add(`IFCARBITRARYPROFILEDEFWITHVOIDS(.AREA.,$,${outer},(${holes.join(",")}))`)
      : add(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${outer})`);
    const p0 = add(`IFCCARTESIANPOINT((0.,0.,${ifcReal(b.z0)}))`);
    const pos = add(`IFCAXIS2PLACEMENT3D(${p0},${zDir},${xDir})`);
    const solid = add(`IFCEXTRUDEDAREASOLID(${profile},${pos},${zDir},${ifcReal(b.z1 - b.z0)})`);
    const rep = add(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${solid}))`);
    const pds = add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    elements.push(add(`IFCBUILDINGELEMENTPROXY(${guid()},$,${ifcString(b.name || (proposed ? "Proposed volume" : "Context building"))},$,${proposed ? "'Proposed massing'" : "'Context building'"},${elementPlacement},${pds},$,.NOTDEFINED.)`));
  }

  if (elements.length) add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},$,'Site elements',$,(${elements.join(",")}),${site})`);

  const stamp = ts.toISOString().slice(0, 19);
  const header = [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
    `FILE_NAME(${ifcString(inp.projectName + ".ifc")},'${stamp}',('TOPOLUMA'),('TOPOLUMA'),'TOPOLUMA','TOPOLUMA','');`,
    "FILE_SCHEMA(('IFC4'));",
    "ENDSEC;",
    "DATA;",
  ];
  return header.concat(lines, ["ENDSEC;", "END-ISO-10303-21;"]).join("\n") + "\n";
}
