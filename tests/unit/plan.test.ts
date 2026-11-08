import { describe, expect, it } from "vitest";
import {
  area, atDistance, bbox, constrain, DEFAULT_PLAN, hits, inBox, length, makeElement, mirror, normalizePlan, PointIndex, rotate, scale, snapPoint, snapTargets, textBox, translate,
  type PlanElement,
} from "@/lib/plan/model";
import { normalizeSettings, settingsSchema } from "@/lib/settings";

const layer = DEFAULT_PLAN.layers[0];
const rect = makeElement("rect", layer, [[0, 0], [20, 0], [20, 12], [0, 12]]);
const line = makeElement("polyline", layer, [[0, 0], [15, 0], [15, 10]]);
const circle = makeElement("circle", layer, [[50, 50]], { r: 5 });
const text = makeElement("text", layer, [[100, 0]], { text: "Block A", size: 2, angle: 0 });

describe("site plan geometry", () => {
  it("measures lengths and areas", () => {
    expect(area(rect)).toBe(240);
    expect(length(rect)).toBe(64);
    expect(length(line)).toBe(25);
    expect(area(circle)).toBeCloseTo(Math.PI * 25, 6);
    expect(bbox(circle)).toEqual([45, 45, 55, 55]);
    const [x0, , x1, y1] = bbox(text);
    expect(x0).toBe(100);
    expect(x1).toBeGreaterThan(105);
    expect(y1).toBe(2);
  });

  it("hits outlines within the tolerance, and filled shapes inside", () => {
    expect(hits(rect, [10, 0.3], 0.5)).toBe(true);
    expect(hits(rect, [10, 6], 0.5)).toBe(false);
    expect(hits({ ...rect, fill: "#cccccc" }, [10, 6], 0.5)).toBe(true);
    expect(hits(circle, [55.2, 50], 0.5)).toBe(true);
    expect(hits(circle, [50, 50], 0.5)).toBe(false);
    expect(hits(text, [101, 1], 0.1)).toBe(true);
  });

  it("selects by window or by crossing", () => {
    expect(inBox(rect, [-1, -1, 21, 13], false)).toBe(true);
    expect(inBox(rect, [-1, -1, 10, 13], false)).toBe(false);
    expect(inBox(rect, [-1, -1, 10, 13], true)).toBe(true);
    // a box inside a filled-or-not rectangle touches no outline but sits inside a closed shape
    expect(inBox(rect, [5, 5, 6, 6], true)).toBe(true);
    expect(inBox(line, [5, 5, 6, 6], true)).toBe(false);
  });

  it("moves, rotates, scales and mirrors without drifting", () => {
    expect(translate(rect, 1.0004, -2).pts[0]).toEqual([1, -2]);
    const r = rotate(rect, [0, 0], 90);
    expect(r.kind).toBe("polygon");
    expect(r.pts[1]).toEqual([0, 20]);
    expect(area(r)).toBeCloseTo(240, 6);
    expect(rotate(text, [100, 0], 30).angle).toBe(30);
    expect(scale(circle, [50, 50], 2).r).toBe(10);
    expect(mirror(line, [0, 0], "x").pts[2]).toEqual([-15, 10]);
  });

  it("keeps angles to 15° steps and places typed lengths", () => {
    const p = constrain([0, 0], [10, 1]);
    expect(p[1]).toBeCloseTo(0, 9);
    const q = constrain([0, 0], [10, 6]);
    expect(Math.atan2(q[1], q[0]) * 180 / Math.PI).toBeCloseTo(30, 6);
    expect(atDistance([0, 0], [3, 4], 10)).toEqual([6, 8]);
    expect(atDistance([2, 2], [2, 2], 5)).toEqual([7, 2]);
  });
});

