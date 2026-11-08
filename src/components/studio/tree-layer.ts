import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MlMap, type MapSourceDataEvent, type MapStyleDataEvent } from "maplibre-gl";

export interface TreeInstance {
  lng: number;
  lat: number;
  /** ground elevation from our elevation model, metres */
  z: number;
  /** tree top above ground, metres */
  height: number;
}

const MAX_TREES = 60_000;
/** above this many trees the crowns use a lighter sphere */
const LOW_POLY_FROM = 20_000;

const VERTEX = `#version 300 es
precision highp float;
uniform mat4 u_matrix;
uniform float u_part;      // 0 = trunk, 1 = crown
uniform vec3 u_light;
in vec3 a_pos;
in vec3 a_normal;
in vec4 a_tree;            // local x, y (metres), ground altitude (metres, exaggerated), height
out vec3 v_color;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float h = max(2.0, a_tree.w);
  float r = clamp(h * 0.32, 1.2, 6.0);
  float cz = a_tree.z + h - r * 0.9;
  vec3 pos;
  vec3 n;
  vec3 base;
  if (u_part < 0.5) {
    float tr = max(0.18, r * 0.13);
    float bottom = a_tree.z - 0.6;
    pos = vec3(a_tree.xy + a_pos.xy * tr, bottom + a_pos.z * (cz - bottom));
    n = normalize(vec3(a_normal.xy, 0.0));
    base = vec3(0.42, 0.30, 0.19);
  } else {
    // a slightly squashed sphere; each tree gets its own shade of green
    float k = hash(a_tree.xy);
    vec3 s = vec3(r, r, r * 0.9) * (0.92 + 0.16 * k);
    pos = vec3(a_tree.xy, cz) + a_pos * s;
    n = normalize(a_normal / s);
    base = mix(vec3(0.38, 0.68, 0.26), vec3(0.56, 0.80, 0.33), k);
  }
  float diffuse = max(dot(n, u_light), 0.0);
  float sky = 0.5 + 0.5 * n.z;
  v_color = min(base * (0.45 + 0.5 * diffuse + 0.2 * sky), vec3(1.0));
  gl_Position = u_matrix * vec4(pos, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 v_color;
out vec4 fragColor;
void main() { fragColor = vec4(v_color, 1.0); }`;

interface Geometry { vao: WebGLVertexArrayObject; count: number; buffers: WebGLBuffer[] }

function sphere(seg = 12, stacks = 8): { pos: number[]; idx: number[] } {
  const pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= stacks; i++) {
    const phi = (Math.PI * i) / stacks;
    for (let j = 0; j <= seg; j++) {
      const th = (2 * Math.PI * j) / seg;
      pos.push(Math.sin(phi) * Math.cos(th), Math.sin(phi) * Math.sin(th), Math.cos(phi));
    }
  }
  for (let i = 0; i < stacks; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return { pos, idx };
}

