import { strToU8, zipSync } from "fflate";
import { sampleTerrain, type TerrainGrid } from "../geo/mesh";
import type { Projector } from "../geo/projection";
import type { Scene } from "../geo/scene";
import type { SectionProfile } from "../geo/section";
import { sectionCsv } from "../geo/section";
import type { ExportFormat, Settings } from "../settings";
import { FORMAT_INFO } from "../settings";
import { sceneToGeoJson } from "./geojson";
import { buildIfc } from "./ifc";
import { buildModel, meshesToObj, meshesToStl } from "./model";
import { sceneToPdf } from "./pdf";
import { sceneToDxf2d, sceneToDxf3d } from "./plan-dxf";
import { sectionToDxf, sectionToPdf, sectionToSvg } from "./section-export";
import { ATTRIBUTION } from "./style";
import { sceneToSvg } from "./svg";
import { emptyMesh, type Mesh } from "../geo/mesh";
import { activeScenario, USE_LABEL } from "../massing/model";
import { exportVolumes, volumeMesh, type ExportVolume } from "../massing/geo";

export interface ExportFile { name: string; mime: string; data: Uint8Array }

export function slug(s: string): string {
  const t = s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return t || "topoluma";
}

const MIME: Record<string, string> = {
  dxf: "application/dxf", svg: "image/svg+xml", pdf: "application/pdf", stl: "model/stl", obj: "model/obj",
  ifc: "application/x-step", geojson: "application/geo+json", csv: "text/csv", txt: "text/plain", zip: "application/zip",
};

const TERRAIN_CAP: Partial<Record<ExportFormat, number>> = { stl: 300_000, obj: 300_000, ifc: 120_000, dxf3d: 40_000 };

export interface ExportContext {
  title: string;
  scene: Scene;
  proj: Projector;
  settings: Settings;
  heightAt: (x: number, y: number) => number;
  now?: Date;
}

export function crsLabel(ctx: ExportContext): string {
  return ctx.proj.describe(ctx.settings.output.crs);
}

function headerLines(ctx: ExportContext, what: string): string[] {
  const c = ctx.proj.area.center;
  return [
    `${ctx.title} — ${what}`,
    `Generated with TOPOLUMA on ${(ctx.now ?? new Date()).toISOString().slice(0, 10)}`,
    `Area centre ${c[1].toFixed(6)}, ${c[0].toFixed(6)}; ${Math.round(ctx.proj.area.width)} x ${Math.round(ctx.proj.area.height)} m`,
    `Coordinates: ${crsLabel(ctx)}`,
    `Elevations in metres above mean sea level${ctx.settings.terrain.exaggeration !== 1 ? `; terrain exaggerated ${ctx.settings.terrain.exaggeration}x` : ""}`,
    ATTRIBUTION,
  ];
}

