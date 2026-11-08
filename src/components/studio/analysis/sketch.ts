import type { SunModel } from "@/lib/geo/sun-model";
import { drapeTexture, makeRenderer, THREE, VIEW_AZIMUTH, type ViewDir } from "../sun/sun-scene";

export const SKETCH_ELEVATION = 35;

/**
 * The analysis circle (or square) as a little site model: the terrain on a thin base, white buildings
 * with fine dark edges, soft shadows, transparent around it. Drawn once into a canvas of px × px.
 */
export function sketchCanvas(model: SunModel, view: ViewDir, px: number, square = false): HTMLCanvasElement {
  const R = model.bounds.maxX;
  const ex = model.exaggeration;
  const { nx, ny, minX, minY, dx, dy, z } = model.terrain;
  const zAt = (x: number, y: number) => {
    const fi = Math.max(0, Math.min(nx - 1.001, (x - minX) / dx)), fj = Math.max(0, Math.min(ny - 1.001, (y - minY) / dy));
    const i = Math.floor(fi), j = Math.floor(fj), u = fi - i, v = fj - j;
    const k = j * nx + i;
    return ((z[k] * (1 - u) + z[k + 1] * u) * (1 - v) + (z[k + nx] * (1 - u) + z[k + nx + 1] * u) * v) * ex;
  };
  const scene = new THREE.Scene();
  const disposables: { dispose(): void }[] = [];
  const add = (o: THREE.Mesh | THREE.LineSegments | THREE.LineLoop | THREE.InstancedMesh) => {
    scene.add(o);
    disposables.push(o.geometry, o.material as THREE.Material);
  };

  // the terrain, draped with the plan: rings around the centre for a disc, a grid for a square;
  // `edge` lists the outline's vertices anticlockwise from above
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const edge: number[] = [];
  const vert = (x: number, y: number) => { pos.push(x, y, zAt(x, y)); uv.push((x + R) / (2 * R), (R - y) / (2 * R)); return pos.length / 3 - 1; };
  if (square) {
    const N = 140;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) vert(-R + (2 * R * i) / N, -R + (2 * R * j) / N);
    const at = (i: number, j: number) => j * (N + 1) + i;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) idx.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
    for (let i = 0; i < N; i++) edge.push(at(i, 0));
    for (let j = 0; j < N; j++) edge.push(at(N, j));
    for (let i = N; i > 0; i--) edge.push(at(i, N));
    for (let j = N; j > 0; j--) edge.push(at(0, j));
  } else {
    const NR = 48, NS = 200;
    vert(0, 0);
    for (let i = 1; i <= NR; i++) for (let j = 0; j < NS; j++) { const a = (2 * Math.PI * j) / NS, r = (R * i) / NR; vert(r * Math.cos(a), r * Math.sin(a)); }
    const at = (i: number, j: number) => (i === 0 ? 0 : 1 + (i - 1) * NS + (j % NS));
    for (let j = 0; j < NS; j++) idx.push(0, at(1, j), at(1, j + 1));
    for (let i = 1; i < NR; i++) for (let j = 0; j < NS; j++) idx.push(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i, j + 1));
    for (let j = 0; j < NS; j++) edge.push(at(NR, j));
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  tg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  tg.setIndex(idx);
  tg.computeVertexNormals();
  const map = drapeTexture(model.drape);
  if (map) disposables.push(map);
  const terrain = new THREE.Mesh(tg, new THREE.MeshLambertMaterial({ color: 0xffffff, map }));
  terrain.receiveShadow = true;
  add(terrain);

  // the base: a band round the rim down to a level bottom
  let rimMin = Infinity, rimMax = -Infinity;
  const rim: [number, number, number][] = [];
  for (const k of edge) { rim.push([pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]]); rimMin = Math.min(rimMin, pos[k * 3 + 2]); rimMax = Math.max(rimMax, pos[k * 3 + 2]); }
  const NE = rim.length;
  const zLow = Math.min(rimMin, model.minZ * ex);
  const baseZ = zLow - Math.max(4, 0.05 * R);
  const side: number[] = [];
  for (let j = 0; j < NE; j++) {
    const [x0, y0, z0] = rim[j], [x1, y1, z1] = rim[(j + 1) % NE];
    side.push(x0, y0, z0, x0, y0, baseZ, x1, y1, baseZ, x0, y0, z0, x1, y1, baseZ, x1, y1, z1);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.Float32BufferAttribute(side, 3));
  sg.computeVertexNormals();
  add(new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: 0xd9d7d1 })));
  const loop = (zf: (k: number) => number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(rim.flatMap(([x, y], k) => [x, y, zf(k)]), 3));
    add(new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color: 0x3a3d42 })));
  };
  loop((k) => rim[k][2] + 0.05);
  loop(() => baseZ);
  if (square) {
    // the slab's corners
    const corners: number[] = [];
    for (const [x, y] of [[-R, -R], [R, -R], [R, R], [-R, R]]) corners.push(x, y, zAt(x, y), x, y, baseZ);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
    add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x3a3d42 })));
  }

  // buildings: white blocks with dark edges
  let top = rimMax;
  if (model.buildings.indices.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(model.buildings.positions, 3));
    g.setIndex(new THREE.BufferAttribute(model.buildings.indices, 1));
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    g.dispose();
    const m = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ color: 0xfafaf7 }));
    m.castShadow = m.receiveShadow = true;
    add(m);
    add(new THREE.LineSegments(new THREE.EdgesGeometry(flat, 25), new THREE.LineBasicMaterial({ color: 0x2a2c30 })));
    const p = model.buildings.positions;
    for (let i = 2; i < p.length; i += 3) if (p[i] > top) top = p[i];
  }
  if (model.bridges.indices.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(model.bridges.positions, 3));
    g.setIndex(new THREE.BufferAttribute(model.bridges.indices, 1));
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    g.dispose();
    const m = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ color: 0xe2dfd8 }));
    m.castShadow = m.receiveShadow = true;
    add(m);
    add(new THREE.LineSegments(new THREE.EdgesGeometry(flat, 35), new THREE.LineBasicMaterial({ color: 0x6b6e74 })));
  }
  const n = model.trees.length / 4;
  if (n) {
    const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, n > 6000 ? 0 : 1), new THREE.MeshLambertMaterial({ color: 0xb4cfa3 }), n);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const x = model.trees[i * 4], y = model.trees[i * 4 + 1], g = model.trees[i * 4 + 2], ht = Math.max(2, model.trees[i * 4 + 3]);
      const r = Math.max(1.2, Math.min(6, ht * 0.32));
      mtx.compose(new THREE.Vector3(x, y, g + ht - r), q, new THREE.Vector3(r, r, r * 1.1));
      crowns.setMatrixAt(i, mtx);
      if (g + ht > top) top = g + ht;
    }
    crowns.castShadow = true;
    add(crowns);
  }

  // light from the viewer's left and behind, like a drawing; a soft sky fills the shade
  const A = VIEW_AZIMUTH[view];
  const sunAz = ((A - 70) * Math.PI) / 180, sunAlt = (48 * Math.PI) / 180;
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  const mid = new THREE.Vector3(0, 0, (zLow + top) / 2);
  sun.position.set(Math.sin(sunAz) * Math.cos(sunAlt), Math.cos(sunAz) * Math.cos(sunAlt), Math.sin(sunAlt)).multiplyScalar(R * 4).add(mid);
  sun.target.position.copy(mid);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera as THREE.OrthographicCamera;
  sc.left = sc.bottom = -R * 1.3; sc.right = sc.top = R * 1.3; sc.near = R * 0.5; sc.far = R * 8;
  sun.shadow.normalBias = Math.max(0.05, R / 4096) * 1.5;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xf6f8ff, 0xc2bcb0, 1.55), new THREE.AmbientLight(0xffffff, 0.15));

  // camera from the chosen side, fitted to the disc, its base and the tallest things on it
  const E = (SKETCH_ELEVATION * Math.PI) / 180, az = (A * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(E), Math.cos(az) * Math.cos(E), Math.sin(E));
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, R * 20);
  camera.up.set(0, 0, 1);
  camera.position.copy(mid).addScaledVector(dir, R * 6);
  camera.lookAt(mid);
  camera.updateMatrixWorld();
  const pts: THREE.Vector3[] = [];
  for (let j = 0; j < NE; j += 4) { const [x, y, zr] = rim[j]; for (const zz of [baseZ, zr, top]) pts.push(new THREE.Vector3(x, y, zz)); }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of pts) {
    const v = p.applyMatrix4(camera.matrixWorldInverse);
    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
  }
  const cxv = (x0 + x1) / 2, cyv = (y0 + y1) / 2, half = (Math.max(x1 - x0, y1 - y0) / 2) * 1.04;
  camera.left = cxv - half; camera.right = cxv + half; camera.bottom = cyv - half; camera.top = cyv + half;
  camera.updateProjectionMatrix();

  const gl = document.createElement("canvas");
  const renderer = makeRenderer(gl, { preserve: true, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(px, px, false);
  renderer.render(scene, camera);
  const out = document.createElement("canvas");
  out.width = out.height = px;
  out.getContext("2d")!.drawImage(gl, 0, 0);
  for (const d of disposables) d.dispose();
  sun.shadow.map?.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}
