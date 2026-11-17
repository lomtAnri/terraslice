import earcut from "earcut";
import { emptyMesh, extrudePolygon, type Mesh } from "../geo/mesh";
import { Projector } from "../geo/projection";
import type { LngLat, XY } from "../geo/types";
import { ccw, hipRoof, type PlanElement, type Use } from "../plan/model";
import type { Settings } from "../settings";
import { isVolume, volumesOf, type Volume } from "./feasibility";
import { cleanRing, hipRoofVolume } from "./geometry";
import { activeScenario, USE_COLOR } from "./model";

/**
 * Massing volumes between the plan's own metres and the rest of TOPOLUMA: longitude and latitude
 * for the map and shared views, and meshes in any local frame for the 3D model, the presentation
 * image and the exports. The plan's 0,0 sits at plan.origin, so everything uses the same
 * projection the plan editor uses.
 */

export function planProjector(origin: LngLat): Projector {
  return new Projector({ center: origin, width: 100, height: 100 });
}

/** The plan's origin as the studio sets it: kept once drawn, else the area centre. */
export const planOrigin = (s: Settings, fallback: LngLat | null): LngLat | null => s.plan.origin ?? fallback;

/** Visible volumes of the active scenario, worked out with its assumptions. */
export function liveVolumes(s: Settings): Volume[] {
  const visible = new Set(s.plan.layers.filter((l) => l.visible).map((l) => l.id));
  return volumesOf(s.plan.elements.filter((e) => isVolume(e) && visible.has(e.layer)), activeScenario(s.massing).assumptions);
}

export interface MassingFeature {
  type: "Feature";
  properties: { id: string; name: string; use: string; base: number; top: number; floors: number; color: string; fail: number; selected: number; locked: number };
  geometry: { type: "Polygon"; coordinates: LngLat[][] };
}
export interface MassingCollection { type: "FeatureCollection"; features: MassingFeature[] }

const close = (r: LngLat[]) => [...r, r[0]];

export function volumesToGeoJson(vols: Volume[], toLL: (p: XY) => LngLat, o: { colorBy?: "use" | "rules" | "white"; flags?: Record<string, string[]>; selected?: string[] } = {}): MassingCollection {
  const sel = new Set(o.selected ?? []);
  return {
    type: "FeatureCollection",
    features: vols.filter((v) => v.ring.length >= 3).map((v) => {
      const fail = (o.flags?.[v.id]?.length ?? 0) > 0;
      const color = o.colorBy === "white" ? "#f4f2ee" : o.colorBy === "rules" ? (fail ? "#e5484d" : "#46a758") : USE_COLOR[v.use];
      return {
        type: "Feature",
        properties: { id: v.id, name: v.name, use: v.use, base: Math.round(v.base * 100) / 100, top: Math.round(v.top * 100) / 100, floors: v.floors, color, fail: fail ? 1 : 0, selected: sel.has(v.id) ? 1 : 0, locked: v.locked ? 1 : 0 },
        geometry: { type: "Polygon", coordinates: [close(v.ring.map(toLL))] },
      };
    }),
  };
}

/** Zones drawn on the plan, as map polygons with their kind and height limit. */
export function zonesToGeoJson(els: PlanElement[], toLL: (p: XY) => LngLat) {
  return {
    type: "FeatureCollection" as const,
    features: els.filter((e) => e.role === "zone" && e.pts.length >= 3).map((e) => ({
      type: "Feature" as const,
      properties: { id: e.id, zone: e.zone ?? "nobuild", limit: e.zone === "height" ? e.height ?? 0 : 0, name: e.text ?? "" },
      geometry: { type: "Polygon" as const, coordinates: [close(cleanRing(e.pts).map(toLL))] },
    })),
  };
}

/**
 * A closed mesh for a volume: walls from z0 to z0 + height, a flat roof or a hipped roof at the
 * given pitch above the eaves, and a floor. Rings are in the target frame already.
 */
