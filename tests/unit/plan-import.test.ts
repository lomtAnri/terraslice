import { describe, expect, it } from "vitest";
import type { ParsedFile } from "@/lib/import/types";
import { drawingToPlan, guessUnits, layerCounts } from "@/lib/plan/import";
import { applySim, calibration, DEFAULT_PLAN, fitSimilarity, imageCorners, imageFrame, makeElement, normalizePlan, simAngle, simScale, transformElement, type PlanElement } from "@/lib/plan/model";
import { toSvg, toPdf, type VDoc } from "@/components/studio/plan/vector";
import { drawingLayers, chromeLayer } from "@/components/studio/plan/vector";
import { sheetGeometry } from "@/lib/plan/sheet";

const near = (a: number, b: number, e = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(e);

describe("scale calibration and alignment", () => {
  it("scales so the picked distance becomes the real one, about the first point", () => {
    // two points 50 mm apart on an uncalibrated drawing that should be 10 m
    const t = calibration([0, 0], [0.05, 0], 10)!;
    near(simScale(t), 200);
    expect(applySim(t, [0, 0])).toEqual([0, 0]);
    near(applySim(t, [0.05, 0])[0], 10);
    expect(calibration([1, 1], [1, 1], 5)).toBeNull();
    expect(calibration([0, 0], [1, 0], 0)).toBeNull();
  });

  it("aligns two pairs exactly: move, turn and scale", () => {
    const from: [number, number][] = [[0, 0], [10, 0]], to: [number, number][] = [[100, 50], [100, 70]];
    const r = fitSimilarity(from, to)!;
    near(simScale(r.t), 2);
    near(simAngle(r.t), 90);
    near(applySim(r.t, [10, 0])[0], 100); near(applySim(r.t, [10, 0])[1], 70);
    near(r.rms, 0);
    // only move and turn
    const k = fitSimilarity(from, to, true)!;
    near(simScale(k.t), 1);
  });

  it("fits more pairs by least squares and reports the residual errors", () => {
    const from: [number, number][] = [[0, 0], [10, 0], [0, 10], [10, 10]];
    const to = from.map(([x, y], i) => [x + 5 + (i === 3 ? 0.2 : 0), y - 3] as [number, number]);
    const r = fitSimilarity(from, to)!;
    expect(r.residuals).toHaveLength(4);
    expect(r.rms).toBeGreaterThan(0);
    expect(r.rms).toBeLessThan(0.2);
    expect(Math.max(...r.residuals)).toBeGreaterThan(r.rms);
  });

  it("carries sizes and text angles through a transform", () => {
    const L = DEFAULT_PLAN.layers[3];
    const text = makeElement("text", L, [[1, 1]], { text: "A", size: 1, angle: 10 });
    const t = { a: 0, b: 2, tx: 0, ty: 0 }; // turn 90°, scale 2
    const out = transformElement(text, t);
    near(out.size!, 2); near(out.angle!, 100);
    const c = transformElement(makeElement("circle", L, [[0, 0]], { r: 3 }), t);
    near(c.r!, 6);
  });
});

describe("images in the plan", () => {
  it("places the four corners and reads back size, angle and centre", () => {
    const pts = imageCorners([10, 20], 40, 30, 30);
    const e = { ...makeElement("polygon", DEFAULT_PLAN.layers[0], pts), kind: "image" as const, asset: "a1" };
    const f = imageFrame(e);
    near(f.w, 40, 1e-3); near(f.h, 30, 1e-3); near(f.angle, 30, 1e-3);
    near(f.center[0], 10, 1e-3); near(f.center[1], 20, 1e-3);
  });

  it("keeps pictures and image elements when a plan is loaded, and drops broken pictures alone", () => {
    const img = { ...makeElement("polygon", DEFAULT_PLAN.layers[0], imageCorners([0, 0], 10, 5)), kind: "image" as const, asset: "a1", calibrated: true, blend: "multiply" as const };
    const ok = { id: "a1", name: "site.png", mime: "image/png", w: 100, h: 50, size: 1234, source: { file: "site.png", kind: "png" } };
    const p = normalizePlan({ ...DEFAULT_PLAN, elements: [img], assets: [ok, { id: "bad id!", name: "x" }] });
    expect(p.assets).toHaveLength(1);
    expect(p.elements[0]).toMatchObject({ kind: "image", asset: "a1", calibrated: true, blend: "multiply" });
  });

  it("writes a placed, turned picture into SVG with its matrix and into PDF with multiply blending", async () => {
    // a 1 × 1 PNG
    const png = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64"));
    const layer = { ...DEFAULT_PLAN.layers[0] };
    const img: PlanElement = { ...makeElement("polygon", layer, imageCorners([0, 0], 20, 10, 90)), kind: "image", asset: "a1", blend: "multiply", opacity: 0.8, stroke: null, width: 0 };
    const plan = { ...DEFAULT_PLAN, elements: [img], sheet: { ...DEFAULT_PLAN.sheet, scale: 200 } };
    const g = sheetGeometry(plan.sheet, [-10, -10, 10, 10]);
    const doc: VDoc = { W: g.W, H: g.H, title: "t", background: "#ffffff", layers: [...drawingLayers(g, plan, [], [], (id) => (id === "a1" ? { data: png, mime: "image/png" } : null)), chromeLayer(g, { title: "t", site: "", crs: "", number: "", date: "2026-11-10", osm: false, vector: true })] };
    const svg = toSvg(doc);
    // 20 m at 1:200 is 100 mm; turned 90° anticlockwise, the image's top edge points up the page (−y) and its left edge runs east (+x)
    const m = /<image width="1" height="1" preserveAspectRatio="none" transform="matrix\(([^)]+)\)"/.exec(svg)!;
    const [a, b, c, d] = m[1].split(" ").map(Number);
    near(a, 0, 1e-3); near(b, -100, 1e-3); near(c, 50, 1e-3); near(d, 0, 1e-3);
    expect(svg).toContain('opacity="0.8"');
    expect(svg).toContain("mix-blend-mode:multiply");
    const pdf = Buffer.from(await toPdf(doc)).toString("latin1");
    expect(pdf).toContain("/Subtype /Image");
    expect(pdf).toContain("/BM /Multiply");
    // a picture that is not loaded is drawn as an outlined box, never left out silently
    const missing = toSvg({ ...doc, layers: drawingLayers(g, plan, [], [], () => null) });
    expect(missing).not.toContain("<image");
    expect(missing).toContain('stroke-dasharray');
  });
});

function dxf(units: "mm" | "m" | undefined): ParsedFile {
  return {
    format: "dxf", units, unsupported: {}, warnings: [],
    layers: [{ name: "WALLS", color: "#ffffff" }, { name: "TEXT", color: "#ff0000" }, { name: "HIDDEN", off: true }],
    features: [
      { layer: "WALLS", entity: "LWPOLYLINE", geometry: { type: "LineString", coordinates: [[1000, 1000], [21000, 1000], [21000, 11000], [1000, 11000], [1000, 1000]] } },
      { layer: "WALLS", entity: "LINE", geometry: { type: "LineString", coordinates: [[1000, 1000], [21000, 11000]] } },
      { layer: "TEXT", entity: "TEXT", text: "Living", textHeight: 250, rotation: 0, geometry: { type: "Point", coordinates: [5000, 5000] } },
      { layer: "HIDDEN", entity: "LINE", geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] } },
    ],
  };
}

