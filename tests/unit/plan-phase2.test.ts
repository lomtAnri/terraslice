import { describe, expect, it } from "vitest";
import { chromeLayer, drawingLayers, toPdf, toSvg, type VDoc } from "@/components/studio/plan/vector";
import {
  ACCESS_AISLE, area, bbox, buildingLabel, DEFAULT_LAYERS, DEFAULT_PLAN, dimGeometry, groupElements, hatchStrokes, hits, intersect, length, makeElement, mirror, normalizePlan,
  parkingRow, perpendicularFoot, roadEdges, rotate, scale, scaleXY, snapSpecial, ungroupElements, withGroups, type Plan, type PlanElement,
} from "@/lib/plan/model";
import { placeSymbol } from "@/lib/plan/symbols";
import { sheetGeometry } from "@/lib/plan/sheet";

const L0 = DEFAULT_LAYERS[0];
const near = (a: number, b: number, e = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(e);
const row = (extra: Partial<PlanElement>, len = 25) => makeElement("parking", L0, [[0, 0], [len, 0]], { depth: 5, bay: 2.5, ...extra });

describe("parking rows", () => {
  it("keeps 90° rows as before", () => {
    const p = parkingRow(row({}));
    expect(p.count).toBe(10);
    near(p.depth, 5);
    expect(p.dividers).toHaveLength(11);
    expect(p.outline[3]).toEqual([0, 5]);
  });

  it("lays out angled bays: wider along the kerb, shallower across it", () => {
    const p45 = parkingRow(row({ parkAngle: 45 }));
    // each bay takes 2.5 / sin 45° = 3.54 m of kerb
    expect(p45.count).toBe(7);
    near(p45.depth, 5 * Math.SQRT1_2);
    // the bay lines lean at 45°
    const [a, b] = p45.dividers[1];
    near(Math.atan2(b[1] - a[1], b[0] - a[0]) * (180 / Math.PI), 45);
    expect(parkingRow(row({ parkAngle: 60 })).count).toBe(8);
    near(area(row({ parkAngle: 45 })), 25 * 5 * Math.SQRT1_2);
  });

  it("lays out parallel bays along the kerb, bay length 6 m", () => {
    const p = parkingRow(row({ parkAngle: 0, depth: 6 }));
    expect(p.count).toBe(4);
    near(p.depth, 2.5);
    expect(p.outline[3]).toEqual([0, 2.5]);
  });

  it("puts accessible bays first, each with an access aisle and a sign", () => {
    const p = parkingRow(row({ accessible: 2 }));
    expect(p.accessible).toBe(2);
    expect(p.aisles).toHaveLength(2);
    expect(p.signs).toHaveLength(2);
    // two bays of 2.5 + 1.2 m, then ordinary bays: (25 − 7.4) / 2.5 = 7
    expect(p.count).toBe(9);
    near(p.dividers[1][0][0], 2.5 + ACCESS_AISLE);
    // the aisle is the last 1.2 m of the first bay
    near(p.aisles[0][0][0], 2.5);
    near(p.aisles[0][1][0], 3.7);
    // a row too short for the accessible bay has none
    expect(parkingRow(row({ accessible: 1 }, 3)).accessible).toBe(0);
  });

  it("puts the bays on the other side", () => {
    expect(parkingRow(row({ side: -1 })).outline[3]).toEqual([0, -5]);
  });
});

describe("dimensions", () => {
  const dim = (a: [number, number], b: [number, number], offset: number, extra: Partial<PlanElement> = {}) => makeElement("dim", L0, [a, b], { offset, size: 0.5, ...extra });

  it("stands off the measured points and writes the length", () => {
    const d = dimGeometry(dim([0, 0], [10, 0], 2));
    expect(d.a2).toEqual([0, 2]);
    expect(d.b2).toEqual([10, 2]);
    expect(d.text).toBe("10.00");
    near(d.angle, 0);
    // the text above the dimension line, on the outside
    expect(d.at[1]).toBeGreaterThan(2);
    // extension lines start a little off the points and run past the line
    expect(d.ext[0][0][1]).toBeGreaterThan(0);
    expect(d.ext[0][1][1]).toBeGreaterThan(2);
  });

  it("reads left to right whichever way it was drawn", () => {
    const d = dimGeometry(dim([10, 0], [0, 0], 2));
    near(d.angle, 0);
    // drawn right to left, + is to the south
    expect(d.a2).toEqual([10, -2]);
    // the text sits under the line, away from the measured points
    expect(d.at[1]).toBeLessThan(-2);
    const v = dimGeometry(dim([0, 0], [0, 7.25], -1));
    near(Math.abs(v.angle), 90);
    expect(v.text).toBe("7.25");
  });

  it("takes text written by hand, and follows edits", () => {
    expect(dimGeometry(dim([0, 0], [3, 4], 1, { text: "5.00 (check)" })).text).toBe("5.00 (check)");
    const e = dim([0, 0], [10, 0], 2);
    expect(mirror(e, [5, 0], "y").offset).toBe(-2);
    const big = scale(e, [0, 0], 2);
    expect(big.offset).toBe(4);
    expect(big.size).toBe(1);
    expect(dimGeometry(big).text).toBe("20.00");
    // dimensions are not counted as lengths or areas
    expect(length(e)).toBe(0);
    expect(area(e)).toBe(0);
    expect(hits(e, [5, 2], 0.1)).toBe(true);
    expect(hits(e, [5, 0.5], 0.1)).toBe(false);
  });
});

describe("roads", () => {
  const road = makeElement("road", L0, [[0, 0], [100, 0], [100, 50]], { rw: 6 });

  it("has its width: area, edges, picking and extent", () => {
    near(length(road), 150);
    near(area(road), 900);
    const [l, r] = roadEdges(road);
    expect(l[0]).toEqual([0, 3]);
    expect(r[0]).toEqual([0, -3]);
    // the corner is mitred: both edges meet square
    near(l[1][0], 97); near(l[1][1], 3);
    near(r[1][0], 103); near(r[1][1], -3);
    expect(hits(road, [50, 2.9], 0.01)).toBe(true);
    expect(hits(road, [50, 3.5], 0.01)).toBe(false);
    expect(bbox(road)).toEqual([-3, -3, 103, 53]);
    expect(scale(road, [0, 0], 0.5).rw).toBe(3);
  });
});

describe("hatches", () => {
  const sq: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
  it("draws lines, cross-hatching, brick, dots and grass at the spacing", () => {
    expect(hatchStrokes(sq, "lines", 1, 0)).toHaveLength(11);
    expect(hatchStrokes(sq, "cross", 1, 0)).toHaveLength(22);
    // 45° lines over the square's diagonal extent
    expect(hatchStrokes(sq, "lines", 1, 45)!.length).toBe(15);
    expect(hatchStrokes(sq, "brick", 1, 0)!.length).toBeGreaterThan(50);
    expect(hatchStrokes(sq, "dots", 2, 0)!.length).toBeGreaterThan(20);
    expect(hatchStrokes(sq, "grass", 2, 0)!.length % 3).toBe(0);
    // too fine to draw: nothing rather than a frozen page
    expect(hatchStrokes([[0, 0], [10000, 0], [10000, 10000], [0, 10000]], "lines", 0.05, 0)).toBeNull();
  });
});

describe("snapping to intersections and perpendiculars", () => {
  it("finds where lines cross and the foot of a perpendicular", () => {
    expect(intersect([0, 0], [10, 10], [0, 10], [10, 0])).toEqual([5, 5]);
    expect(intersect([0, 0], [1, 0], [0, 1], [1, 1])).toBeNull();
    expect(perpendicularFoot([3, 5], [0, 0], [10, 0])).toEqual([3, 0]);
    expect(perpendicularFoot([30, 5], [0, 0], [10, 0])).toBeNull();
    const segs: [[number, number], [number, number]][] = [[[0, 0], [10, 10]], [[0, 10], [10, 0]], [[20, 0], [20, 10]]];
    expect(snapSpecial([5.2, 4.9], 0.5, segs, { inter: true, perp: true }, null)).toEqual({ p: [5, 5], kind: "inter" });
    expect(snapSpecial([19.8, 3.1], 0.5, segs, { inter: true, perp: true }, [12, 3])).toEqual({ p: [20, 3], kind: "perp" });
    expect(snapSpecial([19.8, 3.1], 0.5, segs, { inter: true, perp: false }, [12, 3])).toBeNull();
  });
});

describe("groups, sizes and labels", () => {
  const a = makeElement("rect", L0, [[0, 0], [4, 0], [4, 2], [0, 2]]);
  const b = makeElement("circle", L0, [[10, 10]], { r: 1 });
  const c = makeElement("line", L0, [[0, 0], [1, 1]]);
  const plan: Plan = { ...DEFAULT_PLAN, elements: [a, b, c] };

  it("groups and ungroups, and picks whole groups", () => {
    const g = groupElements(plan, [a.id, b.id])!;
    expect(withGroups(g, [a.id]).sort()).toEqual([a.id, b.id].sort());
    expect(withGroups(g, [c.id])).toEqual([c.id]);
    expect(groupElements(plan, [a.id])).toBeNull();
    const u = ungroupElements(g, [a.id, b.id])!;
    expect(u.elements.every((e) => !e.group)).toBe(true);
  });

  it("sets width and height on their own for corner shapes, together for round ones", () => {
    const wide = scaleXY(a, [0, 0], 2, 1);
    expect(wide.pts).toEqual([[0, 0], [8, 0], [8, 2], [0, 2]]);
    expect(wide.kind).toBe("rect");
    const round = scaleXY(b, [9, 9], 2, 1);
    near(round.r!, Math.SQRT2, 1e-3);
  });

  it("labels a building with its name and floors at its centre", () => {
    const blk = makeElement("polygon", L0, [[0, 0], [20, 0], [20, 10], [0, 10]], { role: "building", text: "Block A", floors: 4, height: 12 });
    const lb = buildingLabel(blk)!;
    expect(lb.lines).toEqual(["Block A", "4 floors"]);
    near(lb.at[0], 10); near(lb.at[1], 5);
    expect(buildingLabel({ ...blk, text: undefined, floors: undefined })).toBeNull();
  });

  it("turns and scales symbols", () => {
    const car = placeSymbol("car", [0, 0], 90, 1);
    const xs = car[0].pts.map((p) => p[0]), ys = car[0].pts.map((p) => p[1]);
    // a car is 4.5 × 1.8 m; turned 90° it runs north–south
    near(Math.max(...ys) - Math.min(...ys), 4.5, 1e-9);
    near(Math.max(...xs) - Math.min(...xs), 1.8, 1e-9);
    const sym = makeElement("symbol", L0, [[5, 5]], { symbol: "bench", size: 2, angle: 0 });
    const bb = bbox(sym);
    near(bb[2] - bb[0], 3.6);
    expect(rotate(sym, [5, 5], 30).angle).toBe(30);
  });

  it("keeps new fields through saving, and fills defaults for older plans", () => {
    const blk = makeElement("polygon", L0, [[0, 0], [20, 0], [20, 10]], { role: "building", text: "B2", floors: 2, hatch: "brick", hatchSpacing: 0.5, hatchAngle: 0, group: "g1" });
    const n = normalizePlan({ ...plan, elements: [blk, row({ parkAngle: 60, accessible: 1 }), makeElement("road", L0, [[0, 0], [5, 0]], { rw: 4, centre: false }), makeElement("dim", L0, [[0, 0], [1, 0]], { offset: 1 })] });
    expect(n.elements).toHaveLength(4);
    expect(n.elements[0]).toMatchObject({ floors: 2, hatch: "brick", group: "g1" });
    expect(n.elements[1]).toMatchObject({ parkAngle: 60, accessible: 1 });
    const old = normalizePlan({ ...plan, snap: { point: true, mid: true, edge: true, grid: false, gridStep: 1 } });
    expect(old.snap).toMatchObject({ inter: true, perp: true });
    // a bad bay angle drops just that element
    expect(normalizePlan({ ...plan, elements: [{ ...row({}), parkAngle: 30 }] }).elements).toHaveLength(0);
  });
});

describe("sheets", () => {
  it("writes dimensions, hatches, roads, symbols, labels and accessible bays as vectors", async () => {
    const els: PlanElement[] = [
      makeElement("dim", L0, [[0, 0], [12.5, 0]], { offset: 2, size: 1, stroke: "#1d4ed8", width: 0.18 }),
      makeElement("polygon", L0, [[0, 5], [10, 5], [10, 12], [0, 12]], { role: "building", text: "Block A", floors: 3, hatch: "lines", hatchSpacing: 1, hatchAngle: 45 }),
      makeElement("road", L0, [[-20, -10], [30, -10]], { rw: 6, material: "asphalt" }),
      makeElement("symbol", L0, [[20, 8]], { symbol: "car", size: 1, angle: 0 }),
      makeElement("parking", L0, [[-20, 15], [0, 15]], { depth: 5, bay: 2.5, accessible: 1, parkAngle: 90 }),
    ];
    const plan: Plan = { ...DEFAULT_PLAN, origin: [44.8, 41.7], elements: els, sheet: { ...DEFAULT_PLAN.sheet, scale: 500 } };
    const g = sheetGeometry(plan.sheet, [-25, -15, 35, 25]);
    const doc: VDoc = { W: g.W, H: g.H, title: "t", background: "#ffffff", layers: [...drawingLayers(g, plan, [], []), chromeLayer(g, { title: "t", site: "", crs: "", number: "", date: "2026-11-11", osm: false, vector: true })] };
    const svg = toSvg(doc);
    expect(svg).toContain(">12.50<");
    expect(svg).toContain(">Block A<");
    expect(svg).toContain(">3 floors<");
    // the hatch and the access aisle are clipped to their shapes
    expect((svg.match(/<clipPath/g) ?? []).length).toBeGreaterThanOrEqual(2);
    // the road's width on paper: 6 m at 1:500 is 12 mm
    expect(svg).toMatch(/stroke-width="12"/);
    // the accessible sign's blue
    expect(svg).toContain("#2f6fb3");
    const pdf = Buffer.from(await toPdf(doc)).toString("latin1");
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