export function volumeMesh(ring: XY[], z0: number, height: number, roof: "hip" | "flat", pitch: number, mesh: Mesh = emptyMesh()): Mesh {
  const r = cleanRing(ring);
  if (r.length < 3 || !(height > 0)) return mesh;
  if (roof === "flat") return extrudePolygon([r], z0, z0 + height, mesh);
  // walls and floor
  const z1 = z0 + height;
  const base = mesh.positions.length / 3;
  const n = r.length;
  const flat = r.flatMap((p) => [p[0], p[1]]);
  for (const [x, y] of r) mesh.positions.push(x, y, z0);
  for (const [x, y] of r) mesh.positions.push(x, y, z1);
  const tri = upward(flat, earcut(flat, undefined, 2));
  for (let i = 0; i < tri.length; i += 3) mesh.indices.push(base + tri[i], base + tri[i + 2], base + tri[i + 1]);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; mesh.indices.push(base + i, base + j, base + n + j, base + i, base + n + j, base + n + i); }
  // roof: the hip faces up to the inset top, then the top itself (a ridge line for a rectangle)
  const { rise } = hipRoofVolume(r, pitch);
  const h = hipRoof(ccw(r));
  const zTop = z1 + rise;
  for (const f of h.faces) {
    const b = mesh.positions.length / 3;
    mesh.positions.push(f.pts[0][0], f.pts[0][1], z1, f.pts[1][0], f.pts[1][1], z1, f.pts[2][0], f.pts[2][1], zTop, f.pts[3][0], f.pts[3][1], zTop);
    mesh.indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  if (h.top.length >= 3) {
    const tb = mesh.positions.length / 3;
    const tf = h.top.flatMap((p) => [p[0], p[1]]);
    for (const [x, y] of h.top) mesh.positions.push(x, y, zTop);
    const tt = upward(tf, earcut(tf, undefined, 2));
    for (let i = 0; i < tt.length; i += 3) mesh.indices.push(tb + tt[i], tb + tt[i + 1], tb + tt[i + 2]);
  }
  return mesh;
}

/** Triangles turned anticlockwise seen from above. */
function upward(flat: number[], tri: number[]): number[] {
  const out = [...tri];
  for (let t = 0; t < out.length; t += 3) {
    const [a, b, c] = [out[t], out[t + 1], out[t + 2]];
    const cross = (flat[2 * b] - flat[2 * a]) * (flat[2 * c + 1] - flat[2 * a + 1]) - (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * c] - flat[2 * a]);
    if (cross < 0) { out[t] = b; out[t + 1] = a; }
  }
  return out;
}

/**
 * Volumes moved into another local frame (the 3D model's or an export's): each footprint goes
 * through longitude and latitude, and stands on the lowest ground under its corners and centre,
 * so it never floats; its base height lifts it from there.
 */
export function volumesInFrame(vols: Volume[], plan: Projector, to: (ll: LngLat) => XY, ground?: (x: number, y: number) => number): { v: Volume; ring: XY[]; z0: number }[] {
  return vols.map((v) => {
    const ring = v.ring.map(([x, y]) => to(plan.toLngLat(x, y)));
    let g = 0;
    if (ground) {
      const c: XY = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
      const zs = [...ring, c].map(([x, y]) => ground(x, y)).filter(Number.isFinite);
      g = zs.length ? Math.min(...zs) : 0;
    }
    return { v, ring, z0: g + v.base };
  });
}

/** A proposed volume for the site exports: its outline in the export's frame and in longitude and latitude. */
export interface ExportVolume { name: string; use: Use; floors: number; ring: XY[]; ll: LngLat[]; ground: number; base: number; height: number; roof: "hip" | "flat" }

/**
 * The active scenario's visible volumes in an area's local frame, standing on the lowest true
 * ground (metres above sea level) under each footprint. Empty when nothing has been drawn.
 */
export function exportVolumes(s: Settings, area: Projector, heightAt?: (x: number, y: number) => number): ExportVolume[] {
  if (!s.plan.origin) return [];
  const plan = planProjector(s.plan.origin);
  return volumesInFrame(liveVolumes(s), plan, (ll) => area.toLocal(ll[0], ll[1]), heightAt).map(({ v, ring, z0 }) => ({
    name: v.name, use: v.use, floors: v.floors, ring, ll: v.ring.map(([x, y]) => plan.toLngLat(x, y)),
    ground: z0 - v.base, base: v.base, height: v.height, roof: v.roof,
  }));
}