function cylinder(seg = 8): { pos: number[]; nrm: number[]; idx: number[] } {
  const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
  for (let j = 0; j <= seg; j++) {
    const th = (2 * Math.PI * j) / seg, x = Math.cos(th), y = Math.sin(th);
    pos.push(x, y, 0, x, y, 1);
    nrm.push(x, y, 0, x, y, 0);
  }
  for (let j = 0; j < seg; j++) { const a = j * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return { pos, nrm, idx };
}

/**
 * Round 3D trees for the map's 3D view: one instanced draw for all crowns (smooth-shaded
 * spheres) and one for all trunks. Shares the depth buffer with the extruded buildings.
 */
export class TreeLayer implements CustomLayerInterface {
  readonly id = "ts-trees-round";
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;
  private map: MlMap | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private crown: Geometry | null = null;
  private crownLow: Geometry | null = null;
  private trunk: Geometry | null = null;
  private instances: WebGLBuffer | null = null;
  private loc: { matrix: WebGLUniformLocation | null; part: WebGLUniformLocation | null; light: WebGLUniformLocation | null } = { matrix: null, part: null, light: null };
  private trees: TreeInstance[] = [];
  private origin: MercatorCoordinate | null = null;
  private count = 0;
  private dirty = true;
  private visible = false;
  private exaggeration = 1;
  /** terrain tiles arrived, or the zoom level changed, since the last upload */
  private terrainChanged = false;
  private uploadZoom = NaN;
  private readonly onData = (e: MapSourceDataEvent | MapStyleDataEvent) => {
    if (e.dataType === "source" && e.tile && e.sourceId === this.map?.getTerrain()?.source) this.terrainChanged = true;
  };
  private readonly onTerrain = () => { this.terrainChanged = true; };
  // re-seat the trees on the map's terrain once it has settled. Only when it really changed:
  // a repaint from here fires "idle" again, so an unconditional refresh would loop forever.
  private readonly onIdle = () => {
    const map = this.map;
    if (!map || !this.visible || !this.trees.length) return;
    if (!this.terrainChanged && Math.floor(map.getZoom()) === this.uploadZoom) return;
    this.terrainChanged = false;
    this.dirty = true;
    map.triggerRepaint();
  };

  setTrees(trees: TreeInstance[]) {
    const step = Math.max(1, Math.ceil(trees.length / MAX_TREES));
    this.trees = step === 1 ? trees : trees.filter((_, i) => i % step === 0);
    this.dirty = true;
    this.map?.triggerRepaint();
  }

  setView(visible: boolean, exaggeration: number) {
    this.visible = visible;
    if (exaggeration !== this.exaggeration) { this.exaggeration = exaggeration; this.dirty = true; }
    this.map?.triggerRepaint();
  }

  onAdd(map: MlMap, gl: WebGL2RenderingContext) {
    this.map = map;
    this.gl = gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("Tree shader: " + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Tree program: " + gl.getProgramInfoLog(p));
    this.program = p;
    this.loc = { matrix: gl.getUniformLocation(p, "u_matrix"), part: gl.getUniformLocation(p, "u_part"), light: gl.getUniformLocation(p, "u_light") };
    // MapLibre caches GL bindings: put back what we change while setting up
    const prevVao = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null;
    const prevBuf = gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
    this.instances = gl.createBuffer();
    const s = sphere();
    this.crown = this.geometry(s.pos, s.pos, s.idx);
    const sl = sphere(8, 5);
    this.crownLow = this.geometry(sl.pos, sl.pos, sl.idx);
    const c = cylinder();
    this.trunk = this.geometry(c.pos, c.nrm, c.idx);
    gl.bindVertexArray(prevVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, prevBuf);
    this.dirty = true;
    map.on("idle", this.onIdle);
    map.on("data", this.onData);
    map.on("terrain", this.onTerrain);
  }

  onRemove(map: MlMap, gl: WebGL2RenderingContext) {
    map.off("idle", this.onIdle);
    map.off("data", this.onData);
    map.off("terrain", this.onTerrain);
    for (const g of [this.crown, this.crownLow, this.trunk]) if (g) { gl.deleteVertexArray(g.vao); for (const b of g.buffers) gl.deleteBuffer(b); }
    if (this.instances) gl.deleteBuffer(this.instances);
    if (this.program) gl.deleteProgram(this.program);
    this.crown = this.crownLow = this.trunk = null;
    this.instances = this.program = null;
    this.map = this.gl = null;
  }

  private geometry(pos: number[], nrm: number[], idx: number[]): Geometry {
    const gl = this.gl!, p = this.program!;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    const attr = (name: string, data: number[]) => {
      const b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      const l = gl.getAttribLocation(p, name);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0);
      return b;
    };
    const b1 = attr("a_pos", pos), b2 = attr("a_normal", nrm);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    const lt = gl.getAttribLocation(p, "a_tree");
    gl.enableVertexAttribArray(lt);
    gl.vertexAttribPointer(lt, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(lt, 1);
    const ib = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: idx.length, buffers: [b1, b2, ib] };
  }

  /** Instance data in metres around a local origin, so float32 keeps centimetre precision. */
  private upload() {
    const gl = this.gl!, map = this.map!;
    this.dirty = false;
    this.uploadZoom = Math.floor(map.getZoom());
    this.count = this.trees.length;
    if (!this.count) return;
    let lng = 0, lat = 0;
    for (const t of this.trees) { lng += t.lng; lat += t.lat; }
    this.origin = MercatorCoordinate.fromLngLat([lng / this.count, lat / this.count], 0);
    const unit = this.origin.meterInMercatorCoordinateUnits();
    const terrainOn = !!map.getTerrain();
    const data = new Float32Array(this.count * 4);
    this.trees.forEach((t, i) => {
      const m = MercatorCoordinate.fromLngLat([t.lng, t.lat], 0);
      // stand on the map's own terrain surface (already exaggerated); before its tiles have loaded
      // it reports 0, so fall back to our elevation model when the two disagree wildly
      const own = terrainOn ? t.z * this.exaggeration : 0;
      const q = terrainOn ? map.queryTerrainElevation([t.lng, t.lat]) : null;
      data[i * 4] = (m.x - this.origin!.x) / unit;
      data[i * 4 + 1] = (this.origin!.y - m.y) / unit;
      data[i * 4 + 2] = q !== null && Math.abs(q - own) < 30 * Math.max(1, this.exaggeration) ? q : own;
      data[i * 4 + 3] = t.height;
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }

  render(gl: WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.visible || !this.program || !this.crown || !this.crownLow || !this.trunk) return;
    if (args.shaderData.variantName !== "mercator") return;
    if (this.dirty) this.upload();
    if (!this.count || !this.origin) return;
    // model matrix: local metres (x east, y north, z up) to mercator units, then MapLibre's projection
    const o = this.origin, s = o.meterInMercatorCoordinateUnits();
    const model = [s, 0, 0, 0, 0, -s, 0, 0, 0, 0, s, 0, o.x, o.y, 0, 1];
    const m = mul(args.defaultProjectionData.mainMatrix as ArrayLike<number>, model);
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.loc.matrix, false, new Float32Array(m));
    gl.uniform3f(this.loc.light, 0.45, -0.35, 0.82);
    const crown = this.count > LOW_POLY_FROM ? this.crownLow : this.crown;
    for (const [g, part] of [[this.trunk, 0], [crown, 1]] as const) {
      gl.uniform1f(this.loc.part, part);
      gl.bindVertexArray(g.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_SHORT, 0, this.count);
    }
    gl.bindVertexArray(null);
  }
}

/** Column-major 4x4 multiply a·b in double precision. */
export function mul(a: ArrayLike<number>, b: number[]): number[] {
  const out = new Array<number>(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let v = 0;
    for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k];
    out[c * 4 + r] = v;
  }
  return out;
}
