import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import * as WebIFC from "web-ifc";
import { strFromU8, unzipSync } from "fflate";
import { Projector } from "@/lib/geo/projection";
import { buildScene, heightSampler } from "@/lib/geo/scene";
import { computeSection } from "@/lib/geo/section";
import { exportScene, exportSection, readme, zipFiles, type ExportContext, type ExportFile } from "@/lib/export";
import { DxfWriter, dxfText } from "@/lib/export/dxf";
import { ifcGuid, ifcReal, ifcString } from "@/lib/export/ifc";
import { layoutSheet, LayoutError } from "@/lib/export/drawing";
import { setFontLoader } from "@/lib/export/fonts";
import { sceneToPdf } from "@/lib/export/pdf";
import { DEFAULT_SETTINGS, EXPORT_FORMATS, FORMAT_GROUPS, type Settings } from "@/lib/settings";
import rhino3dm from "rhino3dm";
import { decodePayload, PayloadArrays, PayloadError } from "@/lib/export/rhino-payload";
import { writeSite3dm } from "@/lib/export/rhino-write";
import { ModelTooLargeError, siteRhinoPayload } from "@/lib/export/rhino-site";
import { meshesToGlb } from "@/lib/export/gltf";
import { rowMapper } from "@/lib/export/dem";
import { AREA, syntheticFeatures, syntheticGrid } from "./helpers";

const DIR = path.join(tmpdir(), "terraslice-exports");

/** The independent-reader checks need Python with ezdxf + trimesh and poppler's pdfinfo/pdftotext. */
function hasValidator() {
  try {
    execFileSync("python3", ["-c", "import ezdxf, trimesh"], { stdio: "ignore" });
    execFileSync("pdfinfo", ["-v"], { stdio: "ignore" });
    return true;
  } catch {
    if (process.env.CI) throw new Error("Install python3 with ezdxf and trimesh, and poppler-utils, to run the export validation");
    console.warn("[export.test] python3+ezdxf+trimesh or poppler-utils missing: skipping independent-reader checks");
    return false;
  }
}
const VALIDATE = hasValidator();
const settings: Settings = {
  ...DEFAULT_SETTINGS,
  layers: { ...DEFAULT_SETTINGS.layers, trees: true },
  terrain: { ...DEFAULT_SETTINGS.terrain, resolution: 10 },
  output: { ...DEFAULT_SETTINGS.output, crs: "utm", paper: "A3", scale: null },
};

let files: ExportFile[] = [];
let report: Record<string, Record<string, unknown>> = {};
let ctx: ExportContext;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let rh: any;
const rhinoCalls: number[] = [];

// in the browser the fonts come from /fonts; here from the same files on disk
setFontLoader(async (f) => new Uint8Array(readFileSync(path.resolve("public/fonts", f))));

beforeAll(async () => {
  const grid = syntheticGrid();
  const scene = buildScene(AREA, grid, syntheticFeatures(), settings);
  const proj = new Projector(AREA);
  rh = await rhino3dm();
  // the server route in-process: payload in, .3dm out
  const rhino = async (payload: Uint8Array) => { rhinoCalls.push(payload.length); return writeSite3dm(rh, decodePayload(payload)); };
  ctx = { title: "Tbilisi test site", scene, proj, settings, heightAt: heightSampler(grid, proj), now: new Date("2026-11-06T12:00:00Z"), rhino };
  files = await exportScene(ctx, [...EXPORT_FORMATS]);
  const sec = computeSection({ id: "s", name: "A", a: [-300, 0], b: [300, 0], depth: 200, side: "left", exaggeration: 2 }, scene, ctx.heightAt);
  for (const f of ["dxf", "svg", "pdf", "csv"] as const) files.push(await exportSection(ctx, sec, f));
  rmSync(DIR, { recursive: true, force: true });
  mkdirSync(DIR, { recursive: true });
  for (const f of files) writeFileSync(path.join(DIR, f.name), f.data);
  if (VALIDATE) report = JSON.parse(execFileSync("python3", [path.resolve("tests/validate_exports.py"), DIR], { encoding: "utf8", maxBuffer: 1 << 26 }));
}, 180_000);

