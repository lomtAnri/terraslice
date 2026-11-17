import * as THREE from "three";
import type { SunModel } from "@/lib/geo/sun-model";
import { sunVector, type PathPoint, type SunPosition } from "@/lib/geo/sun";

/** Directions the model can be seen from (azimuth of the viewer, degrees from north). */
export const VIEW_AZIMUTH = { nw: 315, ne: 45, se: 135, sw: 225 } as const;
export type ViewDir = keyof typeof VIEW_AZIMUTH;

export const SUN_COLORS = { path: "#b3121d", sunrise: "#e07800", noon: "#2a5d9f", sunset: "#c0142d", ring: "#8f9399" } as const;

/**
 * The site as a solid model on a base, lit by the sun with real shadows, plus the sun-path
 * compass (horizon ring, ticks, the day's arc, the sun) for the interactive view. World axes:
 * x east, y north, z up, in metres around the area centre (heights exaggerated like the 3D view).
 */
export class SunScene {
  readonly scene = new THREE.Scene();
  /** centre of the horizon ring */
  readonly center: THREE.Vector3;
  readonly ringRadius: number;
  /** model extent for framing: the corners of the base */
  readonly corners: THREE.Vector3[];
  readonly overlay = new THREE.Group();
  /** the sun as last set, and the ends of the day's arc (for labels) */
  sunAt: { azimuth: number; altitude: number } = { azimuth: 180, altitude: 45 };
  pathStart: THREE.Vector3 | null = null;
  pathEnd: THREE.Vector3 | null = null;
  // Lambert shading divides by π: sun + sky add up to about full white on sunlit flat ground in summer
  private readonly sun = new THREE.DirectionalLight(0xfff6e8, 1.9);
  private readonly sky = new THREE.HemisphereLight(0xf4f7ff, 0xb9b3a6, 1.1);
  private readonly ambient = new THREE.AmbientLight(0xffffff, 0.1);
  private readonly arc = new THREE.Group();
  private readonly sunBall: THREE.Mesh;
  private readonly disposables: { dispose(): void }[] = [];
  private shadowSpan = 1;
  private readonly terrainMat: THREE.MeshLambertMaterial;
  private readonly groups = { buildings: [] as THREE.Object3D[], trees: [] as THREE.Object3D[], bridges: [] as THREE.Object3D[] };
  /** set when something that casts shadows changed; the view re-renders the shadow map then */
  shadowsDirty = true;

