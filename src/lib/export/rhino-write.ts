import { extrudePolygon } from "../geo/mesh";
import type { XY } from "../geo/types";
import { type DecodedPayload, PayloadError } from "./rhino-payload";

// rhino3dm's types are broad; only what is used here is described
/* eslint-disable @typescript-eslint/no-explicit-any */
type Rhino = any;

/** Hard limits on what one request may ask the server to build. */
export const SITE_3DM_LIMITS = { gridNodes: 400_000, meshVertices: 400_000, objects: 120_000, curvePoints: 400_000, instances: 20_000 };

const rgbOf = (hex: string) => { const v = parseInt(hex.slice(1), 16); return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255, a: 255 }; };
const finite = (a: Float32Array) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) throw new PayloadError("The model data contains invalid numbers."); return a; };

/**
 * Write a site model as a Rhino 7 .3dm: metres, layers per group (Parent::Child paths become
 * real sub-layers), buildings as closed extrusions, trees as instances of one block, and the
 * earth anchor point set so Rhino knows where on Earth the model's origin is.
 */
export function writeSite3dm(rh: Rhino, p: DecodedPayload): Uint8Array {
  const { header } = p;
  const doc = new rh.File3dm();
  doc.settings().modelUnitSystem = rh.UnitSystem.Meters;
  try { doc.settings().modelAbsoluteTolerance = 0.001; } catch { /* older builds */ }
  try {
    const ea = doc.settings().earthAnchorPoint;
    ea.earthBasepointLatitude = header.earth.lat;
    ea.earthBasepointLongitude = header.earth.lng;
    ea.earthBasepointElevation = 0;
    ea.earthBasepointElevationZero = rh.BasepointZero.MeanSeaLevel;
    ea.modelBasePoint = [0, 0, 0];
    ea.modelNorth = [0, 1, 0];
    ea.modelEast = [1, 0, 0];
    ea.name = header.earth.name;
    ea.description = header.earth.description;
    doc.settings().earthAnchorPoint = ea;
  } catch { /* builds without earth anchor support still get the document strings */ }
  for (const [k, v] of Object.entries(header.strings)) doc.strings().set(k, v);
  try { doc.applicationName = "TOPOLUMA"; doc.applicationDetails = header.title; } catch { /* read-only in some builds */ }

  const layers = new Map<string, number>();
  const layer = (path: string, color: string): number => {
    const hit = layers.get(path);
    if (hit !== undefined) return hit;
    const parts = path.split("::");
    let parentId: string | null = null;
    let index = -1;
    for (let i = 0; i < parts.length; i++) {
      const key = parts.slice(0, i + 1).join("::");
      let li = layers.get(key);
      if (li === undefined) {
        const l = new rh.Layer();
        l.name = parts[i];
        l.color = rgbOf(i === parts.length - 1 ? color : "#000000");
        if (parentId) l.parentLayerId = parentId;
        li = doc.layers().add(l) as number;
        layers.set(key, li);
      }
      parentId = doc.layers().get(li).id;
      index = li;
    }
    return index;
  };
  const attrs = (name: string, li: number) => { const a = new rh.ObjectAttributes(); if (name) a.name = name; a.layerIndex = li; return a; };
  let objects = 0, vertices = 0, curvePts = 0, instances = 0;
  const count = (o: number, v = 0, c = 0, i = 0) => {
    objects += o; vertices += v; curvePts += c; instances += i;
    const L = SITE_3DM_LIMITS;
    if (objects > L.objects || vertices > L.meshVertices + L.gridNodes || curvePts > L.curvePoints || instances > L.instances) throw new PayloadError("The model is too detailed to write as one Rhino file.");
  };
  const mesh = (pos: ArrayLike<number>, idx: ArrayLike<number>, normals: boolean) => {
    const nv = pos.length / 3;
    const m = new rh.Mesh();
    const vl = m.vertices(), fl = m.faces();
    for (let i = 0; i < pos.length; i += 3) vl.add(pos[i], pos[i + 1], pos[i + 2]);
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      if (a >= nv || b >= nv || c >= nv) throw new PayloadError("The model data is damaged.");
      fl.addTriFace(a, b, c);
    }
    // large surfaces are written without normals: Rhino computes them on opening, and they
    // would otherwise be the largest part of the file
    if (normals) m.normals().computeNormals();
    m.compact();
    return m;
  };
  const polyline = (pts: number[][], closed: boolean) => {
    const pl = new rh.Polyline();
    for (const q of pts) pl.add(q[0], q[1], q[2]);
    if (closed) pl.add(pts[0][0], pts[0][1], pts[0][2]);
    return pl.toNurbsCurve();
  };

  // refuse oversized models before spending seconds building them
  const planned = header.groups.reduce((n, g) => n + (g.kind === "grid" ? 1 : g.kind === "curves" ? g.counts.n : g.kind === "blocks" ? 1 + g.inst.n / 4 : g.names.length), 0);
  if (planned > SITE_3DM_LIMITS.objects + SITE_3DM_LIMITS.instances) throw new PayloadError("The model is too detailed to write as one Rhino file.");

  for (const g of header.groups) {
    const li = layer(g.layer, g.color);
    if (g.kind === "grid") {
      const z = finite(p.f32(g.z));
      if (z.length !== g.nx * g.ny) throw new PayloadError("The model data is damaged.");
      count(1, z.length);
      const m = new rh.Mesh();
      const vl = m.vertices(), fl = m.faces();
      for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) vl.add(g.x0 + i * g.dx, g.y0 + j * g.dy, z[j * g.nx + i]);
      for (let j = 0; j < g.ny - 1; j++) {
        for (let i = 0; i < g.nx - 1; i++) {
          const a = j * g.nx + i;
          fl.addQuadFace(a, a + 1, a + g.nx + 1, a + g.nx);
        }
      }
      m.compact();
      doc.objects().add(m, attrs(g.name, li));
    } else if (g.kind === "mesh") {
      const counts = p.u32(g.counts), pos = finite(p.f32(g.pos)), idx = p.u32(g.idx);
      if (counts.length !== g.names.length * 2) throw new PayloadError("The model data is damaged.");
      let vo = 0, io = 0;
      for (let k = 0; k < g.names.length; k++) {
        const nv = counts[2 * k], nt = counts[2 * k + 1];
        if ((vo + nv) * 3 > pos.length || (io + nt) * 3 > idx.length) throw new PayloadError("The model data is damaged.");
        count(1, nv);
        doc.objects().add(mesh(pos.subarray(vo * 3, (vo + nv) * 3), idx.subarray(io * 3, (io + nt) * 3), nv < 20_000), attrs(g.names[k], li));
        vo += nv; io += nt;
      }
    } else if (g.kind === "extrusions") {
      const rings = p.u32(g.rings), xy = finite(p.f32(g.xy)), zz = finite(p.f32(g.z));
      if (zz.length !== g.names.length * 2) throw new PayloadError("The model data is damaged.");
      let ro = 0, po = 0;
      for (let k = 0; k < g.names.length; k++) {
        const nr = rings[ro++];
        if (nr === undefined || nr < 1 || ro + nr > rings.length) throw new PayloadError("The model data is damaged.");
        const rs: XY[][] = [];
        for (let r = 0; r < nr; r++) {
          const n = rings[ro++];
          if (n < 3 || (po + n) * 2 > xy.length) throw new PayloadError("The model data is damaged.");
          const ring: XY[] = [];
          for (let i = 0; i < n; i++) ring.push([xy[(po + i) * 2], xy[(po + i) * 2 + 1]]);
          rs.push(ring);
          po += n;
        }
        const z0 = zz[2 * k], z1 = zz[2 * k + 1];
        if (!(z1 > z0)) continue;
        count(1, 0, rs.reduce((s, r) => s + r.length, 0));
        const a = attrs(g.names[k], li);
        // anticlockwise outlines extrude up along +z, as closed solids
        const outer = signedArea(rs[0]) < 0 ? [...rs[0]].reverse() : rs[0];
        const ext = rh.Extrusion.create(polyline(outer.map(([x, y]) => [x, y, z0]), true), z1 - z0, true);
        if (ext && rs.length > 1) {
          // courtyards: inner profiles are given in the profile plane's own 2D coordinates
          const t = ext.getProfileTransformation(0);
          let ok = !!t;
          for (const hole of rs.slice(1)) {
            if (!ok) break;
            const cw = signedArea(hole) > 0 ? [...hole].reverse() : hole;
            const local = cw.map(([x, y]) => { const dx = x - t.m03, dy = y - t.m13; return [t.m00 * dx + t.m10 * dy, t.m01 * dx + t.m11 * dy, 0]; });
            ok = ext.addInnerProfile(polyline(local, true)) === true;
          }
          if (ok) { doc.objects().add(ext, a); continue; }
        } else if (ext) { doc.objects().add(ext, a); continue; }
        // anything rhino3dm cannot extrude becomes a closed mesh
        const m = extrudePolygon(rs, z0, z1);
        count(0, m.positions.length / 3);
        doc.objects().add(mesh(m.positions, m.indices, true), a);
      }
    } else if (g.kind === "curves") {
      const counts = p.u32(g.counts), xyz = finite(p.f32(g.xyz)), closed = p.u32(g.closed);
      if (counts.length !== closed.length || (g.names.length && g.names.length !== counts.length)) throw new PayloadError("The model data is damaged.");
      let o = 0;
      for (let k = 0; k < counts.length; k++) {
        const n = counts[k];
        if (n < 2 || (o + n) * 3 > xyz.length) throw new PayloadError("The model data is damaged.");
        count(1, 0, n);
        const pts: number[][] = [];
        for (let i = 0; i < n; i++) pts.push([xyz[(o + i) * 3], xyz[(o + i) * 3 + 1], xyz[(o + i) * 3 + 2]]);
        o += n;
        doc.objects().add(polyline(pts, closed[k] === 1 && n > 2), attrs(g.names[k] ?? "", li));
      }
    } else if (g.kind === "blocks") {
      const pos = finite(p.f32(g.pos)), idx = p.u32(g.idx), inst = finite(p.f32(g.inst));
      if (inst.length % 4) throw new PayloadError("The model data is damaged.");
      count(1, pos.length / 3, 0, inst.length / 4);
      const defAttrs = new rh.ObjectAttributes();
      defAttrs.layerIndex = li;
      const di = doc.instanceDefinitions().add(g.block, g.description, "", "", [0, 0, 0], [mesh(pos, idx, true)], [defAttrs]);
      if (di < 0) throw new Error("block definition failed");
      const id = doc.instanceDefinitions().get(di).id;
      for (let i = 0; i < inst.length; i += 4) {
        const t = new rh.Transform(1);
        const s = inst[i + 3];
        t.m00 = s; t.m11 = s; t.m22 = s;
        t.m03 = inst[i]; t.m13 = inst[i + 1]; t.m23 = inst[i + 2];
        doc.objects().addInstanceObject(new rh.InstanceReference(id, t), attrs("", li));
      }
    }
  }
  // Rhino 7 format, which Rhino 7 and 8 and Revit's 3DM import all read
  const opts = new rh.File3dmWriteOptions();
  opts.version = 7;
  return doc.toByteArrayOptions(opts) as Uint8Array;
}

function signedArea(r: XY[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return a / 2;
}