function get<T>(suffix: string): T {
  const k = Object.keys(report).find((n) => n.endsWith(suffix));
  if (!k) throw new Error(`no file ${suffix}`);
  return report[k] as unknown as T;
}

describe.skipIf(!VALIDATE)("exports validated by independent readers", () => {
  it("writes every format", () => {
    expect(files.map((f) => f.name)).toEqual([
      "tbilisi-test-site_plan.dxf", "tbilisi-test-site_3d.dxf", "tbilisi-test-site_plan.svg", "tbilisi-test-site_plan.pdf",
      "tbilisi-test-site_model.stl", "tbilisi-test-site_model.obj", "tbilisi-test-site_site.ifc", "tbilisi-test-site_layers.geojson",
      "tbilisi-test-site_site.3dm", "tbilisi-test-site_revit-toposolid.csv", "tbilisi-test-site_revit-instructions.txt",
      "tbilisi-test-site_model.dae", "tbilisi-test-site_model.glb", "tbilisi-test-site_terrain.xml", "tbilisi-test-site_google-earth.kml",
      "tbilisi-test-site_dem.asc", "tbilisi-test-site_dem.prj", "tbilisi-test-site_points.xyz",
      "tbilisi-test-site_section-a.dxf", "tbilisi-test-site_section-a.svg", "tbilisi-test-site_section-a.pdf", "tbilisi-test-site_section-a.csv",
    ]);
    for (const [name, r] of Object.entries(report)) expect(r.ok, `${name}: ${JSON.stringify(r)}`).toBe(true);
  });
  it("2D DXF opens cleanly with all layers", () => {
    const r = get<{ errors: number; layers: string[]; entities: Record<string, number> }>("_plan.dxf");
    expect(r.errors).toBe(0);
    for (const l of ["CONTOUR_MINOR", "CONTOUR_INDEX", "CONTOUR_LABELS", "BUILDINGS", "ROADS_MAJOR", "PATHS", "RAILWAYS", "WATERWAYS", "WATER", "VEGETATION", "TREES", "AREA_BOUNDARY"])
      expect(r.layers).toContain(l);
    expect(r.entities.POLYLINE).toBeGreaterThan(30);
    expect(r.entities.TEXT).toBeGreaterThan(0);
    expect(r.entities.CIRCLE).toBe(2);
  });
  it("3D DXF has terrain and building faces", () => {
    const r = get<{ errors: number; entities: Record<string, number>; layers: string[] }>("_3d.dxf");
    expect(r.errors).toBe(0);
    expect(r.entities["3DFACE"]).toBeGreaterThan(1000);
    expect(r.layers).toContain("TERRAIN");
    expect(r.layers).toContain("BUILDINGS_3D");
  });
  it("STL is a watertight, outward-facing solid at print scale", () => {
    const r = get<{ watertight: boolean; winding: boolean; volume_positive: boolean; extents: number[] }>(".stl");
    // terrain + 3 buildings are separate closed shells, each watertight
    expect(r.watertight).toBe(true);
    expect(r.winding).toBe(true);
    expect(r.volume_positive).toBe(true);
    expect(Math.max(r.extents[0], r.extents[1])).toBeCloseTo(200, 0);
  });
  it("OBJ has terrain, buildings and trees objects", () => {
    const r = get<{ faces: number; objects: string[] }>(".obj");
    expect(r.objects).toEqual(["terrain", "buildings", "trees"]);
    expect(r.faces).toBeGreaterThan(1000);
  });
  it("SVG is well-formed with layers", () => {
    const r = get<{ groups: string[] }>("_plan.svg");
    expect(r.groups).toContain("CONTOUR_INDEX");
    expect(r.groups).toContain("BUILDINGS");
  });
  it("PDF is a one-page A3 sheet with a title block", () => {
    const r = get<{ pages: string[]; size: string[]; text_sample: string }>("_plan.pdf");
    expect(r.pages[0]).toMatch(/1$/);
    expect(r.size[0]).toMatch(/1190\.\d+ x 841\.\d+/);
    expect(r.text_sample).toContain("Tbilisi test site");
    expect(r.text_sample).toContain("Scale 1:");
  });
  it("PDF text in Georgian and Cyrillic is real, selectable text in embedded Noto fonts", async () => {
    const { bytes } = await sceneToPdf(ctx.scene, { paper: "A3", orientation: "auto", scale: null, titleBlock: true, boundary: true, meta: { title: "ვაკის პარკი — Vake парк", subtitle: "თბილისი, საქართველო", crs: "UTM 38N", details: [], date: "2026-11-09" } });
    const f = path.join(DIR, "unicode.pdf");
    writeFileSync(f, bytes);
    const text = execFileSync("pdftotext", [f, "-"], { encoding: "utf8" });
    expect(text).toContain("ვაკის პარკი");
    expect(text).toContain("Vake парк");
    expect(text).toContain("თბილისი, საქართველო");
    const fonts = execFileSync("pdffonts", [f], { encoding: "utf8" });
    expect(fonts).toMatch(/NotoSans-Regular/);
    expect(fonts).toMatch(/NotoSansGeorgian/);
    // every font is embedded (the "emb" column) with a Unicode map, and only the glyphs used are kept
    for (const line of fonts.split("\n").slice(2).filter(Boolean)) expect(line).toMatch(/\byes\s+(yes|no)\s+yes\s+\d+\s+\d+\s*$/);
    expect(bytes.length).toBeLessThan(600_000);
  });
  it("GeoJSON contains every layer", () => {
    const r = get<{ layers: Record<string, number> }>(".geojson");
    for (const l of ["boundary", "contour", "contour_index", "building", "road", "railway", "waterway", "water", "vegetation", "tree"]) expect(r.layers[l]).toBeGreaterThan(0);
  });
  it("Rhino 3DM opens in McNeel's Python rhino3dm with layers, solid buildings, tree blocks and georeferencing", () => {
    const r = get<{ archive_version: number; units: string; earth: number[]; layers: string[]; objects: Record<string, number>; extrusions: number; solid_extrusions: number; profiles: number[]; blocks: string[]; strings: number; string_keys: string[] }>(".3dm");
    expect(r.archive_version).toBe(70);
    expect(r.units).toMatch(/Meters/);
    const sw = ctx.proj.toLngLat(ctx.scene.bounds.minX, ctx.scene.bounds.minY);
    expect(r.earth[0]).toBeCloseTo(sw[1], 5);
    expect(r.earth[1]).toBeCloseTo(sw[0], 5);
    for (const l of ["Terrain", "Contours", "Contours::Index", "Contours::Minor", "Buildings", "Trees", "Area boundary"]) expect(r.layers).toContain(l);
    expect(r.objects["Terrain:Mesh"]).toBe(1);
    expect(r.objects["Contours::Index:NurbsCurve"]).toBeGreaterThan(0);
    expect(r.extrusions).toBe(3);
    expect(r.solid_extrusions).toBe(3);
    // the courtyard building keeps its hole as an inner profile
    expect(r.profiles).toEqual([1, 1, 2]);
    expect(r.blocks).toEqual(["TOPOLUMA tree"]);
    expect(r.objects["Trees:InstanceReference"]).toBeGreaterThan(0);
    expect(r.string_keys).toEqual(expect.arrayContaining(["TOPOLUMA.origin", "TOPOLUMA.utm", "TOPOLUMA.attribution"]));
  });
  it("Revit kit: x,y,z points within Revit's limit, from the south-west corner, with instructions", () => {
    const r = get<{ rows: number; min: number[]; max: number[] }>("revit-toposolid.csv");
    expect(r.rows).toBeGreaterThan(1000);
    expect(r.rows).toBeLessThanOrEqual(10_000);
    expect(r.min[0]).toBe(0);
    expect(r.min[1]).toBe(0);
    expect(r.max[0]).toBeCloseTo(ctx.scene.bounds.maxX - ctx.scene.bounds.minX, 0);
    expect(r.min[2]).toBeGreaterThan(300);
    const t = get<{ text_sample: string }>("revit-instructions.txt").text_sample;
    expect(t).toContain("Toposolid");
    expect(t).toContain("Link IFC");
    expect(t).toContain("tbilisi-test-site_site.3dm");
    expect(t).toContain(`EPSG:${ctx.proj.utm.epsg}`);
  });
  it("glTF GLB and COLLADA DAE load in trimesh with named parts", () => {
    const g = get<{ meshes: string[]; generator: string; faces: number; bounds: number[][] }>(".glb");
    expect(g.meshes).toEqual(["terrain", "buildings", "trees"]);
    expect(g.generator).toBe("TOPOLUMA");
    expect(g.faces).toBeGreaterThan(1000);
    // Y up: elevation (hundreds of metres) is the Y range, north is −Z
    expect(g.bounds[0][1]).toBeGreaterThan(300);
    expect(g.bounds[1][2]).toBeLessThanOrEqual(0.01);
    const d = get<{ geometries: string[]; up_axis: string; unit_meter: number; triangles: number; faces: number }>(".dae");
    expect(d.geometries).toEqual(["terrain", "buildings", "trees"]);
    expect(d.up_axis).toBe("Z_UP");
    expect(d.unit_meter).toBe(1);
    expect(d.faces).toBe(d.triangles);
  });
  it("LandXML is a consistent TIN in UTM", () => {
    const r = get<{ points: number; faces: number; first_point_NEZ: number[]; epsg: string }>(".xml");
    expect(r.epsg).toBe(String(ctx.proj.utm.epsg));
    expect(r.faces).toBeGreaterThan(r.points);
    const [n, e] = r.first_point_NEZ;
    const [ue, un] = ctx.proj.output("utm")(ctx.scene.bounds.minX, ctx.scene.bounds.minY);
    expect(e).toBeCloseTo(ue, 1);
    expect(n).toBeCloseTo(un, 1);
  });
  it("KML has the boundary, contours and extruded buildings", () => {
    const r = get<{ placemarks: number; polygons: number; folders: string[] }>(".kml");
    expect(r.polygons).toBe(3);
    expect(r.folders.some((f) => f.startsWith("Contours"))).toBe(true);
    expect(r.folders).toContain("Buildings");
  });
  it("DEM grid matches its header, is georeferenced in UTM and covers the area", () => {
    const r = get<{ header: Record<string, number>; valid_fraction: number; z_range: number[] }>(".asc");
    expect(r.header.cellsize).toBe(10);
    expect(r.valid_fraction).toBeGreaterThan(0.85);
    expect(r.z_range[0]).toBeGreaterThan(300);
    const [ue, un] = ctx.proj.output("utm")(ctx.scene.bounds.minX, ctx.scene.bounds.minY);
    expect(Math.abs(r.header.xllcorner - ue)).toBeLessThan(30);
    expect(Math.abs(r.header.yllcorner - un)).toBeLessThan(30);
    expect(get<{ name: string }>(".prj").name).toBe(`WGS_1984_UTM_Zone_${ctx.proj.utm.zone}N`);
  });
  it("XYZ points are in the chosen output coordinates", () => {
    const r = get<{ points: number; min: number[] }>(".xyz");
    const [ue, un] = ctx.proj.output("utm")(ctx.scene.bounds.minX, ctx.scene.bounds.minY);
    expect(r.points).toBeGreaterThan(1000);
    expect(Math.abs(r.min[0] - ue)).toBeLessThan(5);
    expect(Math.abs(r.min[1] - un)).toBeLessThan(5);
  });
  it("section files are valid", () => {
    expect(get<{ errors: number }>("section-a.dxf").errors).toBe(0);
    expect(get<{ rows: number }>("section-a.csv").rows).toBeGreaterThan(100);
    expect(get<{ text_sample: string }>("section-a.pdf").text_sample).toContain("Section A-A'");
  });
});