describe("snapping", () => {
  const targets = [rect, line, circle].flatMap(snapTargets);
  const index = new PointIndex(targets);
  const all = { point: true, mid: true, edge: true, grid: true, gridStep: 1 };

  it("prefers corners, then midpoints, then edges, then the grid", () => {
    expect(snapPoint([20.2, 11.9], 0.5, all, index, [])).toEqual({ p: [20, 12], kind: "point" });
    expect(snapPoint([10.1, 12.2], 0.5, all, index, [])).toEqual({ p: [10, 12], kind: "mid" });
    expect(snapPoint([50.1, 49.8], 0.5, all, index, [])).toEqual({ p: [50, 50], kind: "center" });
    const edge = snapPoint([4, 0.3], 0.5, { ...all, point: false, mid: false }, index, [[[0, 0], [20, 0]]]);
    expect(edge).toEqual({ p: [4, 0], kind: "edge" });
    expect(snapPoint([33.4, 7.6], 0.5, all, index, [])).toEqual({ p: [33, 8], kind: "grid" });
    expect(snapPoint([33.4, 7.6], 0.5, { ...all, grid: false }, index, [])).toBeNull();
  });

  it("finds the nearest of many points quickly", () => {
    const pts = Array.from({ length: 100_000 }, (_, i) => ({ p: [(i % 1000) * 1.0, Math.floor(i / 1000) * 1.0] as [number, number], kind: "point" as const }));
    const big = new PointIndex(pts);
    const t0 = performance.now();
    for (let k = 0; k < 1000; k++) big.nearest([500.2, 50.1], 0.4, () => true);
    expect(performance.now() - t0).toBeLessThan(200);
    expect(big.nearest([500.2, 50.1], 0.4, () => true)?.p).toEqual([500, 50]);
  });
});

describe("saved plans", () => {
  it("keeps the plan in the project settings and drops broken parts on their own", () => {
    const broken = { ...rect, id: "bad id" };
    const orphan: PlanElement = { ...line, id: "orphan", layer: "gone" };
    const p = normalizePlan({ ...DEFAULT_PLAN, origin: [44.8, 41.7], elements: [rect, broken, orphan, circle], active: "missing" });
    expect(p.elements.map((e) => e.id)).toEqual([rect.id, "orphan", circle.id]);
    expect(p.elements[1].layer).toBe(DEFAULT_PLAN.layers[0].id);
    expect(p.active).toBe(DEFAULT_PLAN.layers[0].id);
    expect(p.origin).toEqual([44.8, 41.7]);
    const s = normalizeSettings({ plan: p });
    expect(settingsSchema.safeParse(s).success).toBe(true);
    expect(s.plan.elements).toHaveLength(3);
    expect(normalizeSettings({}).plan.layers.map((l) => l.name)).toEqual(["Proposed buildings", "Roads and paths", "Landscape", "Text and dimensions"]);
    expect(textBox(text)).toHaveLength(4);
  });
});