  constructor(model: SunModel) {
    const b = model.bounds, ex = model.exaggeration;
    const w = b.maxX - b.minX, h = b.maxY - b.minY;
    const size = Math.max(w, h);
    const zMin = model.minZ * ex;
    const baseZ = zMin - Math.min(400, Math.max(10, 0.07 * size));
    this.ringRadius = 0.9 * Math.hypot(w, h);
    let zSum = 0;
    for (const v of model.terrain.z) zSum += v;
    this.center = new THREE.Vector3((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (zSum / model.terrain.z.length) * ex);
    this.corners = [];
    for (const x of [b.minX, b.maxX]) for (const y of [b.minY, b.maxY]) for (const z of [baseZ, model.maxZ * ex]) this.corners.push(new THREE.Vector3(x, y, z));

    // terrain surface, draped with the plan
    const { nx, ny, minX, minY, dx, dy, z } = model.terrain;
    const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = minX + i * dx, y = minY + j * dy;
      pos.set([x, y, z[k] * ex], k * 3);
      uv.set([(x - b.minX) / w, (b.maxY - y) / h], k * 2);
    }
    const idx = new Uint32Array((nx - 1) * (ny - 1) * 6);
    let o = 0;
    for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
      const a = j * nx + i, bb = a + 1, c = a + nx + 1, d = a + nx;
      idx.set([a, bb, c, a, c, d], o); o += 6;
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    tg.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    tg.setIndex(new THREE.BufferAttribute(idx, 1));
    tg.computeVertexNormals();
    this.terrainMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: drapeTexture(model.drape) });
    const terrain = new THREE.Mesh(tg, this.terrainMat);
    terrain.castShadow = terrain.receiveShadow = true;
    this.add(terrain);

    // the base: side walls down to a flat bottom
    const side: number[] = [];
    const edge = (pts: [number, number][], ) => {
      for (let k = 0; k + 1 < pts.length; k++) {
        const [i0, j0] = pts[k], [i1, j1] = pts[k + 1];
        const x0 = minX + i0 * dx, y0 = minY + j0 * dy, x1 = minX + i1 * dx, y1 = minY + j1 * dy;
        const z0 = z[j0 * nx + i0] * ex, z1 = z[j1 * nx + i1] * ex;
        side.push(x0, y0, z0, x0, y0, baseZ, x1, y1, baseZ, x0, y0, z0, x1, y1, baseZ, x1, y1, z1);
      }
    };
    const ring: [number, number][] = [];
    for (let i = 0; i < nx; i++) ring.push([i, 0]);
    for (let j = 1; j < ny; j++) ring.push([nx - 1, j]);
    for (let i = nx - 2; i >= 0; i--) ring.push([i, ny - 1]);
    for (let j = ny - 2; j >= 0; j--) ring.push([0, j]);
    edge(ring);
    // walk is counter-clockwise from above: the walls face outwards; the bottom faces down
    side.push(b.minX, b.minY, baseZ, b.maxX, b.maxY, baseZ, b.maxX, b.minY, baseZ, b.minX, b.minY, baseZ, b.minX, b.maxY, baseZ, b.maxX, b.maxY, baseZ);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(side), 3));
    sg.computeVertexNormals();
    const base = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: 0xc9c9c5 }));
    base.receiveShadow = true;
    this.add(base);

    // buildings: white blocks with fine dark edges
    if (model.buildings.indices.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(model.buildings.positions, 3));
      g.setIndex(new THREE.BufferAttribute(model.buildings.indices, 1));
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      g.dispose();
      const m = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ color: 0xf7f7f4 }));
      m.castShadow = m.receiveShadow = true;
      this.add(m);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(flat, 25), new THREE.LineBasicMaterial({ color: 0x50545b }));
      this.add(edges);
      this.groups.buildings.push(m, edges);
    }
    if (model.bridges.indices.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(model.bridges.positions, 3));
      g.setIndex(new THREE.BufferAttribute(model.bridges.indices, 1));
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      g.dispose();
      const m = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ color: 0xdedbd4 }));
      m.castShadow = m.receiveShadow = true;
      this.add(m);
      this.groups.bridges.push(m);
    }

    // trees: round crowns on thin trunks
    const n = model.trees.length / 4;
    if (n) {
      // lighter crowns when there are many: each tree is drawn twice (view and shadow)
      const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, n > 6000 ? 0 : 1), new THREE.MeshLambertMaterial({ color: 0x86b866 }), n);
      const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshLambertMaterial({ color: 0x7a5c3e }), n);
      const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), color = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const x = model.trees[i * 4], y = model.trees[i * 4 + 1], g = model.trees[i * 4 + 2], ht = Math.max(2, model.trees[i * 4 + 3]);
        const r = Math.max(1.2, Math.min(6, ht * 0.32));
        mtx.compose(new THREE.Vector3(x, y, g + ht - r * 0.9), q, new THREE.Vector3(r, r, r * 0.9));
        crowns.setMatrixAt(i, mtx);
        const shade = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1 + 1) % 1;
        crowns.setColorAt(i, color.setRGB(0.47 + 0.14 * shade, 0.69 + 0.1 * shade, 0.36 + 0.06 * shade, THREE.SRGBColorSpace));
        const tr = Math.max(0.15, r * 0.12);
        mtx.compose(new THREE.Vector3(x, y, g - 0.5), q, new THREE.Vector3(tr, tr, ht - r * 0.9 + 0.5));
        trunks.setMatrixAt(i, mtx);
      }
      crowns.castShadow = trunks.castShadow = true;
      crowns.receiveShadow = true;
      this.add(crowns);
      this.add(trunks);
      this.groups.trees.push(crowns, trunks);
    }

    // light: the sun casts the shadows, the sky fills them in
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    this.shadowSpan = Math.hypot(w, h) / 2 + 20;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -this.shadowSpan;
    cam.right = cam.top = this.shadowSpan;
    cam.near = 1;
    cam.far = this.shadowSpan * 6 + (model.maxZ - model.minZ) * ex * 2;
    const texel = (2 * this.shadowSpan) / 4096;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = texel * 1.5;
    this.sun.target.position.copy(this.center);
    this.scene.add(this.sun, this.sun.target, this.sky, this.ambient);
    this.sky.position.set(0, 0, 1);

    // compass for the interactive view
    const R = this.ringRadius;
    const ringMat = new THREE.LineBasicMaterial({ color: SUN_COLORS.ring });
    for (const r of [R, R * 1.035]) {
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= 180; k++) { const a = (k / 180) * Math.PI * 2; pts.push(this.at(Math.cos(a) * r, Math.sin(a) * r, 0)); }
      this.overlay.add(this.track(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), ringMat)));
    }
    const ticks: THREE.Vector3[] = [];
    for (let d = 0; d < 360; d += 15) {
      const a = (d * Math.PI) / 180;
      ticks.push(this.at(Math.sin(a) * R, Math.cos(a) * R, 0), this.at(Math.sin(a) * R * 1.035, Math.cos(a) * R * 1.035, 0));
      if (d % 90 === 0) ticks.push(this.at(Math.sin(a) * R * 0.35, Math.cos(a) * R * 0.35, 0), this.at(Math.sin(a) * R, Math.cos(a) * R, 0));
    }
    this.overlay.add(this.track(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ticks), ringMat)));
    this.sunBall = new THREE.Mesh(new THREE.SphereGeometry(R * 0.035, 24, 16), new THREE.MeshBasicMaterial({ color: SUN_COLORS.path }));
    this.overlay.add(this.track(this.sunBall), this.arc);
    this.scene.add(this.overlay);
  }

  private add(o: THREE.Mesh | THREE.LineSegments | THREE.InstancedMesh) {
    this.scene.add(o);
    this.track(o);
  }

  private track<T extends THREE.Object3D>(o: T): T {
    const m = o as unknown as THREE.Mesh;
    if (m.geometry) this.disposables.push(m.geometry);
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (mat) for (const x of Array.isArray(mat) ? mat : [mat]) this.disposables.push(x);
    return o;
  }

  /** A point relative to the ring centre. */
  at(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(this.center.x + x, this.center.y + y, this.center.z + z);
  }

  /** Point on the sky dome for a sun position. */
  dome(p: { azimuth: number; altitude: number }): THREE.Vector3 {
    const [x, y, z] = sunVector({ azimuth: p.azimuth, altitude: Math.max(0, p.altitude) });
    return this.at(x * this.ringRadius, y * this.ringRadius, z * this.ringRadius);
  }

  get sunVisible() { return this.sunBall.visible; }

  /** Swap the plan on the terrain (when the shown layers change). */
  setDrape(bitmap: ImageBitmap | null) {
    const old = this.terrainMat.map;
    this.terrainMat.map = drapeTexture(bitmap);
    this.terrainMat.needsUpdate = true;
    old?.dispose();
  }

  /** Proposed massing volumes: solid blocks in their colours with fine edges, casting and taking shadows. Replaces earlier ones. */
  setMassing(parts: { positions: Float32Array; indices: Uint32Array; color: string }[]) {
    for (const o of this.massing) { this.scene.remove(o); (o as THREE.Mesh).geometry.dispose(); ((o as THREE.Mesh).material as THREE.Material).dispose(); }
    this.massing = [];
    for (const p of parts) {
      if (!p.indices.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(p.positions, 3));
      g.setIndex(new THREE.BufferAttribute(p.indices, 1));
      const flat = g.toNonIndexed();
      flat.computeVertexNormals();
      g.dispose();
      const m = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ color: new THREE.Color(p.color), side: THREE.DoubleSide }));
      m.castShadow = m.receiveShadow = true;
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(flat, 25), new THREE.LineBasicMaterial({ color: 0x2b2e33 }));
      this.scene.add(m, edges);
      this.massing.push(m, edges);
    }
    this.shadowsDirty = true;
  }
  private massing: THREE.Object3D[] = [];

  /** Whether the sun casts shadows. */
  setShadows(on: boolean) { this.sun.castShadow = on; this.shadowsDirty = true; }

  /** The terrain with its plan image, or plain like a white card model. */
  setTerrainPlain(plain: boolean) {
    this.terrainMat.color.set(plain ? 0xf2f1ec : 0xffffff);
    if (plain && this.terrainMat.map) { this.savedMap = this.terrainMat.map; this.terrainMat.map = null; }
    else if (!plain && !this.terrainMat.map && this.savedMap) { this.terrainMat.map = this.savedMap; this.savedMap = null; }
    this.terrainMat.needsUpdate = true;
  }
  private savedMap: THREE.Texture | null = null;

  /** Show or hide buildings, trees and bridges (hidden ones cast no shadow). */
  setVisible(v: { buildings: boolean; trees: boolean; bridges: boolean }) {
    for (const k of ["buildings", "trees", "bridges"] as const) for (const o of this.groups[k]) o.visible = v[k];
    this.shadowsDirty = true;
  }

  /** Light the model from the sun (null or below the horizon: no direct sun). */
  setSun(p: SunPosition | null) {
    this.shadowsDirty = true;
    const up = !!p && p.altitude > 0;
    this.sun.visible = up;
    this.sky.intensity = up ? 1.1 : 0.8;
    if (p) {
      this.sunAt = p;
      const [x, y, z] = sunVector({ azimuth: p.azimuth, altitude: Math.max(0.5, p.altitude) });
      this.sun.position.set(this.center.x + x * this.shadowSpan * 3, this.center.y + y * this.shadowSpan * 3, this.center.z + z * this.shadowSpan * 3);
      // warmer and dimmer near the horizon
      const t = Math.min(1, Math.max(0, p.altitude / 25));
      this.sun.color.setRGB(1, 0.86 + 0.12 * t, 0.72 + 0.2 * t);
      this.sun.intensity = 0.9 + 1.0 * t;
      this.sunBall.position.copy(this.dome(p));
    }
    this.sunBall.visible = up;
  }

  /** The day's arc across the sky, as a tube so it reads at any zoom. */
  setPath(path: PathPoint[]) {
    for (const c of [...this.arc.children]) {
      this.arc.remove(c);
      const m = c as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.pathStart = this.pathEnd = null;
    if (path.length < 2) return;
    this.pathStart = this.dome(path[0]);
    this.pathEnd = this.dome(path[path.length - 1]);
    const curve = new THREE.CatmullRomCurve3(path.map((p) => this.dome(p)));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(400, path.length * 3), this.ringRadius * 0.006, 8, false), new THREE.MeshBasicMaterial({ color: SUN_COLORS.path }));
    this.arc.add(tube);
    const dot = (p: THREE.Vector3, color: string) => { const m = new THREE.Mesh(new THREE.SphereGeometry(this.ringRadius * 0.016, 16, 12), new THREE.MeshBasicMaterial({ color })); m.position.copy(p); this.arc.add(m); };
    dot(this.dome(path[0]), SUN_COLORS.sunrise);
    dot(this.dome(path[path.length - 1]), SUN_COLORS.sunset);
  }

  /**
   * Frame an orthographic camera looking from `azimuth` (degrees from north) and `elevation`
   * so that the model, the horizon ring and the top of the sky dome all fit.
   */
  frame(camera: THREE.OrthographicCamera, aspect: number, azimuth: number, elevation: number, margin = 0.06) {
    const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180;
    const dist = this.ringRadius * 6;
    camera.up.set(0, 0, 1);
    camera.position.set(this.center.x + Math.sin(a) * Math.cos(e) * dist, this.center.y + Math.cos(a) * Math.cos(e) * dist, this.center.z + Math.sin(e) * dist);
    camera.lookAt(this.center);
    camera.near = 1;
    camera.far = dist * 3;
    camera.zoom = 1;
    camera.updateMatrixWorld(true);
    const pts = [...this.corners];
    for (let k = 0; k < 72; k++) { const t = (k / 72) * Math.PI * 2; pts.push(this.at(Math.cos(t) * this.ringRadius * 1.1, Math.sin(t) * this.ringRadius * 1.1, 0)); }
    // the whole sky dome: wherever a sun path may run, plus room for the time labels above it
    for (let alt = 10; alt <= 90; alt += 10) for (let az = 0; az < 360; az += 15) pts.push(this.dome({ azimuth: az, altitude: alt }).add(new THREE.Vector3(0, 0, this.ringRadius * 0.05)));
    const inv = camera.matrixWorldInverse;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { const q = p.clone().applyMatrix4(inv); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    let w = (x1 - x0) * (1 + 2 * margin), h = (y1 - y0) * (1 + 2 * margin);
    if (w / h < aspect) w = h * aspect; else h = w / aspect;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    camera.left = cx - w / 2; camera.right = cx + w / 2; camera.top = cy + h / 2; camera.bottom = cy - h / 2;
    camera.updateProjectionMatrix();
  }

  dispose() {
    this.setMassing([]);
    this.savedMap?.dispose();
    this.terrainMat.map?.dispose();
    for (const d of this.disposables) d.dispose();
    for (const c of this.arc.children) { const m = c as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    this.sun.shadow.map?.dispose();
  }
}

export function drapeTexture(bitmap: ImageBitmap | null): THREE.Texture | null {
  if (!bitmap) return null;
  const map = new THREE.Texture(bitmap as unknown as HTMLImageElement);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}

/** A renderer set up for shadows and print-like colours. */
export function makeRenderer(canvas: HTMLCanvasElement, opts: { preserve?: boolean; alpha?: boolean } = {}): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !!opts.alpha, preserveDrawingBuffer: !!opts.preserve });
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.outputColorSpace = THREE.SRGBColorSpace;
  if (opts.alpha) r.setClearColor(0xffffff, 0);
  return r;
}

export { THREE };