describe("exports parsed in-process", () => {
  it("IFC parses in web-ifc with site, terrain, buildings and georeferencing", async () => {
    const api = new WebIFC.IfcAPI();
    await api.Init();
    const data = files.find((f) => f.name.endsWith(".ifc"))!.data;
    const id = api.OpenModel(data);
    expect(api.GetLineIDsWithType(id, WebIFC.IFCSITE).size()).toBe(1);
    expect(api.GetLineIDsWithType(id, WebIFC.IFCGEOGRAPHICELEMENT).size()).toBe(1);
    expect(api.GetLineIDsWithType(id, WebIFC.IFCBUILDINGELEMENTPROXY).size()).toBe(3);
    expect(api.GetLineIDsWithType(id, WebIFC.IFCMAPCONVERSION).size()).toBe(1);
    let meshes = 0;
    api.StreamAllMeshes(id, (m) => { meshes += m.geometries.size(); });
    expect(meshes).toBe(4);
    api.CloseModel(id);
  });
  it("zips files with a README", () => {
    const z = zipFiles([...files.slice(0, 2), readme(ctx, files.slice(0, 2))]);
    const un = unzipSync(z);
    expect(Object.keys(un)).toContain("README.txt");
    expect(strFromU8(un["README.txt"])).toContain("OpenStreetMap");
  });
});