describe("DXF drawings into the plan", () => {
  it("turns millimetres into metres, keeps layers, closes closed polylines, centres the drawing", () => {
    const r = drawingToPlan(dxf("mm"), DEFAULT_PLAN, { units: "mm", place: "center", center: [100, 200], rotation: 0, layers: ["WALLS", "TEXT"], baseName: "house" });
    expect(r.layers.map((l) => l.name)).toEqual(["house · WALLS", "house · TEXT"]);
    // white CAD colour becomes dark on white paper
    expect(r.layers[0].color).toBe("#1f2328");
    const poly = r.elements.find((e) => e.kind === "polygon")!;
    const xs = poly.pts.map((p) => p[0]), ys = poly.pts.map((p) => p[1]);
    near(Math.max(...xs) - Math.min(...xs), 20); near(Math.max(...ys) - Math.min(...ys), 10);
    expect(poly.pts).toHaveLength(4);
    near((Math.max(...xs) + Math.min(...xs)) / 2, 100); near((Math.max(...ys) + Math.min(...ys)) / 2, 200);
    const text = r.elements.find((e) => e.kind === "text")!;
    near(text.size!, 0.25);
    expect(r.elements.find((e) => e.kind === "line")).toBeTruthy();
    expect(r.elements.some((e) => e.layer === "HIDDEN")).toBe(false);
    near(r.size[0], 20); near(r.size[1], 10);
  });

  it("keeps every corner of a ring that does not repeat its first point (closed DXF polylines)", () => {
    const parsed: ParsedFile = { format: "dxf", units: "mm", unsupported: {}, warnings: [], layers: [{ name: "WALLS" }],
      features: [{ layer: "WALLS", entity: "LWPOLYLINE", geometry: { type: "Polygon", coordinates: [[[0, 0], [20000, 0], [20000, 10000], [0, 10000]]] } }] };
    const r = drawingToPlan(parsed, DEFAULT_PLAN, { units: "mm", place: "center", center: [0, 0], rotation: 0, layers: null, baseName: "h" });
    expect(r.elements[0].pts).toHaveLength(4);
    const e = r.elements[0];
    let a = 0;
    for (let i = 0, j = e.pts.length - 1; i < e.pts.length; j = i++) a += (e.pts[j][0] + e.pts[i][0]) * (e.pts[j][1] - e.pts[i][1]);
    near(Math.abs(a / 2), 200);
  });

  it("can keep the file's own coordinates and turn the drawing", () => {
    const r = drawingToPlan(dxf("m"), DEFAULT_PLAN, { units: "m", place: "coordinates", center: [0, 0], rotation: 90, layers: ["WALLS", "TEXT"], baseName: "site" });
    const poly = r.elements.find((e) => e.kind === "polygon")!;
    const xs = poly.pts.map((p) => p[0]), ys = poly.pts.map((p) => p[1]);
    // turned a quarter: 20,000 wide becomes 20,000 tall, about the drawing's centre (11,000, 6,000)
    near(Math.max(...ys) - Math.min(...ys), 20000, 1e-2);
    near((Math.max(...xs) + Math.min(...xs)) / 2, 11000, 1e-2);
  });

  it("guesses units from the header, or from the size when the header is silent, and counts layers", () => {
    expect(guessUnits(dxf("mm"))).toEqual({ units: "mm", stated: true });
    expect(guessUnits(dxf(undefined))).toEqual({ units: "mm", stated: false });
    const counts = layerCounts(dxf("mm"));
    expect(counts.find((c) => c.name === "WALLS")!.count).toBe(2);
    expect(counts.find((c) => c.name === "HIDDEN")!.off).toBe(true);
  });
});
