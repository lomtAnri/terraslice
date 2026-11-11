import { describe, expect, it } from "vitest";
import { analyzeParcel, buildableArea, earthworks, cleanRing, fmtArea, fmtLength, fromShown, isSimple, RULE_PRESETS, toShown, type AnalyzeOptions } from "@/lib/geo/parcel";
import type { XY } from "@/lib/geo/types";

const NO_RULES = { coverage: null, far: null, green: null, maxHeight: null, maxFloors: null };
const opts = (o: Partial<AnalyzeOptions> = {}): AnalyzeOptions => ({ setbacks: { front: 0, side: 0, rear: 0 }, kinds: null, rules: NO_RULES, levelHeight: 3, ...o });
// 30 m wide (east–west), 20 m deep, drawn clockwise on purpose
const RECT: XY[] = [[0, 0], [0, 20], [30, 20], [30, 0]];
const area = (polys: XY[][][]) => polys.reduce((s, p) => s + p.reduce((t, r, k) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return t + (k ? -1 : 1) * Math.abs(a / 2); }, 0), 0);

describe("parcel geometry", () => {
  it("measures area, perimeter, sides, bearings and corners", () => {
    const p = analyzeParcel(RECT, opts());
    expect(p.area).toBeCloseTo(600, 9);
    expect(p.perimeter).toBeCloseTo(100, 9);
    expect(p.edges.map((e) => Math.round(e.length)).sort()).toEqual([20, 20, 30, 30]);
    expect(p.angles.every((a) => Math.abs(a - 90) < 1e-9)).toBe(true);
    // anticlockwise after cleaning: the bottom side runs east and faces south
    const bottom = p.edges.find((e) => e.a[1] === 0 && e.b[1] === 0)!;
    expect(bottom.bearing).toBeCloseTo(90, 9);
    expect(bottom.facing).toBeCloseTo(180, 9);
    expect(p.valid).toBe(true);
    expect(p.centroid).toEqual([15, 10]);
  });

  it("finds crossing sides and cleans rings", () => {
    expect(isSimple([[0, 0], [10, 10], [10, 0], [0, 10]])).toBe(false);
    expect(cleanRing([[0, 0], [10, 0], [10, 0], [10, 10], [0, 0]])).toHaveLength(3);
  });

  it("finds the street side, makes the opposite side the rear, and applies setbacks per side", () => {
    // a street 6 m south of the parcel, running east–west
    const roads = [{ pts: [[-50, -6], [80, -6]] as XY[], label: "Main Street" }];
    const p = analyzeParcel(RECT, opts({ setbacks: { front: 5, side: 3, rear: 4 } }), { roads });
    expect(p.frontFound).toBe(true);
    const kinds = Object.fromEntries(p.edges.map((e) => [Math.round(e.facing), e.kind]));
    expect(kinds).toEqual({ 180: "front", 0: "rear", 90: "side", 270: "side" });
    expect(p.edges.find((e) => e.kind === "front")!.street).toBe("Main Street");
    // (30 − 3 − 3) × (20 − 5 − 4) with rounded inner corners of the strips: just under 24 × 11
    expect(p.buildableArea).toBeLessThanOrEqual(264 + 1e-6);
    expect(p.buildableArea).toBeGreaterThan(262);
  });

  it("does not take a street behind the parcel or across it as the front", () => {
    // a street inside? no: one running north–south far to the east, and one crossing at a steep angle
    const p = analyzeParcel(RECT, opts(), { roads: [{ pts: [[80, -50], [80, 70]], label: "Far" }, { pts: [[10, -30], [20, 50]], label: "Across" }] });
    expect(p.frontFound).toBe(false);
    expect(p.edges.every((e) => e.kind === "side")).toBe(true);
  });

  it("works out the buildable area of an L-shaped parcel", () => {
    const L: XY[] = [[0, 0], [40, 0], [40, 15], [15, 15], [15, 40], [0, 40]];
    const b = buildableArea(cleanRing(L), [2, 2, 2, 2, 2, 2]);
    expect(b).toHaveLength(1);
    // the L shrunk by 2 m everywhere: arms 36 × 11 and 11 × 25, plus the inner corner rounding
    const a = area(b);
    expect(a).toBeGreaterThan(36 * 11 + 11 * 25 - 5);
    expect(a).toBeLessThan(36 * 11 + 11 * 25 + 5);
  });

  it("turns rules into limits and flags conflicts", () => {
    const p = analyzeParcel(RECT, opts({ setbacks: { front: 3, side: 3, rear: 3 }, rules: { coverage: 0.4, far: 1.2, green: 0.3, maxHeight: 10, maxFloors: null } }));
    // 40 % of 600 = 240, below the 24 × 14 buildable area
    expect(p.limits.footprint).toBeCloseTo(240, 6);
    expect(p.limits.footprintBy).toBe("coverage");
    expect(p.limits.floorArea).toBeCloseTo(720, 6);
    expect(p.limits.floorsToUseFar).toBeCloseTo(3, 6);
    expect(p.limits.floorsAllowed).toBe(3);
    expect(p.limits.floorAreaWithHeight).toBeCloseTo(720, 6);
    expect(p.limits.green).toBeCloseTo(180, 6);
    expect(p.limits.conflict).toBe(false);
    // setbacks smaller than coverage allows: the setbacks limit the footprint
    const tight = analyzeParcel(RECT, opts({ setbacks: { front: 8, side: 8, rear: 8 }, rules: { ...NO_RULES, coverage: 0.9, green: 0.5 } }));
    expect(tight.limits.footprintBy).toBe("setbacks");
    expect(tight.limits.footprint!).toBeLessThan(14 * 4 + 1);
    const conflict = analyzeParcel(RECT, opts({ rules: { ...NO_RULES, coverage: 0.7, green: 0.4 } }));
    expect(conflict.limits.conflict).toBe(true);
  });

  it("measures existing buildings and the terrain on the parcel", () => {
    const b = { rings: [[[25, 5], [40, 5], [40, 15], [25, 15]]] as XY[][], floors: 2, mapped: true };
    const p = analyzeParcel(RECT, opts(), { buildings: [b], heightAt: (x) => 500 + x * 0.1 });
    // only the part inside the parcel counts: 5 × 10
    expect(p.existing).toMatchObject({ count: 1, mappedShare: 1 });
    expect(p.existing!.footprint).toBeCloseTo(50, 3);
    expect(p.existing!.floorArea).toBeCloseTo(100, 3);
    expect(p.terrain!.slope).toBeCloseTo(10, 3);
    expect(p.terrain!.max - p.terrain!.min).toBeGreaterThan(2.5);
    // levelling the 30 × 20 m parcel on a 10 % slope: platform at the mean height, half the wedge cut and moved
    const e = p.terrain!.earthworks.parcel!;
    expect(e.level).toBeCloseTo(501.5, 1);
    expect(e.area).toBeCloseTo(600, -1);
    expect(e.cut).toBeGreaterThan(215);
    expect(e.cut).toBeLessThan(235);
    expect(Math.abs(e.cut - e.fill)).toBeLessThan(1);
  });

  it("works out cut and fill to a chosen level", () => {
    const e = earthworks([[RECT]], () => 100, 99)!;
    expect(e.cut).toBeCloseTo(600, 0);
    expect(e.fill).toBe(0);
    expect(earthworks([[[[0, 0], [1, 0]]]], () => 0)).toBeNull();
  });
});

describe("rule names and units", () => {
  it("names the same rules the way each country does", () => {
    expect(RULE_PRESETS.georgia.names.coverage).toBe("K-1 (coverage)");
    expect(RULE_PRESETS.germany.names.far).toBe("GFZ (Geschossflächenzahl)");
    expect(toShown(0.4, RULE_PRESETS.georgia.formats.coverage)).toBe("0.4");
    expect(toShown(0.4, RULE_PRESETS.us.formats.coverage)).toBe("40");
    expect(toShown(2, RULE_PRESETS.japan.formats.far)).toBe("200");
    expect(fromShown("60", "pct")).toBeCloseTo(0.6, 9);
    expect(fromShown("1,5", "ratio")).toBe(1.5);
    expect(fromShown("", "ratio")).toBeNull();
  });

  it("writes metric and imperial", () => {
    expect(fmtArea(600, "metric")).toBe("600 m²");
    expect(fmtArea(20_000, "metric")).toBe("20,000 m² (2 ha)");
    expect(fmtArea(4046.86, "imperial")).toBe("43,560 ft² (1 ac)");
    expect(fmtLength(3, "imperial")).toBe("9.8 ft");
  });
});
