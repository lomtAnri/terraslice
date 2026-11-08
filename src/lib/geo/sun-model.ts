import { BRIDGE_WIDTH } from "./bridges";
import { sampleTerrain, terrainHeightAt, type TerrainGrid } from "./mesh";
import type { Scene } from "./scene";
import { buildModel } from "../export/model";
import type { Settings } from "../settings";
import type { Bounds, LngLat, XY } from "./types";

/**
 * Everything the 3D sun study and the insolation sheet draw: the terrain grid, building and bridge
 * meshes, trees, and a plan image (contours, roads, water, vegetation) to drape over the terrain.
 * Heights of buildings, bridges and trees already include the vertical exaggeration; terrain heights
 * are true and are exaggerated by the renderer.
 */
export interface SunModel {
  center: LngLat;
  bounds: Bounds;
  exaggeration: number;
  minZ: number;
  maxZ: number;
  terrain: { nx: number; ny: number; minX: number; minY: number; dx: number; dy: number; z: Float32Array };
  buildings: { positions: Float32Array; indices: Uint32Array };
  bridges: { positions: Float32Array; indices: Uint32Array };
  /** x, y, ground (exaggerated), height for each tree */
  trees: Float32Array;
  /** plan image for the terrain, north up, covering the bounds exactly */
  drape: ImageBitmap | null;
}

/** Most trees drawn in the sun study (they cast shadows, so each one costs twice). */
export const SUN_MAX_TREES = 20_000;
/** Terrain grid nodes for the sun study. */
const SUN_TERRAIN_NODES = 160_000;

export function buildSunGeometry(scene: Scene, heightAt: (x: number, y: number) => number, s: Settings): Omit<SunModel, "drape" | "center"> & { grid: TerrainGrid } {
  const ex = s.terrain.exaggeration;
  const grid = sampleTerrain(scene.bounds, Math.max(2, s.terrain.resolution), heightAt, SUN_TERRAIN_NODES);
  const m = buildModel(scene, grid, { exaggeration: ex, baseThickness: 0, solid: false, origin: "local-center", buildings: s.layers.buildings, terrain: false, trees: false });
  const L = s.layers;
  const all = [...(L.trees ? scene.trees : []), ...(L.woodTrees ? scene.standTrees : [])];
  const step = Math.max(1, Math.ceil(all.length / SUN_MAX_TREES));
  const picked = all.filter((_, i) => i % step === 0);
  const trees = new Float32Array(picked.length * 4);
  picked.forEach((t, i) => { trees.set([t.x, t.y, terrainHeightAt(grid, t.x, t.y) * ex, t.height], i * 4); });
  let minZ = Infinity, maxZ = -Infinity;
  for (const v of grid.z) { if (v < minZ) minZ = v; if (v > maxZ) maxZ = v; }
  return {
    bounds: scene.bounds, exaggeration: ex, minZ, maxZ, grid,
    terrain: { nx: grid.nx, ny: grid.ny, minX: grid.minX, minY: grid.minY, dx: grid.dx, dy: grid.dy, z: grid.z },
    buildings: { positions: new Float32Array(m.buildings.positions), indices: new Uint32Array(m.buildings.indices) },
    bridges: { positions: new Float32Array(m.bridges.positions), indices: new Uint32Array(m.bridges.indices) },
    trees,
  };
}

/** Plan colours for the drape: a light, quiet base like a printed site model. */
export const DRAPE = {
  ground: "#f2f2ee", wood: "#d6e4ca", grass: "#e2ecd6", water: "#c6dcef",
  contour: "#a9bea6", contourIndex: "#7d987a", road: "#ffffff", roadEdge: "#8e939a", path: "#a99b82",
  rail: "#6c6873", waterway: "#7aaed9", building: "#ffffff", buildingEdge: "#8e939a",
} as const;

type Ctx2D = Pick<OffscreenCanvasRenderingContext2D, "fillStyle" | "strokeStyle" | "lineWidth" | "lineCap" | "lineJoin" | "beginPath" | "moveTo" | "lineTo" | "closePath" | "fill" | "stroke" | "fillRect" | "setLineDash">;

/** Which plan layers go on the drape. */
export interface DrapeOptions { contours: boolean; roads: boolean; water: boolean; vegetation: boolean; buildings: boolean }
export const ALL_DRAPE: DrapeOptions = { contours: true, roads: true, water: true, vegetation: true, buildings: true };

