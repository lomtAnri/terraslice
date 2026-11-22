/// <reference lib="webworker" />
import { blitTerrariumTile, emptyGrid, fillGaps, gridRange, levelWater, pixelWindow, sampleLngLat, tilesForWindow, type DemGrid } from "../lib/geo/dem";
import { createDemSource } from "../lib/geo/dem-source";
import { metresPerPixel, pickDemZoom } from "../lib/geo/mercator";
import { Projector } from "../lib/geo/projection";
import type { CoverGrid } from "../lib/geo/landcover";
import { categoryOf, classKeys } from "../lib/geo/building-style";
import { buildScene, ContourError, heightSampler, waterPolygons, type Scene } from "../lib/geo/scene";
import { buildSketchGeometry, buildSunGeometry, renderDrape, renderSketchDrape } from "../lib/geo/sun-model";
import { buildDiagram, siteFigures, type DPrim } from "../lib/geo/analysis";
import { analyzeParcel } from "../lib/geo/parcel";
import { computeSection } from "../lib/geo/section";
import { decodeTile, finishMvt, mvtTiles, newCollector, MVT_ZOOM } from "../lib/geo/mvt";
import type { OsmFeature, XY } from "../lib/geo/types";
import { gunzipSync, gzipSync } from "fflate";
import { exportScene, exportSection, ExportUserError, ModelTooLargeError, readme, zipFiles, slug, type ExportContext, type ExportFile } from "../lib/export";
import { LayoutError } from "../lib/export/drawing";
import type { EngineEnvelope, EngineReply, EngineRequest, EngineResponse, FileOut, Preview, PreviewBridge, PreviewFeature } from "../lib/engine-protocol";
import type { Settings } from "../lib/settings";

declare const self: DedicatedWorkerGlobalScope;

let grid: DemGrid | null = null;
/** the grid with water bodies levelled, rebuilt when the grid or the features change */
let levelled: DemGrid | null = null;
/** each water polygon's level in `levelled`, sent to the map so its 3D terrain is flat there too */
let waterLevels: { poly: [number, number][][]; level: number }[] = [];
let proj: Projector | null = null;
let features: OsmFeature[] = [];
let cover: CoverGrid | null = null;
let scene: Scene | null = null;
let sceneKey = "";

class UserError extends Error {}

async function loadDem(req: Extract<EngineRequest, { type: "dem" }>, report: (f: number) => void = () => {}): Promise<EngineResponse> {
  const p = new Projector(req.area);
  const size = Math.max(req.area.width, req.area.height);
  const z = pickDemZoom(req.area.center[1], size * 1.1, 1400, 15, 8);
  const win = pixelWindow(p.cornersLngLat(), z, 24);
  const g = emptyGrid(z, win);
  const tiles = tilesForWindow(z, win);
  let failed = 0, done = 0, patched = 0, fallback = 0, coarse = 0;
  const src = createDemSource(req.urls, { cacheSize: 160 });
  const queue = [...tiles];
  const worker = async () => {
    while (queue.length) {
      const t = queue.shift()!;
      try {
        const d = await src.tile(t.z, t.x, t.y);
        if (d) {
          if (d.patched) patched++;
          if (d.source === "aws") fallback++;
          coarse = Math.max(coarse, d.upsampled);
          blitTerrariumTile(g, t, d.data);
        } else failed++;
      } catch { failed++; }
      done++;
      report(done / tiles.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, tiles.length) }, worker));
  if (failed > tiles.length * 0.3) throw new UserError("The elevation service did not respond. Check your connection and try again.");
  if (fillGaps(g) === g.data.length) throw new UserError("There is no elevation data for this area.");
  grid = g; levelled = null; proj = p; scene = null; sceneKey = ""; cover = null;
  const r = gridRange(g);
  void done;
  return { type: "dem", info: { zoom: z, resolution: metresPerPixel(req.area.center[1], z), min: r.min, max: r.max, tiles: tiles.length, failedTiles: failed, patchedTiles: patched, fallbackTiles: fallback, source: fallback === tiles.length ? "aws" : fallback ? "mixed" : "mapterhorn", nativeZoom: z - coarse } };
}

