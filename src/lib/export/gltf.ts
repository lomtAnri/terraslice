import type { Mesh } from "../geo/mesh";

/** One named, single-coloured mesh of a model (terrain, buildings, trees…). Z is up, metres. */
export interface ColorPart {
  name: string;
  mesh: Mesh;
  /** linear-ish sRGB 0..1 */
  color: [number, number, number];
  /** shared, smoothed vertex normals (terrain); otherwise viewers shade faces flat */
  smooth?: boolean;
}

export const PART_COLORS: Record<string, [number, number, number]> = {
  terrain: [0.83, 0.78, 0.68],
  buildings: [0.94, 0.94, 0.92],
  trees: [0.36, 0.55, 0.3],
  bridges: [0.62, 0.62, 0.6],
  proposed_massing: [0.93, 0.45, 0.2],
};

const ALIGN = 4;
const pad = (n: number) => (n + ALIGN - 1) & ~(ALIGN - 1);

/** Smooth per-vertex normals (area-weighted face normals), already converted to Y-up. */
function vertexNormalsYUp(m: Mesh): Float32Array {
  const p = m.positions, idx = m.indices;
  const n = new Float32Array(p.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += nx; n[k + 1] += ny; n[k + 2] += nz; }
  }
  const out = new Float32Array(p.length);
  for (let i = 0; i < n.length; i += 3) {
    const len = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
    // (x, y, z) Z-up → (x, z, -y) Y-up
    out[i] = n[i] / len; out[i + 1] = n[i + 2] / len; out[i + 2] = -n[i + 1] / len;
  }
  return out;
}

/**
 * Binary glTF 2.0 (.glb): one node, mesh and material per part, metres, Y up as the format
 * requires (model x → x, model z → y, model y → −z). Normals are written for smooth parts;
 * readers shade the rest flat, as the specification asks of them.
 */
export function meshesToGlb(parts: ColorPart[], meta: { generator: string; copyright?: string; extras?: Record<string, unknown> }): Uint8Array {
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  const bufferViews: Record<string, unknown>[] = [];
  const accessors: Record<string, unknown>[] = [];
  const view = (data: Float32Array | Uint32Array, target: number) => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, target });
    chunks.push(bytes);
    const padded = pad(bytes.length);
    if (padded > bytes.length) chunks.push(new Uint8Array(padded - bytes.length));
    byteLength += padded;
    return bufferViews.length - 1;
  };
  const meshes: Record<string, unknown>[] = [];
  const materials: Record<string, unknown>[] = [];
  const nodes: Record<string, unknown>[] = [];
  for (const part of parts) {
    const m = part.mesh;
    if (!m.indices.length) continue;
    const nv = m.positions.length / 3;
    const pos = new Float32Array(m.positions.length);
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < nv; i++) {
      const x = m.positions[i * 3], y = m.positions[i * 3 + 2], z = -m.positions[i * 3 + 1];
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      // bounds of the float32 values actually stored, as validators compare against them
      const f = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      for (let k = 0; k < 3; k++) { if (f[k] < min[k]) min[k] = f[k]; if (f[k] > max[k]) max[k] = f[k]; }
    }
    const attributes: Record<string, number> = {};
    accessors.push({ bufferView: view(pos, 34962), componentType: 5126, count: nv, type: "VEC3", min, max });
    attributes.POSITION = accessors.length - 1;
    if (part.smooth) {
      accessors.push({ bufferView: view(vertexNormalsYUp(m), 34962), componentType: 5126, count: nv, type: "VEC3" });
      attributes.NORMAL = accessors.length - 1;
    }
    accessors.push({ bufferView: view(Uint32Array.from(m.indices), 34963), componentType: 5125, count: m.indices.length, type: "SCALAR" });
    const indices = accessors.length - 1;
    materials.push({ name: part.name, doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [...part.color, 1], metallicFactor: 0, roughnessFactor: 0.9 } });
    meshes.push({ name: part.name, primitives: [{ attributes, indices, material: materials.length - 1, mode: 4 }] });
    nodes.push({ name: part.name, mesh: meshes.length - 1 });
  }
  const json: Record<string, unknown> = {
    asset: { version: "2.0", generator: meta.generator, ...(meta.copyright ? { copyright: meta.copyright } : {}), ...(meta.extras ? { extras: meta.extras } : {}) },
    scene: 0,
    scenes: [{ name: "TOPOLUMA site", nodes: nodes.map((_, i) => i) }],
    nodes, meshes, materials,
  };
  if (byteLength) Object.assign(json, { buffers: [{ byteLength }], bufferViews, accessors });
  const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = pad(jsonBytes.length);
  const total = 12 + 8 + jsonLen + (byteLength ? 8 + byteLength : 0);
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); // "glTF"
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // "JSON"
  out.set(jsonBytes, 20);
  out.fill(0x20, 20 + jsonBytes.length, 20 + jsonLen);
  if (byteLength) {
    let o = 20 + jsonLen;
    dv.setUint32(o, byteLength, true);
    dv.setUint32(o + 4, 0x004e4942, true); // "BIN\0"
    o += 8;
    for (const c of chunks) { out.set(c, o); o += c.length; }
  }
  return out;
}
