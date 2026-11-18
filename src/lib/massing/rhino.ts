import type { XY } from "../geo/types";
import { USE_COLOR, USE_LABEL } from "./model";
import type { Use } from "../plan/model";
import { cleanRing } from "./geometry";
import { volumeMesh } from "./geo";

/**
 * A genuine Rhino 3D model (.3dm, version 7) written with McNeel's rhino3dm library (MIT): one
 * layer per use, each volume a closed extrusion (flat roofs) or a closed mesh (hipped roofs),
 * named after the volume, in metres. The parcel and zones are added as closed polylines.
 *
 * The rhino3dm module is passed in, so the same code runs with the npm package in Node (tests)
 * and with the copy served from /vendor in the browser.
 */

// rhino3dm's types are broad; only what is used here is described
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Rhino = any;

export interface RhinoVolume { name: string; use: Use; ring: XY[]; z0: number; height: number; roof: "hip" | "flat"; floors: number }
export interface RhinoModel {
  title: string;
  volumes: RhinoVolume[];
  roofPitch: number;
  parcel: XY[] | null;
  zones: { ring: XY[]; label: string }[];
  /** a note saved in the file: where the model's 0,0 is */
  notes: string;
}

const rgbOf = (hex: string) => { const v = parseInt(hex.slice(1), 16); return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255, a: 255 }; };

export function build3dm(rh: Rhino, m: RhinoModel): Uint8Array {
  const doc = new rh.File3dm();
  doc.settings().modelUnitSystem = rh.UnitSystem.Meters;
  try { doc.settings().modelAbsoluteTolerance = 0.001; } catch { /* older builds */ }
  const layers = new Map<string, number>();
  const layer = (name: string, color: string) => {
    let i = layers.get(name);
    if (i === undefined) {
      const l = new rh.Layer();
      l.name = name;
      l.color = rgbOf(color);
      i = doc.layers().add(l) as number;
      layers.set(name, i);
    }
    return i;
  };
  const attrs = (name: string, layerIndex: number) => { const a = new rh.ObjectAttributes(); a.name = name; a.layerIndex = layerIndex; return a; };
  const curve = (ring: XY[], z: number) => {
    const pl = new rh.Polyline();
    for (const [x, y] of ring) pl.add(x, y, z);
    pl.add(ring[0][0], ring[0][1], z);
    return pl.toNurbsCurve();
  };
  for (const v of m.volumes) {
    const ring = cleanRing(v.ring);
    if (ring.length < 3 || !(v.height > 0)) continue;
    const li = layer(`Massing::${USE_LABEL[v.use]}`, USE_COLOR[v.use]);
    const name = `${v.name} · ${v.floors} floor${v.floors === 1 ? "" : "s"}`;
    if (v.roof === "flat") {
      // an anticlockwise outline extrudes along +z, up from its base
      const ext = rh.Extrusion.create(curve(ring, v.z0), v.height, true);
      if (ext) { doc.objects().add(ext, attrs(name, li)); continue; }
    }
    const mesh = volumeMesh(ring, v.z0, v.height, v.roof, m.roofPitch);
    const rm = new rh.Mesh();
    for (let i = 0; i < mesh.positions.length; i += 3) rm.vertices().add(mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]);
    for (let i = 0; i < mesh.indices.length; i += 3) rm.faces().addTriFace(mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]);
    rm.normals().computeNormals();
    rm.compact();
    doc.objects().add(rm, attrs(name, li));
  }
  if (m.parcel && m.parcel.length >= 3) doc.objects().add(curve(cleanRing(m.parcel), 0), attrs("Parcel", layer("Site::Parcel", "#e5532a")));
  for (const z of m.zones) if (z.ring.length >= 3) doc.objects().add(curve(cleanRing(z.ring), 0), attrs(z.label, layer("Site::Zones", "#e5484d")));
  try { doc.applicationName = "TOPOLUMA"; doc.applicationDetails = m.notes.slice(0, 500); } catch { /* read-only in some builds */ }
  // Rhino 7 format, which Rhino 7 and 8 both open (plain toByteArray writes the newest version)
  const opts = new rh.File3dmWriteOptions();
  opts.version = 7;
  const bytes = doc.toByteArrayOptions(opts) as Uint8Array;
  doc.delete?.();
  return bytes;
}
