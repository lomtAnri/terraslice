import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { setFontLoader } from "@/lib/export/fonts";
import { DEFAULT_PLAN, makeElement, normalizePlan, type Plan } from "@/lib/plan/model";
import { maxRasterDpi, mmPerMetre, papersThatFit, presetOf, sheetGeometry } from "@/lib/plan/sheet";
import { applyOmit, chromeLayer, drawingLayers, toPdf, toSvg, type VDoc } from "@/components/studio/plan/vector";
import type { UnderlayGroup } from "@/components/studio/plan/render";

setFontLoader(async (f) => new Uint8Array(readFileSync(path.resolve("public/fonts", f))));
const DIR = path.join(tmpdir(), "terraslice-plan-sheet");
mkdirSync(DIR, { recursive: true });

const has = (cmd: string) => { try { execFileSync(cmd, ["-v"], { stdio: "ignore" }); return true; } catch { return false; } };
const POPPLER = has("pdfinfo");

describe("sheet geometry", () => {
  it("draws at a true scale: 1 m is 5 mm at 1:200 and 2 mm at 1:500", () => {
    expect(mmPerMetre(200)).toBe(5);
    expect(mmPerMetre(500)).toBe(2);
    const g = sheetGeometry({ paper: "A3", orientation: "landscape", scale: 200 }, [0, 0, 40, 20]);
    expect([g.W, g.H]).toEqual([420, 297]);
    // 40 m × 20 m with 8 % room around it → 43.2 × 21.6 m → 216 × 108 mm at 1:200
    expect(g.drawing[0]).toBeCloseTo(216, 6);
    expect(g.drawing[1]).toBeCloseTo(108, 6);
    expect(g.fits).toBe(true);
    expect(g.center).toEqual([20, 10]);
  });

  it("fits the drawing at the finest listed scale, and never changes a chosen scale", () => {
    const content: [number, number, number, number] = [0, 0, 200, 120];
    const fit = sheetGeometry({ paper: "A3", orientation: "landscape", scale: null }, content);
    expect(fit.scale).toBe(fit.fitScale);
    expect(fit.fits).toBe(true);
    expect(fit.scale).toBe(1000);
    const chosen = sheetGeometry({ paper: "A3", orientation: "landscape", scale: 200 }, content);
    expect(chosen.scale).toBe(200);
    expect(chosen.fits).toBe(false);
    expect(chosen.fitScale).toBe(1000);
    // 216 × 130 m at 1:500 is 432 × 259 mm: too big for A3, fine from A2 up
    expect(papersThatFit({ paper: "A3", orientation: "landscape", scale: 500 }, content)).toEqual(["A2", "A1", "A0"]);
  });

  it("chooses the orientation from the drawing when set to auto", () => {
    expect(sheetGeometry({ paper: "A4", orientation: "auto", scale: null }, [0, 0, 10, 50]).landscape).toBe(false);
    expect(sheetGeometry({ paper: "A4", orientation: "auto", scale: null }, [0, 0, 50, 10]).landscape).toBe(true);
  });

  it("knows how much resolution a canvas can hold, and names the presets", () => {
    expect(maxRasterDpi(420, 297)).toBeGreaterThanOrEqual(300);
    expect(maxRasterDpi(1189, 841)).toBeLessThan(300);
    expect(presetOf(300)).toBe("high");
    expect(presetOf(200)).toBe("custom");
  });

  it("keeps old saved sheets and fills in the new settings", () => {
    const p = normalizePlan({ ...DEFAULT_PLAN, sheet: { paper: "A2", orientation: "portrait", scale: 250, dpi: 200, format: "png" } });
    expect(p.sheet).toEqual({ ...DEFAULT_PLAN.sheet, paper: "A2", orientation: "portrait", scale: 250, dpi: 200, format: "png" });
    expect(normalizePlan({ ...DEFAULT_PLAN, sheet: { ...DEFAULT_PLAN.sheet, paper: "A0", dpi: 600, format: "svg" } }).sheet.paper).toBe("A0");
  });
});

