import { describe, expect, it } from "vitest";
import type { XY } from "@/lib/geo/types";
import { DEFAULT_LAYERS, makeElement, normalizePlan, type PlanElement } from "@/lib/plan/model";
import { DEFAULT_SETTINGS, normalizeSettings, settingsSchema, type Settings } from "@/lib/settings";
import { cleanRing, difference, hipRoofVolume, intersection, multiArea, rectAt, ringDistance, union } from "@/lib/massing/geometry";
import { checkRules, checkTargets, computeMetrics, splitUnits, volumeFloors, volumesOf, type SiteInput } from "@/lib/massing/feasibility";
import { DEFAULT_ASSUMPTIONS, DEFAULT_MASSING, DEFAULT_MIX, normalizeMassing } from "@/lib/massing/model";
import { makeTypology, rebuildTypology, toCustom, typologyParts, TYPOLOGY_DEFS, typologyPlacement } from "@/lib/massing/typology";
import { addScenario, deleteScenario, duplicateScenario, nextScenarioName, renameScenario, scenarioVolumes, switchScenario } from "@/lib/massing/scenarios";
import { TYPOLOGIES } from "@/lib/plan/model";

const layer = DEFAULT_LAYERS[0];
const box = (x0: number, y0: number, x1: number, y1: number): XY[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const building = (pts: XY[], extra: Partial<PlanElement> = {}) => makeElement("polygon", layer, pts, { role: "building", ...extra });
const NO_RULES = { coverage: null, far: null, green: null, maxHeight: null, maxFloors: null };
const site = (elements: PlanElement[], parcel: SiteInput["parcel"] = { ring: box(0, 0, 50, 40), area: 2000, buildable: [[box(5, 5, 45, 35)]] }): SiteInput => ({ parcel, elements, assumptions: DEFAULT_ASSUMPTIONS, mix: DEFAULT_MIX });

describe("massing geometry", () => {
  it("cleans rings, measures unions, intersections and differences", () => {
    expect(cleanRing([[0, 0], [0, 10], [10, 10], [10, 0], [0, 0]])).toHaveLength(4);
    const u = union([box(0, 0, 10, 10), box(5, 0, 15, 10)]);
    expect(multiArea(u)).toBeCloseTo(150, 6);
    expect(multiArea(intersection([[box(0, 0, 10, 10)]], [[box(5, 5, 20, 20)]]))).toBeCloseTo(25, 6);
    expect(multiArea(difference([[box(0, 0, 10, 10)]], [[box(5, 0, 20, 20)]]))).toBeCloseTo(50, 6);
  });
  it("measures clear distances between footprints", () => {
    expect(ringDistance(box(0, 0, 10, 10), box(16, 0, 20, 10))).toBeCloseTo(6, 9);
    expect(ringDistance(box(0, 0, 10, 10), box(5, 5, 20, 20))).toBe(0);
    expect(ringDistance(box(0, 0, 10, 10), box(13, 14, 20, 20))).toBeCloseTo(5, 9);
  });
  it("gives the volume and rise of a hipped roof", () => {
    // a 10 × 10 square at 45°: a pyramid 5 m high, volume 100 × 5 / 3
    const r = hipRoofVolume(box(0, 0, 10, 10), 45);
    expect(r.rise).toBeCloseTo(5, 3);
    expect(r.volume).toBeCloseTo(500 / 3, 0);
    // a 20 × 10 rectangle at 45°: ∫(20−2t)(10−2t)dt from 0 to 5 = W²(L−W)/4 + W³/6
    const s = hipRoofVolume(box(0, 0, 20, 10), 45);
    expect(s.rise).toBeCloseTo(5, 3);
    expect(s.volume).toBeCloseTo(250 + 1000 / 6, 0);
  });
});

describe("feasibility", () => {
  it("works out floors from height when not set", () => {
    expect(volumeFloors({ height: 9 }, 3)).toEqual({ floors: 3, fromHeight: true });
    expect(volumeFloors({ height: 10 }, 3)).toEqual({ floors: 3, fromHeight: true });
    expect(volumeFloors({ height: 2 }, 3)).toEqual({ floors: 1, fromHeight: true });
    expect(volumeFloors({ height: 9, floors: 4 }, 3)).toEqual({ floors: 4, fromHeight: false });
  });

  it("computes GFA, FAR, coverage, open space and volume from the footprints", () => {
    const a = building(box(10, 10, 30, 22), { floors: 5, height: 15, roof: "flat" }); // 240 m² × 5
    const b = building(box(34, 10, 44, 30), { floors: 3, height: 9, roof: "flat", use: "office" }); // 200 m² × 3
    const m = computeMetrics(site([a, b]));
    expect(m.gfa).toBeCloseTo(1800, 6);
    expect(m.footprint).toBeCloseTo(440, 6);
    expect(m.coverage).toBeCloseTo(0.22, 9);
    expect(m.far).toBeCloseTo(0.9, 9);
    expect(m.openSpace).toBeCloseTo(1560, 6);
    expect(m.volume).toBeCloseTo(240 * 15 + 200 * 9, 6);
    expect(m.resGfa).toBeCloseTo(1200, 6);
    expect(m.nonResGfa).toBeCloseTo(600, 6);
    expect(m.net).toBeCloseTo(1200 * 0.8 + 600 * 0.85, 6);
    expect(m.buildings).toBe(2);
    expect(m.maxHeight).toBe(15);
    expect(m.avgHeight).toBeCloseTo((240 * 15 + 200 * 9) / 440, 9);
  });

  it("counts stepped buildings floor by floor and projects them for coverage", () => {
    const podium = building(box(10, 10, 40, 30), { floors: 2, height: 9, use: "retail", ftf: 4.5, roof: "flat" }); // 600 × 2
    const tower = building(box(15, 15, 30, 25), { floors: 10, height: 30, base: 9, roof: "flat" }); // 150 × 10
    const m = computeMetrics(site([podium, tower]));
    expect(m.gfa).toBeCloseTo(1200 + 1500, 6);
    expect(m.footprint).toBeCloseTo(600, 6);
    expect(m.buildings).toBe(1);
    expect(m.maxHeight).toBe(39);
    expect(m.overlaps).toHaveLength(0);
    const v = m.volumes.find((x) => x.id === tower.id)!;
    expect(v.firstLevel).toBe(3);
    expect(v.topLevel).toBe(13);
    expect(m.floors.filter((f) => f.volume === v.name)).toHaveLength(10);
    expect(m.floors.find((f) => f.volume === v.name)!.elevation).toBe(9);
  });

  it("warns about volumes counted twice", () => {
    const a = building(box(0, 0, 10, 10), { floors: 3, height: 9 });
    const b = building(box(5, 5, 15, 15), { floors: 3, height: 9 });
    const m = computeMetrics(site([a, b]));
    expect(m.overlaps).toEqual([[a.id, b.id]]);
    const c = checkRules({ metrics: m, parcel: site([]).parcel, parcelRules: NO_RULES, preset: "generic", rules: DEFAULT_MASSING.rules, zones: [] });
    expect(c.results.find((r) => r.id === "overlap")?.status).toBe("warn");
  });

  it("splits dwellings by the mix without claiming more than the net area", () => {
    const u = splitUnits(1000, DEFAULT_MIX);
    const area = u.reduce((s, c, i) => s + c * DEFAULT_MIX[i].area, 0);
    expect(area).toBeLessThanOrEqual(1000);
    expect(u.reduce((s, c) => s + c, 0)).toBeGreaterThanOrEqual(14);
    expect(splitUnits(0, DEFAULT_MIX)).toEqual([0, 0, 0, 0, 0]);
    expect(splitUnits(100, [{ id: "a", name: "A", area: 50, share: 1 }])).toEqual([2]);
  });

  it("counts dwellings per residential floor and parking", () => {
    const res = building(box(10, 10, 30, 22), { floors: 4, height: 12, roof: "flat" }); // 240 m², net 192 per floor
    const shop = building(box(32, 10, 42, 30), { floors: 1, height: 4.5, use: "retail", roof: "flat" }); // 200 m²
    const park = makeElement("parking", layer, [[0, 0], [25, 0]], { bay: 2.5, depth: 5, side: 1, parkAngle: 90 });
    const m = computeMetrics(site([res, shop, park]));
    const perFloor = splitUnits(192, DEFAULT_MIX).reduce((s, c) => s + c, 0);
    expect(m.units).toBe(perFloor * 4);
    expect(m.parkingSurface).toBe(10);
    expect(m.parkingRequired).toBe(Math.ceil(m.units * 1 + 2 * 1.5));
    expect(m.density).toBeCloseTo(m.units / 0.2, 9);
  });

  it("splits mixed use into non-residential and residential floors", () => {
    const mixed = building(box(0, 0, 20, 10), { floors: 5, height: 16, use: "mixed", groundFloors: 2, roof: "flat" });
    const m = computeMetrics(site([mixed], null));
    expect(m.resGfa).toBeCloseTo(600, 6);
    expect(m.nonResGfa).toBeCloseTo(400, 6);
    expect(m.floors.filter((f) => f.use === "residential")).toHaveLength(3);
    expect(m.far).toBeNull();
    expect(m.coverage).toBeNull();
  });

  it("checks the parcel rules, setbacks, zones, separation and targets", () => {
    const tall = building(box(10, 10, 30, 22), { floors: 10, height: 30, roof: "flat" });
    const edge = building(box(40, 10, 48, 30), { floors: 2, height: 6, roof: "flat" }); // into the 5 m setback
    const zone = makeElement("polygon", layer, box(44, 0, 50, 40), { role: "zone", zone: "nobuild" });
    const hz = makeElement("polygon", layer, box(0, 0, 25, 40), { role: "zone", zone: "height", height: 20 });
    const m = computeMetrics(site([tall, edge]));
    const c = checkRules({
      metrics: m, parcel: site([]).parcel, preset: "georgia",
      parcelRules: { coverage: 0.2, far: 1.2, green: 0.4, maxHeight: 25, maxFloors: 8 },
      rules: { minSeparation: 12, maxFootprint: 200, maxDensity: 100, parking: true }, zones: [zone, hz],
    });
    const by = Object.fromEntries(c.results.map((r) => [r.id, r]));
    expect(by.height.status).toBe("fail");
    expect(by.height.volumes).toEqual([tall.id]);
    expect(by.floors.status).toBe("fail");
    expect(by.far.label).toBe("K-2 (floor area)");
    expect(by.far.status).toBe("fail"); // 2400 + 320 = 2720 > 2400
    expect(by.coverage.status).toBe("ok"); // 400 m² ≤ 400 m²
    expect(by.setbacks.status).toBe("fail");
    expect(by.setbacks.volumes).toEqual([edge.id]);
    expect(by.separation.status).toBe("fail"); // 40 − 30 = 10 m < 12 m
    expect(by.separation.value).toBe("10 m");
    expect(by.footprint.status).toBe("fail");
    expect(by[`zone-${zone.id}`].status).toBe("fail");
    expect(by[`zone-${hz.id}`].status).toBe("fail");
    expect(by.green.status).toBe("warn");
    expect(c.flags[tall.id]).toContain("Height limit");
    const t = checkTargets(m, { gfa: 2000, units: 1000, far: null, residential: 0.5 });
    expect(t.map((x) => x.met)).toEqual([true, false, true]);
  });
});

describe("typologies", () => {
  it("every typology makes valid volumes with its defaults", () => {
    for (const k of TYPOLOGIES) {
      const parts = typologyParts(k, TYPOLOGY_DEFS[k].defaults, DEFAULT_ASSUMPTIONS);
      expect(parts.length).toBeGreaterThan(0);
      for (const p of parts) expect(multiArea([[cleanRing(p.pts)]])).toBeGreaterThan(10);
      const els = makeTypology(k, TYPOLOGY_DEFS[k].defaults, [100, 50], 30, layer, DEFAULT_ASSUMPTIONS);
      expect(els.every((e) => e.role === "building" && e.typo?.kind === k)).toBe(true);
    }
  });
  it("a perimeter block's wings do not overlap and enclose a courtyard", () => {
    const parts = typologyParts("perimeter", { w: 60, d: 50, depth: 12, floors: 5 }, DEFAULT_ASSUMPTIONS);
    const u = union(parts.map((p) => p.pts));
    expect(multiArea(u)).toBeCloseTo(60 * 50 - 36 * 26, 6);
    expect(parts.reduce((s, p) => s + multiArea([[p.pts]]), 0)).toBeCloseTo(60 * 50 - 36 * 26, 6);
  });
  it("a tower on a podium is stacked at the podium's height", () => {
    const parts = typologyParts("tower", { w: 20, d: 20, floors: 10, podium: 1, pw: 40, pd: 30, pfloors: 2 }, DEFAULT_ASSUMPTIONS);
    expect(parts[1].base).toBe(2 * DEFAULT_ASSUMPTIONS.ftf.retail);
  });
  it("rebuilds where it stands after being moved and turned", () => {
    const els = makeTypology("lamella", { l: 60, d: 12, floors: 6 }, [100, 50], 30, layer, DEFAULT_ASSUMPTIONS);
    const placed = typologyPlacement(els, DEFAULT_ASSUMPTIONS)!;
    expect(placed.exact).toBe(true);
    const r = rebuildTypology(els, { l: 80 }, layer, DEFAULT_ASSUMPTIONS)!;
    expect(r.exact).toBe(true);
    expect(r.elements[0].id).toBe(els[0].id);
    expect(multiArea([[cleanRing(r.elements[0].pts)]])).toBeCloseTo(80 * 12, 1);
    const c = (e: PlanElement) => e.pts.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
    expect(c(r.elements[0])[0]).toBeCloseTo(100, 2);
    expect(c(r.elements[0])[1]).toBeCloseTo(50, 2);
    expect(toCustom(r.elements).every((e) => !e.typo)).toBe(true);
  });
  it("keeps floors, use and floor height changed on a volume when its typology is rebuilt", () => {
    const els = makeTypology("tower", { w: 20, d: 20, floors: 10, podium: 1, pw: 40, pd: 30, pfloors: 2 }, [0, 0], 0, layer, DEFAULT_ASSUMPTIONS);
    const edited = els.map((e) => (e.typo?.part === 1 ? { ...e, floors: 14, ftf: 3.2, height: 44.8 } : e));
    const r = rebuildTypology(edited, { w: 24 }, layer, DEFAULT_ASSUMPTIONS)!;
    const t = r.elements.find((e) => e.typo?.part === 1)!;
    expect(t.floors).toBe(14);
    expect(t.ftf).toBe(3.2);
    expect(t.height).toBeCloseTo(44.8, 6);
    expect(multiArea([[cleanRing(t.pts)]])).toBeCloseTo(24 * 20, 6);
    // the podium was not touched, so it follows the parameters
    const p = r.elements.find((e) => e.typo?.part === 0)!;
    expect(p.floors).toBe(2);
  });
  it("rebuilding row houses with fewer houses drops the extra parts", () => {
    const els = makeTypology("rowhouses", { count: 6, w: 6, d: 10, floors: 3 }, [0, 0], 0, layer, DEFAULT_ASSUMPTIONS);
    const r = rebuildTypology(els, { count: 4 }, layer, DEFAULT_ASSUMPTIONS)!;
    expect(r.elements).toHaveLength(4);
    expect(new Set(r.elements.map((e) => e.group)).size).toBe(1);
  });
  it("stays a valid plan after saving", () => {
    const els = makeTypology("urban", TYPOLOGY_DEFS.urban.defaults, [0, 0], 15, layer, DEFAULT_ASSUMPTIONS);
    const plan = normalizePlan({ ...DEFAULT_SETTINGS.plan, elements: els });
    expect(plan.elements).toHaveLength(els.length);
    expect(volumesOf(plan.elements, DEFAULT_ASSUMPTIONS).some((v) => v.base > 0)).toBe(true);
  });
});

describe("scenarios", () => {
  const withPlan = (elements: PlanElement[]): Settings => ({ ...DEFAULT_SETTINGS, plan: { ...DEFAULT_SETTINGS.plan, elements } });
  it("keeps each scenario's buildings and swaps them on switching", () => {
    const a = building(box(0, 0, 10, 10), { floors: 3, height: 9 });
    const locked = building(box(20, 0, 30, 10), { floors: 2, height: 6, locked: true });
    const tree = makeElement("tree", DEFAULT_LAYERS[2], [[5, 20]], { r: 3 });
    let s = withPlan([a, locked, tree]);
    const added = addScenario(s, nextScenarioName(s.massing.scenarios), false)!;
    expect(added.settings.massing.scenarios.map((x) => x.name)).toEqual(["Scenario A", "Scenario B"]);
    s = switchScenario(added.settings, added.id);
    expect(s.massing.active).toBe(added.id);
    expect(s.plan.elements.map((e) => e.id).sort()).toEqual([locked.id, tree.id].sort());
    expect(s.massing.scenarios[0].buildings.map((e) => e.id)).toEqual([a.id]);
    expect(scenarioVolumes(s, "base").map((e) => e.id).sort()).toEqual([a.id, locked.id].sort());
    const b = building(box(0, 20, 20, 30), { floors: 6, height: 18 });
    s = { ...s, plan: { ...s.plan, elements: [...s.plan.elements, b] } };
    s = switchScenario(s, "base");
    expect(s.plan.elements.map((e) => e.id).sort()).toEqual([a.id, locked.id, tree.id].sort());
    expect(s.massing.scenarios[1].buildings.map((e) => e.id)).toEqual([b.id]);
    // survives a save
    expect(settingsSchema.safeParse(s).success).toBe(true);
    const back = normalizeSettings(JSON.parse(JSON.stringify(s)));
    expect(back.massing.scenarios[1].buildings).toHaveLength(1);
    expect(back.plan.elements).toHaveLength(3);
  });
  it("duplicates, renames and deletes scenarios", () => {
    const a = building(box(0, 0, 10, 10), { floors: 3, height: 9 });
    let s = withPlan([a]);
    const d = duplicateScenario(s, "base")!;
    s = d.settings;
    const copy = s.massing.scenarios.find((x) => x.id === d.id)!;
    expect(copy.name).toBe("Scenario A copy");
    expect(copy.buildings).toHaveLength(1);
    expect(copy.buildings[0].id).not.toBe(a.id);
    s = renameScenario(s, d.id, "  Taller option  ");
    expect(s.massing.scenarios[1].name).toBe("Taller option");
    s = deleteScenario(s, "base");
    expect(s.massing.scenarios).toHaveLength(1);
    expect(s.massing.active).toBe(d.id);
    expect(s.plan.elements.map((e) => e.id)).toEqual([copy.buildings[0].id]);
    expect(deleteScenario(s, d.id)).toBe(s);
  });
  it("normalises stored massing settings without losing good parts", () => {
    const m = normalizeMassing({ scenarios: [{ id: "x", name: "Good", buildings: [{ broken: true }], mix: [{ id: "a", name: "A", area: 40, share: 1 }], assumptions: { parkingPerUnit: 2, ftf: { residential: 3.2 } } }, { id: "!", name: "" }], active: "missing", view: { colorBy: "nope" } });
    expect(m.scenarios).toHaveLength(1);
    expect(m.active).toBe("x");
    expect(m.scenarios[0].assumptions.parkingPerUnit).toBe(2);
    expect(m.scenarios[0].assumptions.ftf.residential).toBe(3.2);
    expect(m.scenarios[0].assumptions.ftf.office).toBe(3.6);
    expect(m.view).toEqual(DEFAULT_MASSING.view);
    expect(normalizeMassing(undefined).scenarios).toHaveLength(1);
    // old projects without massing settings keep their plan
    const old = normalizeSettings({ ...DEFAULT_SETTINGS, massing: undefined, plan: { ...DEFAULT_SETTINGS.plan, elements: [building(rectAt(0, 0, 10, 10), { height: 9 })] } });
    expect(old.plan.elements).toHaveLength(1);
    expect(old.massing.scenarios[0].name).toBe("Scenario A");
  });
});