describe("new formats in-process", () => {
  it("lists every format in exactly one group", () => {
    const all = FORMAT_GROUPS.flatMap((g) => g.formats);
    expect([...all].sort()).toEqual([...EXPORT_FORMATS].sort());
    expect(new Set(all).size).toBe(all.length);
  });
  it("the Revit kit brings its own IFC when IFC is not chosen", async () => {
    const out = await exportScene(ctx, ["revit"]);
    expect(out.map((f) => f.name)).toEqual(["tbilisi-test-site_revit-toposolid.csv", "tbilisi-test-site_site.ifc", "tbilisi-test-site_revit-instructions.txt"]);
    expect(strFromU8(out[2].data)).not.toContain(".3dm");
  });
  it("asks the server again with less detail when the Rhino file would be too large", async () => {
    const sizes: number[] = [];
    let n = 0;
    const out = await exportScene({ ...ctx, rhino: async (p) => { sizes.push(p.length); if (n++ < 2) throw new ModelTooLargeError("too large"); return writeSite3dm(rh, decodePayload(p)); } }, ["rhino"]);
    expect(out[0].name).toBe("tbilisi-test-site_site.3dm");
    expect(sizes).toHaveLength(3);
    expect(sizes[2]).toBeLessThanOrEqual(sizes[0]);
    await expect(exportScene({ ...ctx, rhino: async () => { throw new ModelTooLargeError("x"); } }, ["rhino"])).rejects.toThrow(/too detailed/);
    await expect(exportScene({ ...ctx, rhino: undefined }, ["rhino"])).rejects.toThrow(/server/);
  });
  it("the Rhino payload stays small, thins with less detail and survives a round trip", () => {
    const fine = { ...settings, terrain: { ...settings.terrain, resolution: 1 } };
    const inp = { title: ctx.title, scene: ctx.scene, proj: ctx.proj, settings: fine, heightAt: ctx.heightAt, proposed: [] };
    const full = siteRhinoPayload(inp), half = siteRhinoPayload(inp, 0.5);
    expect(full.length).toBeLessThan(2_000_000);
    expect(half.length).toBeLessThan(full.length * 0.75);
    const p = siteRhinoPayload({ ...inp, settings });
    const d = decodePayload(p);
    expect(d.header.groups.map((g) => g.layer)).toEqual(expect.arrayContaining(["Terrain", "Contours::Index", "Buildings", "Trees"]));
    const grid = d.header.groups.find((g) => g.kind === "grid")!;
    if (grid.kind === "grid") expect(d.f32(grid.z).length).toBe(grid.nx * grid.ny);
  });
  it("rejects damaged or hostile Rhino payloads", () => {
    expect(() => decodePayload(new Uint8Array(4))).toThrow(PayloadError);
    expect(() => decodePayload(new Uint8Array(64))).toThrow(PayloadError);
    const a = new PayloadArrays();
    const z = a.add("f32", [1, 2, 3]);
    // a grid that claims more nodes than it carries
    const bad = a.encode({ v: 1, title: "x", strings: {}, earth: { lat: 0, lng: 0, name: "", description: "" }, groups: [{ kind: "grid", layer: "T", color: "#000000", name: "t", nx: 100, ny: 100, x0: 0, y0: 0, dx: 1, dy: 1, z }] });
    expect(() => writeSite3dm(rh, decodePayload(bad))).toThrow(PayloadError);
    // a reference past the end of the data
    const b = new PayloadArrays();
    const far = { t: "f32" as const, o: 4096, n: 4 };
    const beyond = b.encode({ v: 1, title: "x", strings: {}, earth: { lat: 0, lng: 0, name: "", description: "" }, groups: [{ kind: "grid", layer: "T", color: "#000000", name: "t", nx: 2, ny: 2, x0: 0, y0: 0, dx: 1, dy: 1, z: far }] });
    expect(() => writeSite3dm(rh, decodePayload(beyond))).toThrow(PayloadError);
    // triangle indices outside the mesh
    const c = new PayloadArrays();
    const evil = c.encode({ v: 1, title: "x", strings: {}, earth: { lat: 0, lng: 0, name: "", description: "" }, groups: [{ kind: "mesh", layer: "M", color: "#000000", names: ["m"], counts: c.add("u32", [3, 1]), pos: c.add("f32", [0, 0, 0, 1, 0, 0, 0, 1, 0]), idx: c.add("u32", [0, 1, 99]) }] });
    expect(() => writeSite3dm(rh, decodePayload(evil))).toThrow(PayloadError);
  });
  it("writes an empty GLB that is still a valid container", () => {
    const g = meshesToGlb([], { generator: "t" });
    const dv = new DataView(g.buffer);
    expect(dv.getUint32(0, true)).toBe(0x46546c67);
    expect(dv.getUint32(8, true)).toBe(g.length);
    expect(g.length % 4).toBe(0);
  });
  it("maps grid rows to projected coordinates within a millimetre", () => {
    const f = ctx.proj.output("utm");
    const at = rowMapper(f, -500, 120, 500, 120);
    for (const t of [0, 0.25, 0.5, 0.9]) {
      const exact = f(-500 + 1000 * t, 120), approx = at(t);
      expect(Math.hypot(exact[0] - approx[0], exact[1] - approx[1])).toBeLessThan(0.001);
    }
  });
});