/** Draw the plan of a scene onto a canvas of W × H pixels covering its bounds, north up. */
export function drawDrape(ctx: Ctx2D, scene: Scene, W: number, H: number, o: DrapeOptions = ALL_DRAPE): void {
  const b = scene.bounds;
  const k = W / (b.maxX - b.minX);
  const X = (x: number) => (x - b.minX) * k, Y = (y: number) => (b.maxY - y) * (H / (b.maxY - b.minY));
  const path = (pts: XY[], close: boolean) => {
    ctx.moveTo(X(pts[0][0]), Y(pts[0][1]));
    for (let i = 1; i < pts.length; i++) ctx.lineTo(X(pts[i][0]), Y(pts[i][1]));
    if (close) ctx.closePath();
  };
  ctx.fillStyle = DRAPE.ground;
  ctx.fillRect(0, 0, W, H);
  ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (const a of scene.areas) {
    if (a.kind === "water" ? !o.water : !o.vegetation) continue;
    ctx.beginPath();
    for (const r of a.rings) path(r, true);
    ctx.fillStyle = a.kind === "water" ? DRAPE.water : a.cls === "forest" || a.cls === "wood" || a.cls === "scrub" ? DRAPE.wood : DRAPE.grass;
    ctx.fill("evenodd");
  }
  const px = (m: number, min: number) => Math.max(min, m * k);
  for (const c of o.contours ? scene.contours : []) {
    ctx.beginPath(); path(c.pts, c.closed);
    ctx.strokeStyle = c.index ? DRAPE.contourIndex : DRAPE.contour;
    ctx.lineWidth = c.index ? px(0.9, 1.4) : px(0.45, 0.8);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const l of scene.lines.filter((x) => x.kind === "waterway" && o.water)) {
    ctx.beginPath(); path(l.pts, false);
    ctx.strokeStyle = DRAPE.waterway; ctx.lineWidth = px(l.cls === "river" ? 6 : 2, 1.2);
    ctx.stroke();
  }
  // roads at their width: a pale band with a fine edge, paths as dashes
  const roads = o.roads ? scene.lines.filter((x) => x.kind === "road" && !x.tunnel) : [];
  const foot = (cls: string) => ["footway", "path", "cycleway", "bridleway", "steps", "track", "pedestrian"].includes(cls);
  for (const pass of ["edge", "fill"] as const) {
    for (const l of roads) {
      if (foot(l.cls)) continue;
      const w = BRIDGE_WIDTH[l.cls] ?? 6;
      ctx.beginPath(); path(l.pts, false);
      ctx.strokeStyle = pass === "edge" ? DRAPE.roadEdge : DRAPE.road;
      ctx.lineWidth = pass === "edge" ? px(w, 1.6) + 1.2 : px(w, 0.8);
      ctx.stroke();
    }
  }
  ctx.setLineDash([3, 3]);
  for (const l of roads) {
    if (!foot(l.cls)) continue;
    ctx.beginPath(); path(l.pts, false);
    ctx.strokeStyle = DRAPE.path; ctx.lineWidth = px(1.5, 1);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const l of scene.lines.filter((x) => x.kind === "railway" && !x.tunnel && o.roads)) {
    ctx.beginPath(); path(l.pts, false);
    ctx.strokeStyle = DRAPE.rail; ctx.lineWidth = px(1.5, 1.2);
    ctx.stroke();
  }
  for (const bl of o.buildings ? scene.buildings : []) {
    ctx.beginPath();
    for (const r of bl.rings) path(r, true);
    ctx.fillStyle = DRAPE.building; ctx.fill("evenodd");
    ctx.strokeStyle = DRAPE.buildingEdge; ctx.lineWidth = 1; ctx.stroke();
  }
}

/** Draw a drape in a worker (or anywhere OffscreenCanvas exists). */
export function renderDrape(scene: Scene, o: DrapeOptions): ImageBitmap | null {
  if (typeof OffscreenCanvas === "undefined") return null;
  const { W, H } = drapeSize(scene.bounds);
  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawDrape(ctx, scene, W, H, o);
  return canvas.transferToImageBitmap();
}

/** Drape size: the longest side `max` pixels, the other in proportion. */
export function drapeSize(b: Bounds, max = 3072): { W: number; H: number } {
  const w = b.maxX - b.minX, h = b.maxY - b.minY;
  return w >= h ? { W: max, H: Math.max(16, Math.round((max * h) / w)) } : { W: Math.max(16, Math.round((max * w) / h)), H: max };
}

