import earcut from "earcut";
import { orient } from "./clip";
import type { Bounds, XY, XYZ } from "./types";

/** Regular elevation grid in the local plane; node (i, j) is at (minX + i·dx, minY + j·dy). */
export interface TerrainGrid {
  nx: number;
  ny: number;
  minX: number;
  minY: number;
  dx: number;
  dy: number;
  z: Float32Array;
}

export interface Mesh {
  /** x, y, z triples */
  positions: number[];
  /** triangle vertex indices, counter-clockwise seen from outside */
  indices: number[];
}

export function emptyMesh(): Mesh {
  return { positions: [], indices: [] };
}

export function sampleTerrain(bounds: Bounds, spacing: number, heightAt: (x: number, y: number) => number, maxNodes = 400_000): TerrainGrid {
  const w = bounds.maxX - bounds.minX, h = bounds.maxY - bounds.minY;
  let s = spacing;
  while (Math.ceil(w / s + 1) * Math.ceil(h / s + 1) > maxNodes) s *= 1.25;
  const nx = Math.max(2, Math.round(w / s) + 1);
  const ny = Math.max(2, Math.round(h / s) + 1);
  const dx = w / (nx - 1), dy = h / (ny - 1);
  const z = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) z[j * nx + i] = heightAt(bounds.minX + i * dx, bounds.minY + j * dy);
  return { nx, ny, minX: bounds.minX, minY: bounds.minY, dx, dy, z };
}

export function terrainHeightAt(t: TerrainGrid, x: number, y: number): number {
  const fx = Math.max(0, Math.min(t.nx - 1, (x - t.minX) / t.dx));
  const fy = Math.max(0, Math.min(t.ny - 1, (y - t.minY) / t.dy));
  const i0 = Math.min(t.nx - 2, Math.floor(fx)), j0 = Math.min(t.ny - 2, Math.floor(fy));
  const tx = fx - i0, ty = fy - j0;
  const z = t.z, nx = t.nx;
  const a = z[j0 * nx + i0], b = z[j0 * nx + i0 + 1], c = z[(j0 + 1) * nx + i0], d = z[(j0 + 1) * nx + i0 + 1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
}

export function terrainRange(t: TerrainGrid): { min: number; max: number } {
  let min = Infinity, max = -Infinity;
  for (const v of t.z) { if (v < min) min = v; if (v > max) max = v; }
  return { min, max };
}

/**
 * Terrain surface as triangles. With `baseZ` the mesh is closed into a watertight solid
 * (side walls plus a bottom fan) suitable for 3D printing.
 */
export function terrainMesh(t: TerrainGrid, exaggeration = 1, baseZ?: number): Mesh {
  const { nx, ny } = t;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) positions.push(t.minX + i * t.dx, t.minY + j * t.dy, t.z[j * nx + i] * exaggeration);
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  if (baseZ === undefined) return { positions, indices };

  // boundary loop counter-clockwise (seen from above): south edge W→E, east S→N, north E→W, west N→S
  const loop: number[] = [];
  for (let i = 0; i < nx - 1; i++) loop.push(i);
  for (let j = 0; j < ny - 1; j++) loop.push(j * nx + nx - 1);
  for (let i = nx - 1; i > 0; i--) loop.push((ny - 1) * nx + i);
  for (let j = ny - 1; j > 0; j--) loop.push(j * nx);
  const bottomStart = positions.length / 3;
  for (const v of loop) positions.push(positions[v * 3], positions[v * 3 + 1], baseZ);
  const n = loop.length;
  for (let k = 0; k < n; k++) {
    const top0 = loop[k], top1 = loop[(k + 1) % n];
    const bot0 = bottomStart + k, bot1 = bottomStart + ((k + 1) % n);
    // outward-facing wall: the loop runs counter-clockwise, so outside is to the right
    indices.push(top0, bot0, bot1, top0, bot1, top1);
  }
  const cx = t.minX + ((nx - 1) * t.dx) / 2, cy = t.minY + ((ny - 1) * t.dy) / 2;
  const center = positions.length / 3;
  positions.push(cx, cy, baseZ);
  for (let k = 0; k < n; k++) indices.push(center, bottomStart + ((k + 1) % n), bottomStart + k);
  return { positions, indices };
}

