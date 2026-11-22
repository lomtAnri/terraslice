import { simplify } from "../geo/contours";
import { sampleTerrain, treeMesh } from "../geo/mesh";
import type { Projector } from "../geo/projection";
import type { Scene } from "../geo/scene";
import type { XY } from "../geo/types";
import { activeScenario, USE_COLOR, USE_LABEL } from "../massing/model";
import { volumeMesh, type ExportVolume } from "../massing/geo";
import type { Settings } from "../settings";
import { buildModel, MAX_MODEL_TREES } from "./model";
import { PayloadArrays, type PayloadGroup, type PayloadHeader } from "./rhino-payload";
import { ATTRIBUTION, roadStyle, STYLE } from "./style";

/** The server refused the model as too large; ask again with less detail. */
export class ModelTooLargeError extends Error {}

/**
 * Budgets at detail 1. A Rhino file of this size stays under the ~4.5 MB a serverless response
 * may carry once compressed (terrain costs about 17 bytes a node, curves about 25 a point).
 */
const BUDGET = { terrainNodes: 120_000, curvePoints: 70_000, trees: MAX_MODEL_TREES, buildings: 80_000 };
const TREE_BLOCK_HEIGHT = 10;

export interface SitePayloadInput {
  title: string;
  scene: Scene;
  proj: Projector;
  settings: Settings;
  heightAt: (x: number, y: number) => number;
  proposed: ExportVolume[];
  now?: Date;
}

/** Densify a polyline so no segment is longer than `step`, then drape it on the ground. */
function drape(pts: XY[], closed: boolean, step: number, heightAt: (x: number, y: number) => number, sx: number, sy: number): number[] {
  const out: number[] = [];
  const n = pts.length, segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % n];
    const k = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
    for (let j = 0; j < k; j++) {
      const x = ax + ((bx - ax) * j) / k, y = ay + ((by - ay) * j) / k;
      out.push(x - sx, y - sy, heightAt(x, y));
    }
  }
  if (!closed) { const [x, y] = pts[n - 1]; out.push(x - sx, y - sy, heightAt(x, y)); }
  return out;
}

interface CurveSet { layer: string; color: string; names: string[]; curves: number[][]; closed: boolean[] }

/**
 * The site as a compact payload for the server's Rhino writer: true elevations (no exaggeration),
 * metres, origin at the area's south-west corner. `detail` below 1 thins terrain, curves and trees.
 */