/** Produce the requested plan/model files. Throws on invalid layouts (e.g. scale does not fit the sheet). */
export async function exportScene(ctx: ExportContext, formats: ExportFormat[]): Promise<ExportFile[]> {
  const { scene, proj, settings: s } = ctx;
  const base = slug(ctx.title);
  const toOut = proj.output(s.output.crs);
  const grids = new Map<number, TerrainGrid>();
  const terrainGrid = (cap: number) => {
    let g = grids.get(cap);
    if (!g) { g = sampleTerrain(scene.bounds, s.terrain.resolution, ctx.heightAt, cap); grids.set(cap, g); }
    return g;
  };
  const files: ExportFile[] = [];
  const put = (suffix: string, ext: string, data: string | Uint8Array) =>
    files.push({ name: `${base}${suffix}.${ext}`, mime: MIME[ext] ?? "application/octet-stream", data: typeof data === "string" ? strToU8(data) : data });
  const w = scene.bounds.maxX - scene.bounds.minX, h = scene.bounds.maxY - scene.bounds.minY;
  const sheet = { paper: s.output.paper, orientation: s.output.orientation, scale: s.output.scale, boundary: s.layers.boundary };
  // the proposed massing of the active scenario, on layers of its own in every model format
  const proposed = exportVolumes(s, proj, ctx.heightAt);
  const pitch = activeScenario(s.massing).assumptions.roofPitch;
  /** proposed volumes as one mesh: terrain exaggeration applies to the ground they stand on, not to them */
  const proposedMesh = (ex: number, sx = 0, sy = 0): Mesh => {
    const m = emptyMesh();
    for (const v of proposed) {
      const sink = v.base > 0 ? 0 : 1;
      volumeMesh(v.ring.map(([x, y]) => [x - sx, y - sy] as [number, number]), v.ground * ex + v.base - sink, v.height + sink, v.roof, pitch, m);
    }
    return m;
  };

  for (const f of formats) {
    const terrainOn = s.layers.terrain;
    if (f === "dxf2d") {
      put("_plan", "dxf", sceneToDxf2d(scene, { toOut, boundary: s.layers.boundary, comment: headerLines(ctx, "2D plan").join("\n"), massing: proposed.map((v) => v.ring) }));
    } else if (f === "dxf3d") {
      const g = terrainOn ? terrainGrid(TERRAIN_CAP.dxf3d!) : null;
      const m = buildModel(scene, g, { exaggeration: s.terrain.exaggeration, baseThickness: 0, solid: false, origin: "local-center", buildings: s.layers.buildings, terrain: terrainOn, trees: s.layers.trees || s.layers.woodTrees, maxTrees: 1500 });
      put("_3d", "dxf", sceneToDxf3d(scene, { terrain: m.terrain, buildings: m.buildings, trees: m.trees, bridges: m.bridges, massing: proposedMesh(s.terrain.exaggeration, m.originShift[0], m.originShift[1]), shift: m.originShift, exaggeration: s.terrain.exaggeration }, g, { toOut, boundary: s.layers.boundary, comment: headerLines(ctx, "3D model").join("\n") }));
    } else if (f === "svg") {
      const { svg } = sceneToSvg(scene, { ...sheet, titleBlock: false, title: ctx.title, crs: crsLabel(ctx) });
      put("_plan", "svg", svg);
    } else if (f === "pdf") {
      const c = proj.area.center;
      const details = [
        s.layers.contours ? `Contours every ${s.contours.interval} m, index every ${s.contours.interval * s.contours.indexEvery} m` : "",
        `Area ${Math.round(w)} x ${Math.round(h)} m; elevation ${Math.round(scene.minZ)}-${Math.round(scene.maxZ)} m`,
      ].filter(Boolean);
      const { bytes } = await sceneToPdf(scene, {
        ...sheet, titleBlock: true,
        meta: { title: ctx.title, subtitle: `${c[1].toFixed(5)}, ${c[0].toFixed(5)}`, crs: crsLabel(ctx), details, date: (ctx.now ?? new Date()).toISOString().slice(0, 10) },
      });
      put("_plan", "pdf", bytes);
    } else if (f === "stl" || f === "obj") {
      const solid = f === "stl";
      const g = terrainOn ? terrainGrid(TERRAIN_CAP[f]!) : null;
      const m = buildModel(scene, g, { exaggeration: s.terrain.exaggeration, baseThickness: s.terrain.baseThickness, solid, origin: "local-sw", buildings: s.layers.buildings, terrain: terrainOn, trees: s.layers.trees || s.layers.woodTrees });
      const pm = proposedMesh(s.terrain.exaggeration, m.originShift[0], m.originShift[1]);
      if (!m.terrain && !m.buildings.indices.length && !m.trees.indices.length && !m.bridges.indices.length && !pm.indices.length) throw new Error("Turn on terrain, buildings or trees to export a 3D model.");
      if (solid) {
        put("_model", "stl", meshesToStl([m.terrain, m.buildings, m.trees, m.bridges, pm].filter((x): x is NonNullable<typeof x> => !!x && x.indices.length > 0), { printWidthMm: s.output.printWidthMm, widthM: w, heightM: h, zFloor: m.minZ }));
      } else {
        put("_model", "obj", meshesToObj(
          [{ name: "terrain", mesh: m.terrain ?? { positions: [], indices: [] } }, { name: "buildings", mesh: m.buildings }, { name: "trees", mesh: m.trees }, { name: "bridges", mesh: m.bridges }, { name: "proposed_massing", mesh: pm }],
          { upAxis: s.output.upAxis, header: [...headerLines(ctx, "3D model"), `Local coordinates: origin at the south-west corner, ${s.output.upAxis.toUpperCase()} up, metres`] },
        ));
      }
    } else if (f === "ifc") {
      const g = terrainOn ? terrainGrid(TERRAIN_CAP.ifc!) : null;
      const m = buildModel(scene, g, { exaggeration: 1, baseThickness: 0, solid: false, origin: "local-sw", buildings: false, terrain: terrainOn, bridges: false });
      const sx = m.originShift[0], sy = m.originShift[1];
      const buildings = s.layers.buildings
        ? scene.solids.map((b) => ({ name: b.name, rings: b.rings.map((r) => r.map(([x, y]) => [x - sx, y - sy] as [number, number])), z0: b.base - (b.minHeight > 0 ? 0 : 1), z1: b.base + b.height }))
        : [];
      const mc = proj.utmMapConversion("local-sw");
      const c = proj.area.center;
      put("_site", "ifc", buildIfc({
        projectName: ctx.title, siteName: ctx.title, latitude: c[1], longitude: c[0], elevation: 0,
        terrain: m.terrain, buildings, bridges: ifcBridges(scene),
        proposed: proposed.map((v) => ({ name: `${v.name} (${USE_LABEL[v.use]}, ${v.floors} floor${v.floors === 1 ? "" : "s"})`, rings: [v.ring.map(([x, y]) => [x - sx, y - sy] as [number, number])], z0: v.ground + v.base, z1: v.ground + v.base + v.height })),
        crs: { epsg: proj.utm.epsg, name: proj.utm.name, zone: `${proj.utm.zone}${proj.utm.south ? "S" : "N"}` }, map: mc, timestamp: ctx.now,
      }));
    } else if (f === "geojson") {
      const gj = sceneToGeoJson(scene, proj, ctx.title);
      gj.features.push(...proposedGeoJson(proposed));
      put("_layers", "geojson", JSON.stringify(gj));
    }
  }
  return files;
}