function terrainGrid(): DemGrid {
  if (!grid) throw new UserError("Load the terrain first.");
  if (!levelled) { const w = levelWater(grid, waterPolygons(features)); levelled = w.grid; waterLevels = w.levels; }
  return levelled;
}

function ensureScene(settings: Settings): Scene {
  if (!grid || !proj) throw new UserError("Load the terrain first.");
  const key = JSON.stringify([settings.layers, settings.contours, settings.buildings]);
  if (scene && key === sceneKey) return scene;
  try {
    scene = buildScene(proj.area, terrainGrid(), features, settings, cover);
  } catch (e) {
    if (e instanceof ContourError) throw new UserError(e.message);
    throw e;
  }
  sceneKey = key;
  return scene;
}

const ringsArea = (rings: XY[][]) => rings.reduce((t, r, k) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return t + (k ? -1 : 1) * Math.abs(a / 2); }, 0);

function preview(s: Scene, p: Projector, levelHeight = 3): Preview {
  const ll = (pts: XY[]) => pts.map(([x, y]) => { const q = p.toLngLat(x, y); return [Math.round(q[0] * 1e7) / 1e7, Math.round(q[1] * 1e7) / 1e7] as [number, number]; });
  const ring = (r: XY[]) => { const c = ll(r); c.push(c[0]); return c; };
  const contours: PreviewFeature[] = s.contours.map((c) => {
    const coords = ll(c.pts);
    if (c.closed) coords.push(coords[0]);
    return { type: "Feature", properties: { elev: c.elev, index: c.index }, geometry: { type: "LineString", coordinates: coords } };
  });
  const r1 = (v: number) => Math.round(v * 10) / 10;
  // what the map needs to colour, filter, select and describe a building
  const footprint = new Map(s.buildings.map((b) => [b.id, Math.round(ringsArea(b.rings))]));
  const outline = new Map(s.buildings.map((b) => [b.id, b]));
  const facts = (b: Scene["buildings"][number]) => {
    const o = (b.parent && outline.get(b.parent)) || b;
    const top = b.minHeight + b.height, lh = o.levelHeight ?? levelHeight;
    const floors = b.levels ?? Math.max(1, Math.round(b.height / lh));
    const mapped = categoryOf(b.use ?? o.use, b.cls === "yes" && o !== b ? o.cls : b.cls);
    const inferred = mapped === "none" && o.inferred ? o.inferred : null;
    const cat = inferred ?? mapped;
    const area = footprint.get(o.id) ?? Math.round(ringsArea(b.rings));
    return {
      id: o.id, cls: o.cls, use: o.use ?? "", name: o.name ?? "", tagged: b.tagged, h: r1(top), fl: floors, flm: b.levels ? 1 : 0, lh, yr: o.year ?? 0, ar: area, cat, inf: inferred ? 1 : 0, ed: o.edited ? 1 : 0,
      ...classKeys({ cat, height: top, floors, area, year: o.year }),
    };
  };
  const buildings: PreviewFeature[] = s.buildings.map((b) => ({ type: "Feature", properties: { height: r1(b.minHeight + b.height), ...facts(b) }, geometry: { type: "Polygon", coordinates: b.rings.map(ring) } }));
  const solids: PreviewFeature[] = s.solids.map((b) => ({ type: "Feature", properties: { base: r1(b.minHeight), top: r1(b.minHeight + b.height), ...facts(b) }, geometry: { type: "Polygon", coordinates: b.rings.map(ring) } }));
  const lines: PreviewFeature[] = s.lines.map((l) => ({
    type: "Feature", properties: { kind: l.kind, cls: l.cls, name: l.name ?? "", ...(l.bridge ? { bridge: true } : {}), ...(l.tunnel ? { tunnel: true } : {}) },
    geometry: { type: "LineString", coordinates: ll(l.pts) },
  }));
  const areas: PreviewFeature[] = s.areas.map((a) => ({ type: "Feature", properties: { kind: a.kind, cls: a.cls }, geometry: { type: "Polygon", coordinates: a.rings.map(ring) } }));
  const tree = (t: Scene["trees"][number], gen: boolean): PreviewFeature => ({
    type: "Feature", properties: { height: t.height, z: Math.round(t.z * 10) / 10, ...(gen ? { gen: 1 } : {}) }, geometry: { type: "Point", coordinates: ll([[t.x, t.y]])[0] },
  });
  // generated woodland trees carry `gen` and are drawn in 3D only
  const trees: PreviewFeature[] = [...s.trees.map((t) => tree(t, false)), ...s.standTrees.map((t) => tree(t, true))];
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const bridges: PreviewBridge[] = s.bridges.map((br) => ({
    kind: br.kind, cls: br.cls, width: br.width, thickness: br.thickness,
    coords: br.pts.map(([x, y, z], i) => { const [lng, lat] = ll([[x, y]])[0]; return [lng, lat, r2(z), r2(br.ground[i]), r2(br.s[i])]; }),
    piers: br.piers.map((p) => { const [lng, lat] = ll([[p.x, p.y]])[0]; return [lng, lat, r2(p.s), r2(p.ground)]; }),
  }));
  const water = waterLevels.map((w) => ({ level: r2(w.level), rings: w.poly }));
  return { contours, buildings, solids, lines, areas, trees, bridges, water };
}


