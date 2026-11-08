import { bridgeGeometry, bridgeStyle } from "../geo/bridges";
import { appendMesh, bridgeMesh, emptyMesh, extrudePolygon, type Mesh, type TerrainGrid, terrainHeightAt, terrainMesh, terrainRange, treeMesh } from "../geo/mesh";
import type { Scene } from "../geo/scene";

/** Most trees written to a 3D model (about 90 triangles each). */
export const MAX_MODEL_TREES = 6000;

export interface ModelOptions {
  exaggeration: number;
  /** solid base below the lowest point (metres); used for watertight STL */
  baseThickness: number;
  solid: boolean;
  origin: "local-sw" | "local-center";
  buildings: boolean;
  terrain: boolean;
  /** low-poly trees (default off) */
  trees?: boolean;
  /** most trees to include (default MAX_MODEL_TREES); generated woodland is thinned first */
  maxTrees?: number;
  /** bridge decks and piers (default on) */
  bridges?: boolean;
}

export interface Model {
  terrain: Mesh | null;
  buildings: Mesh;
  trees: Mesh;
  bridges: Mesh;
  /** mesh coordinates are local metres shifted by this (x, y) */
  originShift: [number, number];
  minZ: number;
  maxZ: number;
}

/** Terrain and building meshes in local metres (origin per options), heights exaggerated for terrain only. */
export function buildModel(scene: Scene, terrain: TerrainGrid | null, o: ModelOptions): Model {
  const b = scene.bounds;
  const sx = o.origin === "local-sw" ? b.minX : 0;
  const sy = o.origin === "local-sw" ? b.minY : 0;
  const ex = o.exaggeration;
  let tMesh: Mesh | null = null;
  let minZ = scene.minZ * ex, maxZ = scene.maxZ * ex;
  if (o.terrain && terrain) {
    const r = terrainRange(terrain);
    minZ = r.min * ex; maxZ = r.max * ex;
    const baseZ = o.solid ? minZ - Math.max(0.5, o.baseThickness) : undefined;
    tMesh = terrainMesh({ ...terrain, minX: terrain.minX - sx, minY: terrain.minY - sy }, ex, baseZ);
    if (baseZ !== undefined) minZ = baseZ;
  }
  const buildings = emptyMesh();
  if (o.buildings) {
    for (const bl of scene.solids) {
      const rings = bl.rings.map((r) => r.map(([x, y]) => [x - sx, y - sy] as [number, number]));
      // only the terrain is exaggerated; buildings keep their true size on top of it.
      // Pieces standing on the ground are sunk 1 m so they meet sloping terrain.
      const z0 = bl.ground * ex + bl.minHeight - (bl.minHeight > 0 ? 0 : 1);
      const z1 = bl.ground * ex + bl.minHeight + bl.height;
      appendMesh(buildings, extrudePolygon(rings, z0, z1));
      if (z1 > maxZ) maxZ = z1;
    }
  }
  const trees = emptyMesh();
  if (o.trees) {
    // mapped trees first, then generated woodland thinned to keep files a sensible size
    const cap = o.maxTrees ?? MAX_MODEL_TREES;
    const step = Math.max(1, Math.ceil(scene.standTrees.length / Math.max(1, cap - scene.trees.length)));
    const all = [...scene.trees, ...scene.standTrees.filter((_, i) => i % step === 0)].slice(0, cap);
    for (const t of all) {
      const ground = (o.terrain && terrain ? terrainHeightAt(terrain, t.x, t.y) : t.z) * ex;
      treeMesh(t.x - sx, t.y - sy, ground, t.height, trees);
      if (ground + t.height > maxZ) maxZ = ground + t.height;
    }
  }
  const bridges = emptyMesh();
  if (o.bridges !== false) {
    // decks keep their height above the (exaggerated) valley; piers stand on the model's terrain
    const groundAt = (x: number, y: number, z: number) => (o.terrain && terrain ? terrainHeightAt(terrain, x, y) : z) * ex;
    for (const br of scene.bridges) {
      const g = bridgeGeometry(br, (i) => br.pts[i][2] * ex, (p) => groundAt(p.x, p.y, p.ground));
      bridgeMesh(
        g.pts.map(([x, y, z]) => [x - sx, y - sy, z]), br.width, br.thickness,
        g.piers.map((p) => ({ ...p, x: p.x - sx, y: p.y - sy })), { top: null, body: bridges }, bridgeStyle(br),
      );
      for (const p of g.pts) if (p[2] > maxZ) maxZ = p[2];
    }
  }
  return { terrain: tMesh, buildings, trees, bridges, originShift: [sx, sy], minZ, maxZ };
}

/** Binary STL; with `printWidthMm` the model is scaled so its longest side has that length (millimetres). */
export function meshesToStl(meshes: Mesh[], o: { printWidthMm: number | null; widthM: number; heightM: number; zFloor: number }): Uint8Array {
  const k = o.printWidthMm ? o.printWidthMm / Math.max(o.widthM, o.heightM) : 1;
  let count = 0;
  for (const m of meshes) count += m.indices.length / 3;
  const buf = new ArrayBuffer(84 + count * 50);
  const dv = new DataView(buf);
  const header = `Terraslice STL - units ${o.printWidthMm ? "millimetres (scaled model)" : "metres"}`;
  for (let i = 0; i < 80; i++) dv.setUint8(i, i < header.length ? header.charCodeAt(i) : 32);
  dv.setUint32(80, count, true);
  let off = 84;
  for (const m of meshes) {
    const P = m.positions;
    for (let t = 0; t < m.indices.length; t += 3) {
      const ia = m.indices[t] * 3, ib = m.indices[t + 1] * 3, ic = m.indices[t + 2] * 3;
      const ax = P[ia] * k, ay = P[ia + 1] * k, az = (P[ia + 2] - o.zFloor) * k;
      const bx = P[ib] * k, by = P[ib + 1] * k, bz = (P[ib + 2] - o.zFloor) * k;
      const cx = P[ic] * k, cy = P[ic + 1] * k, cz = (P[ic + 2] - o.zFloor) * k;
      let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
      let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      for (const v of [nx, ny, nz, ax, ay, az, bx, by, bz, cx, cy, cz]) { dv.setFloat32(off, v, true); off += 4; }
      dv.setUint16(off, 0, true); off += 2;
    }
  }
  return new Uint8Array(buf);
}

/** Wavefront OBJ with one object per mesh. `upAxis` y swaps to the Y-up convention of 3D apps. */
export function meshesToObj(parts: { name: string; mesh: Mesh }[], o: { upAxis: "z" | "y"; header: string[] }): string {
  const out: string[] = o.header.map((l) => `# ${l}`);
  let base = 1;
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  for (const { name, mesh } of parts) {
    if (!mesh.indices.length) continue;
    out.push(`o ${name}`);
    const P = mesh.positions;
    for (let i = 0; i < P.length; i += 3) {
      out.push(o.upAxis === "y" ? `v ${f(P[i])} ${f(P[i + 2])} ${f(-P[i + 1])}` : `v ${f(P[i])} ${f(P[i + 1])} ${f(P[i + 2])}`);
    }
    for (let t = 0; t < mesh.indices.length; t += 3) out.push(`f ${mesh.indices[t] + base} ${mesh.indices[t + 1] + base} ${mesh.indices[t + 2] + base}`);
    base += P.length / 3;
  }
  return out.join("\n") + "\n";
}

export function mergeMeshes(meshes: (Mesh | null)[]): Mesh {
  const m = emptyMesh();
  for (const x of meshes) if (x) appendMesh(m, x);
  return m;
}