describe("writers", () => {
  it("escapes text for DXF and IFC", () => {
    expect(dxfText("Ünal ქ")).toBe("\\U+00DCnal \\U+10E5");
    expect(ifcString("O'Hara ✓")).toBe("'O''Hara \\X2\\2713\\X0\\'");
    expect(ifcReal(1)).toBe("1.");
    expect(ifcReal(0.0000001)).toBe("0.");
    expect(ifcReal(1.5e-5)).toBe("0.000015");
    expect(ifcGuid(() => 0.5)).toMatch(/^[0-9A-Za-z_$]{22}$/);
  });
  it("rejects scales that do not fit the sheet", () => {
    expect(() => layoutSheet(800, 600, { paper: "A4", orientation: "auto", scale: 500, titleBlock: true })).toThrow(LayoutError);
    expect(layoutSheet(800, 600, { paper: "A3", orientation: "auto", scale: null, titleBlock: true }).scale).toBe(5000);
  });
  it("writes a minimal DXF that ends with EOF", () => {
    const w = new DxfWriter();
    w.polyline(w.layer("a b", 1), [[0, 0], [1, 1]], false);
    const s = w.toString("hello");
    expect(s).toContain("A_B");
    expect(s.trimEnd().endsWith("EOF")).toBe(true);
  });
});