export function siteRhinoPayload(inp: SitePayloadInput, detail = 1): Uint8Array {
  const { scene, proj, settings: s, heightAt } = inp;
  const b = scene.bounds;
  const sx = b.minX, sy = b.minY;
  const arr = new PayloadArrays();
  const groups: PayloadGroup[] = [];
  const L = s.layers;

  if (L.terrain) {
    const g = sampleTerrain(b, s.terrain.resolution, heightAt, Math.round(BUDGET.terrainNodes * detail));
    groups.push({ kind: "grid", layer: "Terrain", color: "#a8987a", name: `Terrain (${g.dx.toFixed(1)} m grid)`, nx: g.nx, ny: g.ny, x0: 0, y0: 0, dx: g.dx, dy: g.dy, z: arr.add("f32", g.z) });
  }

  // curves share one point budget: simplify contours and coarsen draped lines until they fit
  const budget = Math.round(BUDGET.curvePoints * detail);
  let tol = Math.max(0.25, s.terrain.resolution / 8), step = Math.max(4, s.terrain.resolution * 1.5);
  let sets: CurveSet[] = [];
  for (let attempt = 0; attempt < 14; attempt++) {
    sets = curveSets(inp, tol, step, sx, sy);
    const total = sets.reduce((n, c) => n + c.curves.reduce((m, x) => m + x.length / 3, 0), 0);
    if (total <= budget) break;
    tol *= 1.6; step *= 1.4;
  }
  for (const c of sets) {
    if (!c.curves.length) continue;
    groups.push({ kind: "curves", layer: c.layer, color: c.color, names: c.names, counts: arr.add("u32", c.curves.map((x) => x.length / 3)), xyz: arr.add("f32", c.curves.flat()), closed: arr.add("u32", c.closed.map((x) => (x ? 1 : 0))) });
  }

  let buildingNote = "";
  if (L.buildings && scene.solids.length) {
    const names: string[] = [], rings: number[] = [], xy: number[] = [], z: number[] = [];
    let solids = scene.solids.filter((bl) => bl.rings.length && bl.rings[0].length >= 3 && bl.height > 0);
    const cap = Math.round(BUDGET.buildings * detail);
    if (solids.length > cap) {
      // a whole city: keep the biggest volumes (each extrusion costs about 60 bytes of the file)
      const size = (bl: (typeof solids)[number]) => Math.abs(ringArea(bl.rings[0])) * bl.height;
      buildingNote = `${cap.toLocaleString("en-US")} of ${solids.length.toLocaleString("en-US")} buildings, the largest first; export a smaller area to get every building.`;
      solids = [...solids].sort((a, b) => size(b) - size(a)).slice(0, cap);
    }
    for (const bl of solids) {
      const rs = bl.rings.filter((r) => r.length >= 3);
      if (!rs.length) continue;
      names.push(`${bl.name ?? "Building"} · ${bl.height.toFixed(1)} m`);
      rings.push(rs.length, ...rs.map((r) => r.length));
      for (const r of rs) for (const [x, y] of r) xy.push(x - sx, y - sy);
      // pieces standing on the ground are sunk 1 m so they meet sloping terrain
      z.push(bl.base - (bl.minHeight > 0 ? 0 : 1), bl.base + bl.height);
    }
    if (names.length) groups.push({ kind: "extrusions", layer: "Buildings", color: "#d9dce0", names, rings: arr.add("u32", rings), xy: arr.add("f32", xy), z: arr.add("f32", z) });
  }

  if (L.trees || L.woodTrees) {
    const cap = Math.max(100, Math.round(BUDGET.trees * detail));
    const step = Math.max(1, Math.ceil(scene.standTrees.length / Math.max(1, cap - scene.trees.length)));
    const all = [...scene.trees, ...scene.standTrees.filter((_, i) => i % step === 0)].slice(0, cap);
    if (all.length) {
      const def = treeMesh(0, 0, 0, TREE_BLOCK_HEIGHT);
      const inst: number[] = [];
      for (const t of all) inst.push(t.x - sx, t.y - sy, heightAt(t.x, t.y), Math.max(2, t.height) / TREE_BLOCK_HEIGHT);
      groups.push({ kind: "blocks", layer: "Trees", color: "#4f8a3a", block: "TOPOLUMA tree", description: `A ${TREE_BLOCK_HEIGHT} m tree; each placement is scaled to the tree's height. Redefine the block to swap in your own tree.`, pos: arr.add("f32", def.positions), idx: arr.add("u32", def.indices), inst: arr.add("f32", inst) });
    }
  }

  if (scene.bridges.length) {
    const m = buildModel(scene, null, { exaggeration: 1, baseThickness: 0, solid: false, origin: "local-sw", buildings: false, terrain: false, bridges: true }).bridges;
    if (m.indices.length) groups.push({ kind: "mesh", layer: "Bridges", color: "#8d8a84", names: ["Bridges"], counts: arr.add("u32", [m.positions.length / 3, m.indices.length / 3]), pos: arr.add("f32", m.positions), idx: arr.add("u32", m.indices) });
  }

  // proposed massing of the active scenario: one sub-layer per use, flat roofs as extrusions
  if (inp.proposed.length) {
    const pitch = activeScenario(s.massing).assumptions.roofPitch;
    const byUse = new Map<string, ExportVolume[]>();
    for (const v of inp.proposed) byUse.set(v.use, [...(byUse.get(v.use) ?? []), v]);
    for (const [use, vols] of byUse) {
      const layer = `Proposed massing::${USE_LABEL[vols[0].use]}`, color = USE_COLOR[vols[0].use];
      const label = (v: ExportVolume) => `${v.name} · ${v.floors} floor${v.floors === 1 ? "" : "s"}`;
      const flat = vols.filter((v) => v.roof === "flat"), hip = vols.filter((v) => v.roof !== "flat");
      if (flat.length) {
        groups.push({
          kind: "extrusions", layer, color, names: flat.map(label),
          rings: arr.add("u32", flat.flatMap((v) => [1, v.ring.length])),
          xy: arr.add("f32", flat.flatMap((v) => v.ring.flatMap(([x, y]) => [x - sx, y - sy]))),
          z: arr.add("f32", flat.flatMap((v) => { const sink = v.base > 0 ? 0 : 1; return [v.ground + v.base - sink, v.ground + v.base + v.height]; })),
        });
      }
      if (hip.length) {
        const counts: number[] = [], pos: number[] = [], idx: number[] = [];
        for (const v of hip) {
          const sink = v.base > 0 ? 0 : 1;
          const m = volumeMesh(v.ring.map(([x, y]) => [x - sx, y - sy] as XY), v.ground + v.base - sink, v.height + sink, v.roof, pitch);
          counts.push(m.positions.length / 3, m.indices.length / 3);
          pos.push(...m.positions);
          idx.push(...m.indices);
        }
        groups.push({ kind: "mesh", layer, color, names: hip.map(label), counts: arr.add("u32", counts), pos: arr.add("f32", pos), idx: arr.add("u32", idx) });
      }
      void use;
    }
  }

  const sw = proj.toLngLat(b.minX, b.minY);
  const mc = proj.utmMapConversion("local-sw");
  const rot = (Math.atan2(mc.xAxisOrdinate, mc.xAxisAbscissa) * 180) / Math.PI;
  const header: PayloadHeader = {
    v: 1,
    title: inp.title.slice(0, 120),
    earth: { lat: sw[1], lng: sw[0], name: inp.title.slice(0, 120), description: `South-west corner of the TOPOLUMA area; model origin 0,0,0, elevation 0 = mean sea level` },
    strings: {
      "TOPOLUMA.title": inp.title.slice(0, 1000),
      "TOPOLUMA.generated": (inp.now ?? new Date()).toISOString().slice(0, 10),
      "TOPOLUMA.units": "metres; Z = elevation above mean sea level (true heights, no exaggeration)",
      "TOPOLUMA.origin": `0,0 is the south-west corner of the area at ${sw[1].toFixed(7)}, ${sw[0].toFixed(7)}; X east, Y true north`,
      "TOPOLUMA.utm": `${proj.utm.name} (EPSG:${proj.utm.epsg}): origin E ${mc.eastings.toFixed(3)} N ${mc.northings.toFixed(3)}; local X axis ${rot.toFixed(5)} deg from grid east; scale ${mc.scale.toFixed(8)}`,
      "TOPOLUMA.accuracy": "Context and early design only; it does not replace a site survey.",
      "TOPOLUMA.attribution": ATTRIBUTION.slice(0, 1000),
      ...(buildingNote ? { "TOPOLUMA.buildings": buildingNote } : {}),
    },
    groups,
  };
  return arr.encode(header);
}