/** Extrude a polygon (outer ring + holes, local metres) between z0 and z1 into a closed prism. */
export function extrudePolygon(rings: XY[][], z0: number, z1: number, mesh: Mesh = emptyMesh()): Mesh {
  if (!rings.length || rings[0].length < 3 || !(z1 > z0)) return mesh;
  const rs = rings.map((r, k) => orient(r, k === 0));
  const flat: number[] = [];
  const holes: number[] = [];
  for (let k = 0; k < rs.length; k++) {
    if (k > 0) holes.push(flat.length / 2);
    for (const [x, y] of rs[k]) flat.push(x, y);
  }
  const tri = earcut(flat, holes.length ? holes : undefined, 2);
  const nv = flat.length / 2;
  const base = mesh.positions.length / 3;
  for (let v = 0; v < nv; v++) mesh.positions.push(flat[2 * v], flat[2 * v + 1], z0);
  for (let v = 0; v < nv; v++) mesh.positions.push(flat[2 * v], flat[2 * v + 1], z1);
  for (let t = 0; t < tri.length; t += 3) {
    let a = tri[t], b = tri[t + 1];
    const c = tri[t + 2];
    const cross = (flat[2 * b] - flat[2 * a]) * (flat[2 * c + 1] - flat[2 * a + 1]) - (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * c] - flat[2 * a]);
    if (cross < 0) [a, b] = [b, a];
    // counter-clockwise from above: the roof faces up, the reversed floor faces down
    mesh.indices.push(base + nv + a, base + nv + b, base + nv + c);
    mesh.indices.push(base + a, base + c, base + b);
  }
  let start = 0;
  for (const r of rs) {
    const n = r.length;
    for (let i = 0; i < n; i++) {
      const a = start + i, b = start + ((i + 1) % n);
      // outer ring CCW / holes CW: the solid is to the left of each edge, outside to the right
      mesh.indices.push(base + a, base + b, base + nv + b, base + a, base + nv + b, base + nv + a);
    }
    start += n;
  }
  return mesh;
}

export function appendMesh(target: Mesh, src: Mesh): Mesh {
  const off = target.positions.length / 3;
  for (const p of src.positions) target.positions.push(p);
  for (const i of src.indices) target.indices.push(i + off);
  return target;
}

export function meshBounds(m: Mesh): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.positions.length; i += 3) {
    for (let k = 0; k < 3; k++) { const v = m.positions[i + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  }
  return { min, max };
}

/**
 * A low-poly tree standing at (x, y, z): a hexagonal trunk and a faceted round crown.
 * Both are closed shells, so the result stays watertight. `height` is the tree top above z.
 */
export function treeMesh(x: number, y: number, z: number, height: number, mesh: Mesh = emptyMesh()): Mesh {
  const h = Math.max(2, height);
  const r = Math.max(1.2, Math.min(6, h * 0.32));
  const cz = z + h - r;
  // trunk: hexagonal prism from slightly below the ground into the crown
  const tr = Math.max(0.15, r * 0.12);
  const trunk: XY[] = Array.from({ length: 6 }, (_, k) => [x + tr * Math.cos((k * Math.PI) / 3), y + tr * Math.sin((k * Math.PI) / 3)]);
  extrudePolygon([trunk], z - 0.5, cz, mesh);
  // crown: UV sphere with 8 segments and 5 stacks, slightly flattened
  const seg = 8, stacks = 5, off = mesh.positions.length / 3, rz = r * 0.9;
  mesh.positions.push(x, y, cz + rz);
  for (let i = 1; i < stacks; i++) {
    const phi = (Math.PI * i) / stacks;
    for (let j = 0; j < seg; j++) {
      const th = (2 * Math.PI * j) / seg;
      mesh.positions.push(x + r * Math.sin(phi) * Math.cos(th), y + r * Math.sin(phi) * Math.sin(th), cz + rz * Math.cos(phi));
    }
  }
  mesh.positions.push(x, y, cz - rz);
  const top = off, bottom = off + 1 + (stacks - 1) * seg;
  const v = (i: number, j: number) => off + 1 + (i - 1) * seg + (j % seg);
  for (let j = 0; j < seg; j++) mesh.indices.push(top, v(1, j), v(1, j + 1));
  for (let i = 1; i < stacks - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = v(i, j), b = v(i, j + 1), c = v(i + 1, j), d = v(i + 1, j + 1);
      mesh.indices.push(a, c, d, a, d, b);
    }
  }
  for (let j = 0; j < seg; j++) mesh.indices.push(bottom, v(stacks - 1, j + 1), v(stacks - 1, j));
  return mesh;
}

/**
 * Left offset vectors of length `d` at each point of a polyline, mitred so offset lines stay
 * parallel to it (limited to 2× at sharp turns so they do not spike).
 */
function leftOffsets(pts: XYZ[], d: number): [number, number][] {
  const n = pts.length;
  const seg = (i: number): [number, number] => {
    const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  };
  const off: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = seg(Math.max(0, i - 1)), b = seg(Math.min(n - 2, i));
    let tx = a[0] + b[0], ty = a[1] + b[1];
    const tl = Math.hypot(tx, ty);
    if (tl < 1e-6) { tx = b[0]; ty = b[1]; } else { tx /= tl; ty /= tl; }
    const cos = Math.max(0.5, tx * b[0] + ty * b[1]);
    off.push([(-ty * d) / cos, (tx * d) / cos]);
  }
  return off;
}

/**
 * A closed box swept along a 3D centre line: `pts` z is the top surface, the box is `width` wide and
 * `thickness` deep. The top face goes to `top` (or `body` when null), the rest to `body`; with
 * `top` null the body is a closed shell (for STL and other solid exports).
 * Corners are mitred so consecutive segments join without gaps.
 */