/** Terrain grid nodes for the 3D sketch of the analysis circle. */
const SKETCH_TERRAIN_NODES = 90_000;

/**
 * The site inside the analysis circle (or square) for the 3D sketch: terrain sampled over its square,
 * whole buildings whose footprint centre is inside, bridge decks and trees inside, and a plan
 * image (roads, water, green) for the ground. Same layout as the sun model, with the circle's
 * square as its bounds.
 */
export function buildSketchGeometry(scene: Scene, heightAt: (x: number, y: number) => number, s: Settings, R: number, square = false): Omit<SunModel, "drape" | "center"> {
  const sq: Bounds = { minX: -R, minY: -R, maxX: R, maxY: R };
  const inside = square ? (x: number, y: number) => Math.abs(x) <= R && Math.abs(y) <= R : (x: number, y: number) => x * x + y * y <= R * R;
  const centre = (r: XY[]) => {
    let x = 0, y = 0;
    for (const p of r) { x += p[0]; y += p[1]; }
    return inside(x / r.length, y / r.length);
  };
  const bridges: Scene["bridges"] = [];
  for (const br of scene.bridges) {
    let run: number[] = [];
    const flush = () => {
      if (run.length >= 2) {
        const s0 = br.s[run[0]], s1 = br.s[run[run.length - 1]];
        bridges.push({ ...br, pts: run.map((i) => br.pts[i]), ground: run.map((i) => br.ground[i]), s: run.map((i) => br.s[i]), piers: br.piers.filter((p) => p.s > s0 && p.s < s1) });
      }
      run = [];
    };
    br.pts.forEach((p, i) => { if (inside(p[0], p[1])) run.push(i); else flush(); });
    flush();
  }
  const cropped: Scene = {
    ...scene, bounds: sq,
    buildings: scene.buildings.filter((b) => centre(b.rings[0])),
    solids: scene.solids.filter((b) => centre(b.rings[0])),
    trees: scene.trees.filter((t) => inside(t.x, t.y)),
    standTrees: scene.standTrees.filter((t) => inside(t.x, t.y)),
    bridges,
  };
  const ex = s.terrain.exaggeration;
  const grid = sampleTerrain(sq, Math.max(1, s.terrain.resolution), heightAt, SKETCH_TERRAIN_NODES);
  const m = buildModel(cropped, grid, { exaggeration: ex, baseThickness: 0, solid: false, origin: "local-center", buildings: s.layers.buildings, terrain: false, trees: false });
  const L = s.layers;
  const all = [...(L.trees ? cropped.trees : []), ...(L.woodTrees ? cropped.standTrees : [])];
  const step = Math.max(1, Math.ceil(all.length / SUN_MAX_TREES));
  const picked = all.filter((_, i) => i % step === 0);
  const trees = new Float32Array(picked.length * 4);
  picked.forEach((t, i) => { trees.set([t.x, t.y, terrainHeightAt(grid, t.x, t.y) * ex, t.height], i * 4); });
  let minZ = Infinity, maxZ = -Infinity;
  for (let j = 0; j < grid.ny; j++) for (let i = 0; i < grid.nx; i++) {
    if (!inside(grid.minX + i * grid.dx, grid.minY + j * grid.dy)) continue;
    const v = grid.z[j * grid.nx + i];
    if (v < minZ) minZ = v; if (v > maxZ) maxZ = v;
  }
  if (!Number.isFinite(minZ)) { minZ = scene.minZ; maxZ = scene.maxZ; }
  return {
    bounds: sq, exaggeration: ex, minZ, maxZ,
    terrain: { nx: grid.nx, ny: grid.ny, minX: grid.minX, minY: grid.minY, dx: grid.dx, dy: grid.dy, z: grid.z },
    buildings: { positions: new Float32Array(m.buildings.positions), indices: new Uint32Array(m.buildings.indices) },
    bridges: { positions: new Float32Array(m.bridges.positions), indices: new Uint32Array(m.bridges.indices) },
    trees,
  };
}

/** The plan for the 3D sketch: roads, water and green inside the circle's square. */
export function renderSketchDrape(scene: Scene, R: number): ImageBitmap | null {
  if (typeof OffscreenCanvas === "undefined") return null;
  const W = 2048;
  const canvas = new OffscreenCanvas(W, W);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  drawDrape(ctx, { ...scene, bounds: { minX: -R, minY: -R, maxX: R, maxY: R } }, W, W, { contours: false, roads: true, water: true, vegetation: true, buildings: false });
  return canvas.transferToImageBitmap();
}