function ringArea(r: XY[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return a / 2;
}

function curveSets(inp: SitePayloadInput, tol: number, step: number, sx: number, sy: number): CurveSet[] {
  const { scene, proj, settings: s, heightAt } = inp;
  const L = s.layers;
  const sets = new Map<string, CurveSet>();
  const set = (layer: string, color: string) => {
    let c = sets.get(layer);
    if (!c) { c = { layer, color, names: [], curves: [], closed: [] }; sets.set(layer, c); }
    return c;
  };
  const push = (c: CurveSet, name: string, xyz: number[], closed: boolean) => {
    if (xyz.length < 6) return;
    c.names.push(name); c.curves.push(xyz); c.closed.push(closed && xyz.length >= 9);
  };
  if (L.boundary) {
    const b = proj.bounds();
    push(set("Area boundary", STYLE.boundary.stroke), "Area boundary", drape([[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]], true, step, heightAt, sx, sy), true);
  }
  if (L.contours) {
    const idx = set("Contours::Index", STYLE.contourIndex.stroke), minor = set("Contours::Minor", STYLE.contourMinor.stroke);
    for (const l of scene.contours) {
      let pts = simplify(l.pts, tol);
      if (l.closed && pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts = pts.slice(0, -1);
      const xyz: number[] = [];
      for (const [x, y] of pts) xyz.push(x - sx, y - sy, l.elev);
      push(l.index ? idx : minor, `Contour ${+l.elev.toFixed(2)} m`, xyz, l.closed);
    }
  }
  for (const ln of scene.lines) {
    if (ln.tunnel || ln.pts.length < 2) continue;
    if (ln.kind === "road" && !L.roads) continue;
    if (ln.kind === "railway" && !L.railways) continue;
    if (ln.kind === "waterway" && !L.waterways) continue;
    const key = ln.kind === "road" ? roadStyle(ln.cls) : ln.kind === "railway" ? "railways" : "waterways";
    const st = STYLE[key];
    const layer = ln.kind === "road" ? `Roads::${st.label}` : st.label;
    push(set(layer, st.stroke), ln.name ?? ln.cls, drape(ln.pts, false, step, heightAt, sx, sy), false);
  }
  for (const a of scene.areas) {
    if ((a.kind === "water" && !L.water) || (a.kind === "vegetation" && !L.vegetation)) continue;
    const st = a.kind === "water" ? STYLE.water : STYLE.vegetation;
    for (const r of a.rings) if (r.length >= 3) push(set(st.label, st.stroke), a.name ?? a.cls, drape(r, true, step, heightAt, sx, sy), true);
  }
  return [...sets.values()];
}