function testPlan(): Plan {
  const L = DEFAULT_PLAN.layers;
  const building = L.find((l) => l.id === "buildings")!, notes = L.find((l) => l.id === "notes")!, land = L.find((l) => l.id === "landscape")!;
  const rect = makeElement("rect", building, [[0, 0], [20, 0], [20, 12], [0, 12]], { stroke: "#1f2328", width: 0.5 });
  const label = makeElement("text", notes, [[2, 5]], { text: "Block A — ბლოკი ა", size: 1.5, angle: 0, fill: "#1f2328" });
  const tree = makeElement("tree", land, [[30, 6]], { r: 3, tree: "broadleaf" });
  return { ...DEFAULT_PLAN, elements: [rect, label, tree], sheet: { ...DEFAULT_PLAN.sheet, paper: "A3", orientation: "landscape", scale: 200 } };
}
const groups: UnderlayGroup[] = [
  { key: "buildings", rings: [[[-30, -10], [-20, -10], [-20, 0], [-30, 0]]], closed: true, fill: "#dcdee1", stroke: "#a9adb3", px: 0.8 },
  { key: "contours", rings: [[[-40, -20], [40, 20]]], closed: false, stroke: "#dcc6ae", px: 0.7 },
  { key: "parcel", rings: [[[-5, -5], [25, -5], [25, 17], [-5, 17]]], closed: true, stroke: "#e5532a", px: 2 },
];

function sheetDoc(plan: Plan, gs = groups): VDoc {
  const g = sheetGeometry(plan.sheet, [0, 0, 33, 12]);
  return { W: g.W, H: g.H, title: "Vake test - site plan", background: "#ffffff", layers: [...drawingLayers(g, plan, gs, []), chromeLayer(g, { title: "ვაკე Vake test", site: "Tbilisi", crs: "Metres from 41.70000° N, 44.80000° E (WGS 84), north up", number: "A-101", date: "2026-11-09", osm: true, vector: true })] };
}

describe("embedded fonts", () => {
  it("use the short glyph index, which PDF subsetting needs to keep every glyph", () => {
    for (const f of ["NotoSans-Regular.ttf", "NotoSans-Bold.ttf", "NotoSansGeorgian-Regular.ttf", "NotoSansGeorgian-Bold.ttf"]) {
      const b = readFileSync(path.resolve("public/fonts", f));
      const n = b.readUInt16BE(4);
      let head = -1;
      for (let i = 0; i < n; i++) if (b.toString("latin1", 12 + i * 16, 16 + i * 16) === "head") head = b.readUInt32BE(12 + i * 16 + 8);
      expect(head, f).toBeGreaterThan(0);
      expect(b.readInt16BE(head + 50), `${f} indexToLocFormat`).toBe(0);
    }
  });

  it.skipIf(!POPPLER)("render every letter after subsetting (same ink as the full font)", async () => {
    const { PDFDocument, rgb } = await import("pdf-lib");
    const fontkit = (await import("@pdf-lib/fontkit")).default;
    const ink = async (subset: boolean, file: string, text: string) => {
      const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
      const font = await doc.embedFont(readFileSync(path.resolve("public/fonts", file)), { subset });
      doc.addPage([420, 60]).drawText(text, { x: 10, y: 20, size: 24, font, color: rgb(0, 0, 0) });
      const f = path.join(DIR, `ink-${subset}.pdf`);
      writeFileSync(f, await doc.save());
      execFileSync("pdftoppm", ["-r", "30", "-gray", "-singlefile", f, path.join(DIR, `ink-${subset}`)]);
      // the header is the same for both renderings, so dark bytes compare the ink
      return [...readFileSync(path.join(DIR, `ink-${subset}.pgm`))].filter((v) => v < 128).length;
    };
    for (const [file, text] of [["NotoSans-Regular.ttf", "Block A Vake test ваке"], ["NotoSans-Bold.ttf", "Site plan 1:200"], ["NotoSansGeorgian-Regular.ttf", "ვაკის პარკი Vake"]] as const) {
      expect(await ink(true, file, text), file).toBe(await ink(false, file, text));
    }
  });
});