export function sweepBox(pts: XYZ[], width: number, thickness: number, top: Mesh | null, body: Mesh): void {
  const n = pts.length;
  if (n < 2) return;
  const off = leftOffsets(pts, width / 2);
  const T = top ?? body;
  const vt = (m: Mesh, x: number, y: number, z: number) => { m.positions.push(x, y, z); return m.positions.length / 3 - 1; };
  // top face
  const tL: number[] = [], tR: number[] = [];
  for (let i = 0; i < n; i++) { const [x, y, z] = pts[i], [ox, oy] = off[i]; tL.push(vt(T, x + ox, y + oy, z)); tR.push(vt(T, x - ox, y - oy, z)); }
  for (let i = 0; i + 1 < n; i++) T.indices.push(tR[i], tR[i + 1], tL[i + 1], tR[i], tL[i + 1], tL[i]);
  // the rest of the shell (own vertices, so the two meshes stay independent)
  const L: number[] = [], R: number[] = [], bL: number[] = [], bR: number[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y, z] = pts[i], [ox, oy] = off[i];
    L.push(vt(body, x + ox, y + oy, z)); R.push(vt(body, x - ox, y - oy, z));
    bL.push(vt(body, x + ox, y + oy, z - thickness)); bR.push(vt(body, x - ox, y - oy, z - thickness));
  }
  const I = body.indices;
  for (let i = 0; i + 1 < n; i++) {
    I.push(bR[i], bL[i + 1], bR[i + 1], bR[i], bL[i], bL[i + 1]); // underside
    I.push(bL[i], L[i + 1], bL[i + 1], bL[i], L[i], L[i + 1]); // left side
    I.push(bR[i], bR[i + 1], R[i + 1], bR[i], R[i + 1], R[i]); // right side
  }
  I.push(bR[0], L[0], bL[0], bR[0], R[0], L[0]); // start cap
  const e = n - 1;
  I.push(bR[e], bL[e], L[e], bR[e], L[e], R[e]); // end cap
}

/** A vertical round column (closed prism) from z0 to z1. */
export function column(x: number, y: number, r: number, z0: number, z1: number, mesh: Mesh, sides = 10): void {
  const ring: XY[] = Array.from({ length: sides }, (_, k) => [x + r * Math.cos((2 * Math.PI * k) / sides), y + r * Math.sin((2 * Math.PI * k) / sides)]);
  extrudePolygon([ring], z0, z1, mesh);
}

export interface DeckPier { x: number; y: number; dx: number; dy: number; top: number; bottom: number }

/**
 * A bridge: the deck swept along `pts` (z = deck top) with a parapet or railing along each edge,
 * and a support under each pier position: one round column under narrow decks, columns under a
 * cross beam under wide ones. Pass `top` to get the riding surface as its own mesh (for colouring)
 * and `piers` for the supports; leave them null to put everything in `body` as closed solids.
 */
export function bridgeMesh(
  pts: XYZ[], width: number, thickness: number, piers: DeckPier[],
  out: { top: Mesh | null; body: Mesh; piers?: Mesh | null }, style: "road" | "rail" | "foot" = "road",
): void {
  if (pts.length < 2) return;
  sweepBox(pts, width, thickness, out.top, out.body);
  // parapets (roads, railways) or slim railings (footbridges) standing on the deck edges
  const ph = style === "foot" ? 1.1 : 1.0, pt = style === "foot" ? 0.18 : Math.min(0.35, width * 0.04);
  for (const side of [1, -1]) {
    const off = leftOffsets(pts, side * (width / 2 - pt / 2));
    sweepBox(pts.map((p, i) => [p[0] + off[i][0], p[1] + off[i][1], p[2] + ph] as XYZ), pt, ph + 0.02, null, out.body);
  }
  const P = out.piers ?? out.body;
  for (const p of piers) {
    const h = p.top - p.bottom;
    if (!(h > 0.5)) continue;
    const nx = -p.dy, ny = p.dx; // across the deck
    if (style === "foot" || width <= 7.5) {
      const r = style === "foot" ? 0.25 : Math.max(0.6, Math.min(1.5, 0.45 + 0.006 * h));
      column(p.x, p.y, r, p.bottom, p.top + 0.05, P);
      continue;
    }
    // a cross beam under the deck carried by two or three columns
    const capH = Math.min(1.2, h * 0.4), half = width / 2 - 0.6;
    sweepBox([[p.x - nx * half, p.y - ny * half, p.top + 0.05], [p.x + nx * half, p.y + ny * half, p.top + 0.05]], 1.6, capH + 0.05, null, P);
    const r = Math.max(0.5, Math.min(1.3, 0.4 + 0.005 * h));
    const count = width > 16 ? 3 : 2, spread = half - r - 0.4;
    for (let k = 0; k < count; k++) {
      const t = -1 + (2 * k) / (count - 1);
      column(p.x + nx * spread * t, p.y + ny * spread * t, r, p.bottom, p.top - capH + 0.05, P);
    }
  }
}