describe("site elements", () => {
  it("lays out parking bays along a kerb, on either side", async () => {
    const { parkingRow } = await import("@/lib/plan/model");
    const row = makeElement("parking", layer, [[0, 0], [25, 0]], { depth: 5, bay: 2.5, side: 1 });
    const p = parkingRow(row);
    expect(p.count).toBe(10);
    expect(p.dividers).toHaveLength(11);
    expect(p.outline[2]).toEqual([25, 5]);
    expect(area(row)).toBe(125);
    expect(parkingRow({ ...row, side: -1 }).outline[2]).toEqual([25, -5]);
    expect(mirror(row, [0, 0], "y").side).toBe(-1);
    expect(hits(row, [12, 2.5], 0.1)).toBe(true);
  });

  it("spaces trees along a path, round corners", async () => {
    const { alongPath } = await import("@/lib/plan/model");
    const pts = alongPath([[0, 0], [20, 0], [20, 10]], 8);
    expect(pts).toHaveLength(4);
    expect(pts[2]).toEqual([16, 0]);
    expect(pts[3][0]).toBeCloseTo(20, 9);
    expect(pts[3][1]).toBeCloseTo(4, 9);
    const tree = makeElement("tree", layer, [[0, 0]], { r: 3, tree: "broadleaf" });
    expect(hits(tree, [2, 2], 0)).toBe(true);
    expect(area(tree)).toBeCloseTo(Math.PI * 9, 6);
    expect(inBox(tree, [2.5, -1, 10, 1], true)).toBe(true);
  });

  it("builds hipped roofs up to a ridge, also on L-shaped footprints", async () => {
    const { hipRoof, ringArea } = await import("@/lib/plan/model");
    const r = hipRoof([[0, 0], [20, 0], [20, 10], [0, 10]]);
    expect(r.faces).toHaveLength(4);
    for (const [, y] of r.top) expect(y).toBeCloseTo(5, 2);
    expect(Math.min(...r.top.map((p) => p[0]))).toBeCloseTo(5, 1);
    expect(Math.max(...r.top.map((p) => p[0]))).toBeCloseTo(15, 1);
    // faces carry their outward direction for shading: the south face points south
    const south = r.faces.find((f) => f.out[1] < -0.9)!;
    expect(south.pts[0][1]).toBe(0);
    const L = hipRoof([[0, 0], [30, 0], [30, 10], [10, 10], [10, 25], [0, 25]]);
    expect(L.faces).toHaveLength(6);
    expect(ringArea(L.top)).toBeLessThan(ringArea([[0, 0], [30, 0], [30, 10], [10, 10], [10, 25], [0, 25]]));
  });

  it("casts shadows away from the light", async () => {
    const { shadowOffset, prismShadow } = await import("@/lib/plan/model");
    const v = shadowOffset(10, 315, 45);
    expect(v[0]).toBeGreaterThan(0);
    expect(v[1]).toBeLessThan(0);
    expect(Math.hypot(v[0], v[1])).toBeCloseTo(10, 6);
    expect(prismShadow([[0, 0], [10, 0], [10, 10], [0, 10]], v)).toHaveLength(5);
  });

  it("clears the surroundings only inside the drawn areas, and only what they are set to remove", async () => {
    const { clearing, ringCenter } = await import("@/lib/plan/model");
    const land = DEFAULT_PLAN.layers.find((l) => l.id === "landscape")!;
    const sq = (x: number, clears: "trees" | "buildings" | "all") => makeElement("clear", land, [[x, 0], [x + 10, 0], [x + 10, 10], [x, 10]], { clears });
    const els = [sq(0, "trees"), sq(20, "all"), rect];
    const c = clearing(els, new Set([land.id, layer.id]));
    expect(c.count).toBe(2);
    expect(c.tree([5, 5])).toBe(true);
    expect(c.building([5, 5])).toBe(false);
    expect(c.tree([15, 5])).toBe(false);
    expect(c.tree([25, 5]) && c.building([25, 5])).toBe(true);
    // a building counts by the average of its corners
    expect(ringCenter([[0, 0], [4, 0], [4, 4], [0, 4]])).toEqual([2, 2]);
    // a hidden layer keeps its trees
    expect(clearing(els, new Set([layer.id])).tree([5, 5])).toBe(false);
  });

  it("keeps the presentation, tool and sheet settings", () => {
    const p = normalizePlan({ ...DEFAULT_PLAN, style: { ...DEFAULT_PLAN.style, view: "presentation", light: 135 }, tools: { treeR: 99 }, sheet: { paper: "A1", scale: 500 } });
    expect(p.style.view).toBe("presentation");
    expect(p.style.light).toBe(135);
    expect(p.tools).toEqual(DEFAULT_PLAN.tools); // an out-of-range size falls back to the defaults
    expect(p.sheet).toEqual({ ...DEFAULT_PLAN.sheet, paper: "A1", scale: 500 });
    const b = makeElement("polygon", layer, [[0, 0], [10, 0], [10, 10]], { role: "building", height: 12, roof: "hip" });
    expect(normalizePlan({ ...DEFAULT_PLAN, elements: [b] }).elements[0].role).toBe("building");
  });
});
