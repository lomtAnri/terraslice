import { MercatorCoordinate, type CustomLayerInterface, type CustomRenderMethodInput, type Map as MlMap, type MapSourceDataEvent, type MapStyleDataEvent } from "maplibre-gl";
import type { PreviewBridge } from "@/lib/engine-protocol";
import { bridgeGeometry, bridgeStyle } from "@/lib/geo/bridges";
import { bridgeMesh, emptyMesh, type Mesh } from "@/lib/geo/mesh";
import { mul } from "./tree-layer";

const VERTEX = `#version 300 es
precision highp float;
uniform mat4 u_matrix;
uniform vec3 u_light;
in vec3 a_pos;
in vec3 a_normal;
in vec3 a_color;
out vec3 v_color;
void main() {
  vec3 n = normalize(a_normal);
  float diffuse = max(dot(n, u_light), 0.0);
  float sky = 0.5 + 0.5 * n.z;
  v_color = min(a_color * (0.5 + 0.45 * diffuse + 0.2 * sky), vec3(1.0));
  gl_Position = u_matrix * vec4(a_pos, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 v_color;
out vec4 fragColor;
void main() { fragColor = vec4(v_color, 1.0); }`;

type RGB = [number, number, number];
/** riding surfaces: asphalt, ballast, paving; the structure is light concrete, the supports a shade darker */
const DECK: Record<ReturnType<typeof bridgeStyle>, RGB> = { road: [0.34, 0.36, 0.4], rail: [0.47, 0.43, 0.39], foot: [0.8, 0.77, 0.72] };
const CONCRETE: RGB = [0.9, 0.89, 0.86];
const SUPPORT: RGB = [0.8, 0.79, 0.76];

/**
 * Bridge decks and piers for the map's 3D view. OpenStreetMap roads on bridges would otherwise
 * be draped over the terrain and dive into the valley; the deck spans it instead. Its ends are
 * seated on the map's own terrain surface, which can differ from our elevation model.
 */
export class BridgeLayer implements CustomLayerInterface {
  readonly id = "ts-bridges-3d";
  readonly type = "custom" as const;
  readonly renderingMode = "3d" as const;
  private map: MlMap | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private vbo: WebGLBuffer | null = null;
  private loc: { matrix: WebGLUniformLocation | null; light: WebGLUniformLocation | null } = { matrix: null, light: null };
  private bridges: PreviewBridge[] = [];
  private origin: MercatorCoordinate | null = null;
  private count = 0;
  private dirty = true;
  private visible = false;
  private exaggeration = 1;
  private terrainChanged = false;
  private uploadZoom = NaN;
  private readonly onData = (e: MapSourceDataEvent | MapStyleDataEvent) => {
    if (e.dataType === "source" && e.tile && e.sourceId === this.map?.getTerrain()?.source) this.terrainChanged = true;
  };
  private readonly onTerrain = () => { this.terrainChanged = true; };
  // re-seat on the terrain once it has settled, only when it changed (a repaint fires "idle" again)
  private readonly onIdle = () => {
    const map = this.map;
    if (!map || !this.visible || !this.bridges.length) return;
    if (!this.terrainChanged && Math.floor(map.getZoom()) === this.uploadZoom) return;
    this.terrainChanged = false;
    this.dirty = true;
    map.triggerRepaint();
  };

  setBridges(bridges: PreviewBridge[]) {
    this.bridges = bridges;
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
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("Bridge shader: " + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Bridge program: " + gl.getProgramInfoLog(p));
    this.program = p;
    this.loc = { matrix: gl.getUniformLocation(p, "u_matrix"), light: gl.getUniformLocation(p, "u_light") };
    // MapLibre caches GL bindings: put back what we change while setting up
    const prevVao = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null;
    const prevBuf = gl.getParameter(gl.ARRAY_BUFFER_BINDING) as WebGLBuffer | null;
    this.vbo = gl.createBuffer();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    const stride = 9 * 4;
    ([["a_pos", 0], ["a_normal", 3], ["a_color", 6]] as const).forEach(([name, off]) => {
      const l = gl.getAttribLocation(p, name);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, 3, gl.FLOAT, false, stride, off * 4);
    });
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
    if (this.vao) gl.deleteVertexArray(this.vao);
    if (this.vbo) gl.deleteBuffer(this.vbo);
    if (this.program) gl.deleteProgram(this.program);
    this.vao = this.vbo = this.program = null;
    this.map = this.gl = null;
  }