describe("vector plan sheet", () => {
  it("writes the 20 m rectangle 100 mm wide at 1:200, with true line weights, in named SVG layers", () => {
    const svg = toSvg(sheetDoc(testPlan()));
    writeFileSync(path.join(DIR, "plan.svg"), svg);
    expect(svg).toMatch(/width="420mm" height="297mm" viewBox="0 0 420 297"/);
    for (const name of ["Proposed buildings", "Landscape", "Text and dimensions", "Surroundings: Buildings", "Surroundings: Contours", "Surroundings: Parcel", "Sheet"]) expect(svg).toContain(`inkscape:label="${name}"`);
    const layer = svg.slice(svg.indexOf('inkscape:label="Proposed buildings"'));
    const d = /<path d="([^"]+)"[^>]*stroke-width="0.5"/.exec(layer)![1];
    const xs = [...d.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map((m) => Number(m[1]));
    const ys = [...d.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map((m) => Number(m[2]));
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(100, 3);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(60, 3);
    expect(svg).toContain("Block A — ბლოკი ა");
    expect(svg).toContain("Drawing A-101");
    // well-formed XML
    if (has("python3")) execFileSync("python3", ["-c", "import sys, xml.dom.minidom as m; m.parse(sys.argv[1])", path.join(DIR, "plan.svg")]);
  });

  it.skipIf(!POPPLER)("writes a vector PDF: the right page size, no images, selectable text in every script", async () => {
    const bytes = await toPdf(sheetDoc(testPlan()));
    const f = path.join(DIR, "plan.pdf");
    writeFileSync(f, bytes);
    const info = execFileSync("pdfinfo", [f], { encoding: "utf8" });
    expect(info).toMatch(/Page size:\s+1190\.55 x 841\.89 pts/);
    expect(execFileSync("pdfimages", ["-list", f], { encoding: "utf8" }).trim().split("\n").length).toBe(2); // header lines only
    const text = execFileSync("pdftotext", [f, "-"], { encoding: "utf8" });
    for (const t of ["ვაკე Vake test", "Block A — ბლოკი ა", "Scale 1:200 at A3", "Drawing A-101", "41.70000° N"]) expect(text).toContain(t);
  });

  it("leaves off what is unticked", () => {
    const plan = { ...testPlan(), sheet: { ...testPlan().sheet, omit: ["u:contours", "l:landscape"] } };
    const f = applyOmit(plan.sheet, plan, groups, [], null, { parcel: null, buildable: [], files: [] });
    expect(f.groups.map((x) => x.key)).toEqual(["buildings", "parcel"]);
    expect(f.plan.layers.find((l) => l.id === "landscape")!.visible).toBe(false);
    const svg = toSvg(sheetDoc(f.plan, f.groups));
    expect(svg).not.toContain('inkscape:label="Landscape"');
    expect(svg).not.toContain("Surroundings: Contours");
  });
});

describe("plan as DXF", () => {
  it("writes the drawing in UTM metres, one CAD layer per plan layer, with Georgian text escaped", async () => {
    const { planToDxf, pathPolylines, aciOf } = await import("@/components/studio/plan/plan-dxf");
    const plan = testPlan();
    const d = planToDxf(plan, groups, [], [44.79, 41.69], "Test site");
    const txt = new TextDecoder().decode(d.data).replace(/\r/g, "");
    expect(d.crs).toMatch(/UTM zone 38N.*EPSG:32638/);
    expect(txt).toContain("SECTION");
    expect(txt).toMatch(/\nEOF\s*$/);
    for (const l of ["PROPOSED_BUILDINGS", "TEXT_AND_DIMENSIONS", "LANDSCAPE", "SURROUNDINGS__BUILDINGS"]) expect(txt).toContain(l);
    expect(txt).toContain("\\U+10D1"); // ბ
    // the building's corner at the plan origin lands at the origin's UTM easting and northing
    const xs = [...txt.matchAll(/\n10\n([\d.-]+)/g)].map((m) => Number(m[1]));
    const ys = [...txt.matchAll(/\n20\n([\d.-]+)/g)].map((m) => Number(m[1]));
    const e0 = Math.min(...xs.filter((x) => x > 1000)), n0 = Math.min(...ys.filter((y) => y > 1000));
    expect(e0).toBeGreaterThan(482000); expect(e0).toBeLessThan(483500);
    expect(n0).toBeGreaterThan(4614000); expect(n0).toBeLessThan(4616000);
    expect(d.entities).toBeGreaterThan(5);
    // our own DXF reader reads it back: polylines on the layers and the text in Georgian
    const { parseDxf } = await import("@/lib/import/dxf");
    const back = parseDxf(new TextDecoder().decode(d.data));
    expect(back.layers.map((l) => l.name)).toEqual(expect.arrayContaining(["PROPOSED_BUILDINGS", "TEXT_AND_DIMENSIONS"]));
    expect(back.features.filter((f) => f.text !== undefined).map((f) => f.text)).toContain("Block A — ბლოკი ა");
    // without a map position: plan metres
    const local = planToDxf(plan, [], [], null, "Test");
    expect(local.crs).toMatch(/Plan metres/);
    expect(new TextDecoder().decode(local.data).replace(/\r/g, "")).toMatch(/\n10\n20(\.0+)?\n/);
    // helpers
    expect(pathPolylines("M0 0L10 0L10 5Z M1 1 L2 2")).toEqual([{ pts: [[0, 0], [10, 0], [10, 5]], closed: true }, { pts: [[1, 1], [2, 2]], closed: false }]);
    expect(pathPolylines("M0 0C0 1 1 1 1 0")[0].pts).toHaveLength(9);
    expect(aciOf("#ff0000")).toBe(1);
    expect(aciOf("#1f2328")).toBe(7);
    expect(aciOf("#fafafa")).toBe(9);
  });
});
