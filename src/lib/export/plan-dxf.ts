import type { Mesh, TerrainGrid } from "../geo/mesh";
import { terrainHeightAt } from "../geo/mesh";
import type { Scene } from "../geo/scene";
import type { XY } from "../geo/types";
import { DxfWriter, dxfText } from "./dxf";
import { roadStyle, STYLE, type StyleKey } from "./style";

export interface PlanDxfOptions {
  toOut: (x: number, y: number) => XY;
  boundary: boolean;
  comment: string;
  /** outlines of proposed massing volumes (local metres), on a layer of their own */
  massing?: XY[][];
}

function layerFor(w: DxfWriter, key: StyleKey) {
  const s = STYLE[key];
  return w.layer(s.dxf, s.aci);
}

/** Rotation (degrees) of the local x axis in output coordinates (non-zero for UTM). */
function frameRotation(toOut: (x: number, y: number) => XY): number {
  const a = toOut(0, 0), b = toOut(100, 0);
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
}

/** Layered 2D plan: contours carry their elevation, everything else sits at 0. */
export function sceneToDxf2d(scene: Scene, o: PlanDxfOptions): string {
  const w = new DxfWriter();
  const T = (pts: XY[]) => pts.map(([x, y]) => o.toOut(x, y));
  const rot = frameRotation(o.toOut);
  const b = scene.bounds;
  for (const a of scene.areas) { const L = layerFor(w, a.kind === "water" ? "water" : "vegetation"); for (const r of a.rings) w.polyline(L, T(r), true); }
  for (const c of scene.contours) w.polyline(layerFor(w, c.index ? "contourIndex" : "contourMinor"), T(c.pts), c.closed, c.elev);
  if (scene.labels.length) {
    const L = layerFor(w, "contourLabel");
    const th = Math.max(0.4, Math.min(6, Math.min(b.maxX - b.minX, b.maxY - b.minY) / 260));
    for (const l of scene.labels) w.text(L, o.toOut(l.x, l.y), th, dxfText(l.text), l.angle + rot);
  }
  for (const l of scene.lines) {
    const key: StyleKey = l.kind === "road" ? roadStyle(l.cls) : l.kind === "railway" ? "railways" : "waterways";
    w.polyline(layerFor(w, key), T(l.pts), false);
  }
  for (const bl of scene.buildings) { const L = layerFor(w, "buildings"); for (const r of bl.rings) w.polyline(L, T(r), true); }
  for (const t of scene.trees) w.circle(layerFor(w, "trees"), o.toOut(t.x, t.y), Math.max(1.5, Math.min(6, t.height * 0.35)));
  if (o.boundary) w.polyline(layerFor(w, "boundary"), T([[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]]), true);
  for (const r of o.massing ?? []) w.polyline(layerFor(w, "massing"), T(r), true);
  return w.toString(o.comment);
}

/** Insert points so no segment is longer than `step` (for draping lines on terrain). */
export function densify(pts: XY[], step: number): XY[] {
  const out: XY[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const n = Math.floor(Math.hypot(x1 - x0, y1 - y0) / step);
      for (let k = 1; k < n; k++) out.push([x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    }
    out.push(pts[i]);
  }
  return out;
}

/**
 * 3D DXF: 3D faces for terrain and buildings (from the meshes, in local metres shifted by `shift`),
 * 3D contours, and lines draped over the terrain.
 */
export function sceneToDxf3d(
  scene: Scene,
  model: { terrain: Mesh | null; buildings: Mesh; trees?: Mesh; bridges?: Mesh; massing?: Mesh; shift: [number, number]; exaggeration: number },
  grid: TerrainGrid | null,
  o: PlanDxfOptions,
): string {
  const w = new DxfWriter();
  const ex = model.exaggeration;
  const out3 = (x: number, y: number, z: number) => { const p = o.toOut(x, y); return [p[0], p[1], z]; };
  const fromMesh = (x: number, y: number, z: number) => out3(x + model.shift[0], y + model.shift[1], z);
  const zAt = (x: number, y: number) => (grid ? terrainHeightAt(grid, x, y) : scene.minZ) * ex;
  const step = grid ? Math.max(1, Math.min(grid.dx, grid.dy)) : 5;
  if (model.terrain) w.mesh(layerFor(w, "terrain"), model.terrain, fromMesh);
  if (model.buildings.indices.length) w.mesh(layerFor(w, "buildings3d"), model.buildings, fromMesh);
  if (model.trees?.indices.length) w.mesh(layerFor(w, "trees3d"), model.trees, fromMesh);
  if (model.bridges?.indices.length) w.mesh(layerFor(w, "bridges3d"), model.bridges, fromMesh);
  if (model.massing?.indices.length) w.mesh(layerFor(w, "massing3d"), model.massing, fromMesh);
  for (const c of scene.contours) {
    const z = c.elev * ex;
    w.polyline3d(layerFor(w, c.index ? "contourIndex" : "contourMinor"), c.pts.map(([x, y]) => out3(x, y, z) as [number, number, number]), c.closed);
  }
  const lineKey = (l: { kind: string; cls: string }): StyleKey => l.kind === "road" ? roadStyle(l.cls) : l.kind === "railway" ? "railways" : "waterways";
  for (const l of scene.lines) {
    // bridges run along their decks (below); tunnels are underground, in the 2D plan only
    if (l.bridge || l.tunnel) continue;
    w.polyline3d(layerFor(w, lineKey(l)), densify(l.pts, step).map(([x, y]) => out3(x, y, zAt(x, y) + 0.05) as [number, number, number]), false);
  }
  for (const br of scene.bridges) w.polyline3d(layerFor(w, lineKey(br)), br.pts.map(([x, y, z]) => out3(x, y, z * ex + 0.05) as [number, number, number]), false);
  for (const a of scene.areas) {
    const L = layerFor(w, a.kind === "water" ? "water" : "vegetation");
    for (const r of a.rings) w.polyline3d(L, densify([...r, r[0]], step).slice(0, -1).map(([x, y]) => out3(x, y, zAt(x, y) + 0.05) as [number, number, number]), true);
  }
  if (!model.trees?.indices.length) for (const t of scene.trees) { const p = o.toOut(t.x, t.y); w.circle(layerFor(w, "trees"), p, Math.max(1.5, Math.min(6, t.height * 0.35)), t.z * ex); }
  if (o.boundary) {
    const b = scene.bounds;
    const ring = densify([[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY], [b.minX, b.minY]], step).slice(0, -1);
    w.polyline3d(layerFor(w, "boundary"), ring.map(([x, y]) => out3(x, y, zAt(x, y)) as [number, number, number]), true);
  }
  return w.toString(o.comment);
}