function context(title: string, settings: Settings): ExportContext {
  const s = ensureScene(settings);
  return { title, scene: s, proj: proj!, settings, heightAt: heightSampler(terrainGrid(), proj!), rhino: rhinoOnServer };
}

/** Rhino files are written on the server (rhino3dm needs eval, which the page's CSP forbids). */
async function rhinoOnServer(payload: Uint8Array): Promise<Uint8Array> {
  let res: Response;
  try {
    res = await fetch("/api/export/3dm", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: gzipSync(payload, { level: 6 }) as BodyInit, credentials: "same-origin" });
  } catch {
    throw new UserError("The Rhino file could not be made: the TOPOLUMA server did not respond. Check your connection and try again.");
  }
  if (res.status === 413) throw new ModelTooLargeError("too large");
  if (!res.ok) {
    const msg = await res.json().then((j: { error?: { message?: string } }) => j.error?.message).catch(() => null);
    throw new UserError(res.status === 429 ? (msg ?? "Too many Rhino files in a short time. Please wait a few minutes.") : `The Rhino file could not be made${msg ? `: ${msg}` : "."}`);
  }
  return gunzipSync(new Uint8Array(await res.arrayBuffer()));
}

const toOut = (f: ExportFile): FileOut => ({ name: f.name, mime: f.mime, data: f.data.buffer.slice(f.data.byteOffset, f.data.byteOffset + f.data.byteLength) as ArrayBuffer });

function sectionSpec(sec: Extract<EngineRequest, { type: "profile" }>["section"]) {
  const a = proj!.toLocal(sec.a[0], sec.a[1]), b = proj!.toLocal(sec.b[0], sec.b[1]);
  return { id: sec.id, name: sec.name, a, b, depth: sec.depth, side: sec.side, exaggeration: sec.exaggeration };
}

