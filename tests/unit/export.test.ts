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
import { DEFAULT_SETTINGS, EXPORT_FORMATS, type Settings } from "@/lib/settings";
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

// in the browser the fonts come from /fonts; here from the same files on disk
setFontLoader(async (f) => new Uint8Array(readFileSync(path.resolve("public/fonts", f))));

beforeAll(async () => {
  const grid = syntheticGrid();
  const scene = buildScene(AREA, grid, syntheticFeatures(), settings);
  const proj = new Projector(AREA);
  ctx = { title: "Tbilisi test site", scene, proj, settings, heightAt: heightSampler(grid, proj), now: new Date("2026-11-06T12:00:00Z") };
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