/** Proposed volumes as GeoJSON features (WGS 84) with their use, floors and heights. */
function proposedGeoJson(vols: ExportVolume[]) {
  const r7 = (v: number) => Math.round(v * 1e7) / 1e7, r2 = (v: number) => Math.round(v * 100) / 100;
  return vols.map((v) => ({
    type: "Feature" as const,
    properties: { layer: "proposed_massing", name: v.name, use: v.use, floors: v.floors, ground_m: r2(v.ground), base_m: r2(v.base), height_m: r2(v.height), top_m: r2(v.ground + v.base + v.height) },
    geometry: { type: "Polygon" as const, coordinates: [[...v.ll, v.ll[0]].map(([a, b]) => [r7(a), r7(b)])] },
  }));
}

/** One closed mesh per bridge for IFC: true heights, origin at the south-west corner like the rest of the model. */
function ifcBridges(scene: ExportContext["scene"]) {
  return scene.bridges.map((br) => {
    const m = buildModel({ ...scene, bridges: [br] }, null, { exaggeration: 1, baseThickness: 0, solid: false, origin: "local-sw", buildings: false, terrain: false });
    return { name: br.name, mesh: m.bridges };
  }).filter((b) => b.mesh.indices.length);
}

export type SectionFormat = "dxf" | "svg" | "pdf" | "csv";

export async function exportSection(ctx: ExportContext, p: SectionProfile, format: SectionFormat): Promise<ExportFile> {
  const base = `${slug(ctx.title)}_section-${slug(p.name)}`;
  const s = ctx.settings;
  if (format === "dxf") return { name: `${base}.dxf`, mime: MIME.dxf, data: strToU8(sectionToDxf(p, headerLines(ctx, `section ${p.name}`).join("\n"))) };
  if (format === "svg") return { name: `${base}.svg`, mime: MIME.svg, data: strToU8(sectionToSvg(p, { paper: s.output.paper, scale: s.output.scale, title: ctx.title })) };
  if (format === "pdf") return { name: `${base}.pdf`, mime: MIME.pdf, data: await sectionToPdf(p, { paper: s.output.paper, scale: s.output.scale, title: ctx.title }) };
  const toOut = ctx.proj.output(s.output.crs);
  return { name: `${base}.csv`, mime: MIME.csv, data: strToU8(sectionCsv(p, toOut, (x, y) => ctx.proj.toLngLat(x, y))) };
}

export function readme(ctx: ExportContext, files: ExportFile[]): ExportFile {
  const s = ctx.settings;
  const lines = [
    ...headerLines(ctx, "export"),
    "",
    "Files:",
    ...files.map((f) => `  ${f.name}`),
    "",
    "Layers (CAD layer names): AREA_BOUNDARY, CONTOUR_MINOR, CONTOUR_INDEX, CONTOUR_LABELS, BUILDINGS, ROADS_MAJOR, ROADS_MINOR, PATHS,",
    "RAILWAYS, WATERWAYS, WATER, VEGETATION, TREES, TERRAIN, BUILDINGS_3D, TREES_3D, BRIDGES_3D,",
    "PROPOSED_MASSING and PROPOSED_MASSING_3D (the active massing scenario; \"proposed_massing\" in OBJ and GeoJSON, 'Proposed massing' objects in IFC).",
    "",
    "3D models (STL, OBJ, IFC) use local coordinates with the origin at the south-west corner of the area;",
    "the IFC file carries an IfcMapConversion to " + `${ctx.proj.utm.name} (EPSG:${ctx.proj.utm.epsg}).`,
    s.output.printWidthMm ? `STL is scaled for printing: longest side ${s.output.printWidthMm} mm, units millimetres.` : "STL units: metres.",
    "",
    "Accuracy: elevation comes from global and national elevation models (typically 30 m resolution outside",
    "countries with open lidar data). Building heights come from OpenStreetMap tags where present and from the",
    `defaults otherwise (${s.buildings.levelHeight} m per level, ${s.buildings.defaultHeight} m when untagged).`,
    "This data is for context and early design. It does not replace a site survey.",
    "",
    "Licences: map data © OpenStreetMap contributors, available under the Open Database Licence (ODbL),",
    "https://www.openstreetmap.org/copyright. Elevation: Mapterhorn https://mapterhorn.com/attribution (Copernicus GLO-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; national models as listed there), fallback Terrain Tiles https://registry.opendata.aws/terrain-tiles/",
  ];
  return { name: "README.txt", mime: MIME.txt, data: strToU8(lines.join("\n") + "\n") };
}

export function zipFiles(files: ExportFile[]): Uint8Array {
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) entries[f.name] = f.data;
  return zipSync(entries, { level: 6 });
}

export { FORMAT_INFO };