  /** Build the meshes in metres around a local origin (float32 keeps centimetres) and upload them flat-shaded. */
  private upload() {
    const gl = this.gl!, map = this.map!;
    this.dirty = false;
    this.uploadZoom = Math.floor(map.getZoom());
    this.count = 0;
    if (!this.bridges.length || !map.getTerrain()) return;
    let lng0 = 0, lat0 = 0, n0 = 0;
    for (const b of this.bridges) for (const c of b.coords) { lng0 += c[0]; lat0 += c[1]; n0++; }
    if (!n0) return;
    this.origin = MercatorCoordinate.fromLngLat([lng0 / n0, lat0 / n0], 0);
    const o = this.origin, unit = o.meterInMercatorCoordinateUnits();
    const ex = this.exaggeration;
    const local = (lng: number, lat: number): [number, number] => { const m = MercatorCoordinate.fromLngLat([lng, lat], 0); return [(m.x - o.x) / unit, (o.y - m.y) / unit]; };
    // the map's terrain where it roughly agrees with ours (before its tiles load it reports 0)
    const onMap = (lng: number, lat: number, own: number) => {
      const v = map.queryTerrainElevation([lng, lat]);
      return v !== null && Math.abs(v - own) < 30 * Math.max(1, ex) ? v : null;
    };
    const out: number[] = [];
    const push = (m: Mesh, color: [number, number, number]) => {
      const P = m.positions, I = m.indices;
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        for (const k of [a, b, c]) out.push(P[k], P[k + 1], P[k + 2], nx, ny, nz, color[0], color[1], color[2]);
      }
    };
    for (const b of this.bridges) {
      const c = b.coords;
      if (c.length < 2) continue;
      const first = c[0], last = c[c.length - 1];
      // offset of the map's terrain from ours at the two ends, blended along the deck
      const corrA = (onMap(first[0], first[1], first[3] * ex) ?? first[3] * ex) - first[3] * ex;
      const corrB = (onMap(last[0], last[1], last[3] * ex) ?? last[3] * ex) - last[3] * ex;
      const S0 = first[4], S = Math.max(1e-6, last[4] - first[4]);
      const corr = (s: number) => corrA + ((corrB - corrA) * (s - S0)) / S;
      const piers = b.piers.map(([lng, lat, s, ground]) => { const [x, y] = local(lng, lat); return { x, y, s, ground, lng, lat }; });
      const g = bridgeGeometry(
        { pts: c.map(([lng, lat, z]) => [...local(lng, lat), z]), s: c.map((p) => p[4]), piers, thickness: b.thickness },
        (i) => c[i][2] * ex + corr(c[i][4]),
        (p) => { const q = p as (typeof piers)[number]; const own = q.ground * ex + corr(q.s); return onMap(q.lng, q.lat, own) ?? own; },
      );
      const top = emptyMesh(), body = emptyMesh(), supports = emptyMesh();
      const style = bridgeStyle(b);
      bridgeMesh(g.pts, b.width, b.thickness, g.piers, { top, body, piers: supports }, style);
      push(top, DECK[style]);
      push(body, CONCRETE);
      push(supports, SUPPORT);
    }
    this.count = out.length / 9;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.DYNAMIC_DRAW);
  }

  render(gl: WebGL2RenderingContext, args: CustomRenderMethodInput) {
    if (!this.visible || !this.program || !this.vao) return;
    if (args.shaderData.variantName !== "mercator") return;
    if (this.dirty) this.upload();
    if (!this.count || !this.origin) return;
    const o = this.origin, s = o.meterInMercatorCoordinateUnits();
    const model = [s, 0, 0, 0, 0, -s, 0, 0, 0, 0, s, 0, o.x, o.y, 0, 1];
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.loc.matrix, false, new Float32Array(mul(args.defaultProjectionData.mainMatrix as ArrayLike<number>, model)));
    gl.uniform3f(this.loc.light, 0.45, -0.35, 0.82);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.count);
    gl.bindVertexArray(null);
  }
}