async function handle(req: EngineRequest, report: (f: number) => void): Promise<{ res: EngineResponse; transfer: Transferable[] }> {
  switch (req.type) {
    case "dem":
      return { res: await loadDem(req, report), transfer: [] };
    case "features":
      features = req.features; levelled = null; scene = null; sceneKey = "";
      return { res: { type: "features", count: features.length }, transfer: [] };
    case "cover":
      cover = req.cover; scene = null; sceneKey = "";
      return { res: { type: "cover", ok: !!cover }, transfer: [] };
    case "mvt": {
      const p = new Projector(req.area);
      const c = p.cornersLngLat();
      const xs = c.map((q) => q[0]), ys = c.map((q) => q[1]);
      let tj: { tiles?: string[] } = {};
      try {
        const r = await fetch(req.tileJson ?? "https://tiles.openfreemap.org/planet");
        if (r.ok) tj = await r.json() as { tiles?: string[] };
      } catch { /* handled below */ }
      const tmpl = tj.tiles?.[0];
      if (!tmpl) throw new UserError("The fallback map tiles are unavailable.");
      const tiles = mvtTiles([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
      if (tiles.length > 256) throw new UserError("The area is too large for the fallback map tiles.");
      const col = newCollector();
      let failed = 0;
      const queue = [...tiles];
      await Promise.all(Array.from({ length: Math.min(6, tiles.length) }, async () => {
        while (queue.length) {
          const t = queue.shift()!;
          try {
            const r = await fetch(tmpl.replace("{z}", String(MVT_ZOOM)).replace("{x}", String(t.x)).replace("{y}", String(t.y)));
            if (r.ok) decodeTile(col, await r.arrayBuffer(), t.x, t.y); else if (r.status !== 404 && r.status !== 204) failed++;
          } catch { failed++; }
        }
      }));
      if (failed > tiles.length / 2) throw new UserError("The fallback map tiles could not be loaded.");
      features = finishMvt(col); levelled = null; scene = null; sceneKey = "";
      return { res: { type: "mvt", count: features.length }, transfer: [] };
    }
    case "build": {
      const t0 = performance.now();
      const s = ensureScene(req.settings);
      const count = (k: string) => s.lines.filter((l) => l.kind === k).length;
      return {
        res: {
          type: "build",
          stats: {
            contours: s.contours.length, indexContours: s.contours.filter((c) => c.index).length,
            buildings: s.buildings.length, buildingsTagged: s.buildings.filter((b) => b.tagged).length,
            roads: count("road"), railways: count("railway"), waterways: count("waterway"),
            water: s.areas.filter((a) => a.kind === "water").length, vegetation: s.areas.filter((a) => a.kind === "vegetation").length,
            trees: s.trees.length, standTrees: s.standTrees.length, bridges: new Set(s.bridges.map((b) => b.id)).size, minZ: s.minZ, maxZ: s.maxZ, buildMs: Math.round(performance.now() - t0),
          },
          preview: preview(s, proj!, req.settings.buildings.levelHeight),
        },
        transfer: [],
      };
    }
    case "profile": {
      const s = ensureScene(req.settings);
      return { res: { type: "profile", profile: computeSection(sectionSpec(req.section), s, heightSampler(terrainGrid(), proj!)) }, transfer: [] };
    }
    case "export": {
      const ctx = context(req.title, req.settings);
      let files: ExportFile[];
      try { files = await exportScene(ctx, req.formats); } catch (e) { if (e instanceof LayoutError || e instanceof ExportUserError) throw new UserError(e.message); throw e; }
      // several files (several formats, or one that comes as a set like the Revit kit) go in one zip
      if (files.length > 1) {
        const all = [...files, readme(ctx, files)];
        files = [{ name: `${slug(req.title)}_topoluma.zip`, mime: "application/zip", data: zipFiles(all) }];
      }
      const out = files.map(toOut);
      return { res: { type: "export", files: out }, transfer: out.map((f) => f.data) };
    }
    case "exportSection": {
      const ctx = context(req.title, req.settings);
      const prof = computeSection(sectionSpec(req.section), ctx.scene, ctx.heightAt);
      const f = toOut(await exportSection(ctx, prof, req.format));
      return { res: { type: "exportSection", file: f }, transfer: [f.data] };
    }
    case "sunModel": {
      const s = ensureScene(req.settings);
      const { grid: _grid, ...geo } = buildSunGeometry(s, heightSampler(terrainGrid(), proj!), req.settings);
      void _grid;
      const drape = renderDrape(s, req.drape);
      const model = { ...geo, center: proj!.area.center, drape };
      const transfer: Transferable[] = [geo.terrain.z.buffer, geo.buildings.positions.buffer, geo.buildings.indices.buffer, geo.bridges.positions.buffer, geo.bridges.indices.buffer, geo.trees.buffer];
      if (drape) transfer.push(drape);
      return { res: { type: "sunModel", model }, transfer };
    }
    case "sunDrape": {
      const drape = renderDrape(ensureScene(req.settings), req.drape);
      return { res: { type: "sunDrape", drape }, transfer: drape ? [drape] : [] };
    }
    case "diagram": {
      const diagram = buildDiagram(ensureScene(req.settings), req.kind, req.options, heightSampler(terrainGrid(), proj!));
      const transfer: Transferable[] = [];
      for (const p of diagram.prims as DPrim[]) if (p.t === "dots") transfer.push(p.xy.buffer, p.color.buffer);
      return { res: { type: "diagram", diagram }, transfer };
    }
    case "parcel": {
      const s = ensureScene(req.settings), P = req.settings.parcel, lh = req.settings.buildings.levelHeight;
      const FOOTWAY = /^(footway|path|cycleway|bridleway|steps|pedestrian|track|corridor)$/;
      const analysis = analyzeParcel(req.ring, { setbacks: P.setbacks, kinds: P.kinds, rules: P.rules, levelHeight: lh }, {
        roads: s.lines.filter((l) => l.kind === "road" && !l.tunnel && !FOOTWAY.test(l.cls)).map((l) => ({ pts: l.pts, label: l.name || `${l.cls.replace(/_/g, " ")} road` })),
        buildings: s.buildings.filter((b) => !b.part).map((b) => ({ rings: b.rings, floors: b.levels ?? Math.max(1, Math.round((b.minHeight + b.height) / lh)), mapped: b.tagged })),
        heightAt: heightSampler(terrainGrid(), proj!),
      });
      return { res: { type: "parcel", analysis }, transfer: [] };
    }
    case "figures": {
      const figures = await siteFigures(ensureScene(req.settings), req.radius, req.square, req.settings.buildings.levelHeight);
      return { res: { type: "figures", figures }, transfer: [] };
    }
    case "sketchModel": {
      const s = ensureScene(req.settings);
      const geo = buildSketchGeometry(s, heightSampler(terrainGrid(), proj!), req.settings, req.radius, !!req.square);
      const drape = renderSketchDrape(s, req.radius);
      const model = { ...geo, center: proj!.area.center, drape };
      const transfer: Transferable[] = [geo.terrain.z.buffer, geo.buildings.positions.buffer, geo.buildings.indices.buffer, geo.bridges.positions.buffer, geo.bridges.indices.buffer, geo.trees.buffer];
      if (drape) transfer.push(drape);
      return { res: { type: "sketchModel", model }, transfer };
    }
    case "sample": {
      if (!grid) return { res: { type: "sample", heights: req.points.map(() => null) }, transfer: [] };
      const g = terrainGrid();
      return { res: { type: "sample", heights: req.points.map(([lng, lat]) => { const h = sampleLngLat(g, lng, lat); return Number.isFinite(h) ? h : null; }) }, transfer: [] };
    }
  }
}

self.onmessage = async (ev: MessageEvent<EngineEnvelope>) => {
  const { id, req } = ev.data;
  try {
    let last = -1;
    const report = (f: number) => { const v = Math.round(f * 100) / 100; if (v !== last) { last = v; self.postMessage({ id, progress: v } satisfies EngineReply); } };
    const { res, transfer } = await handle(req, report);
    self.postMessage({ id, ok: true, res } satisfies EngineReply, transfer);
  } catch (e) {
    const msg = e instanceof UserError ? e.message : "Processing failed: " + (e instanceof Error ? e.message : String(e));
    if (!(e instanceof UserError)) console.error(e);
    self.postMessage({ id, ok: false, error: msg } satisfies EngineReply);
  }
};
