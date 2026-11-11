import { describe, expect, it } from "vitest";
import { buildDiagram, DIAGRAMS, noiseAt, shadowPolys, siteFigures, terrainDiagram, walkDistances, type DiagramOptions, type DPrim } from "@/lib/geo/analysis";
import { heightSampler } from "@/lib/geo/scene";
import { Projector } from "@/lib/geo/projection";
import { normalizeOverpass } from "@/lib/geo/osm";
import type { Scene } from "@/lib/geo/scene";
import { buildScene } from "@/lib/geo/scene";
import { autoWalkMinutes, DEFAULT_SETTINGS, defaultRadius, maxRadius, normalizeSettings } from "@/lib/settings";
import { latin, niceLength, wrap } from "@/lib/client/paper";
import { cardPage, pagePdf, pageSvg, sheetPage } from "@/components/studio/analysis/card";
import { shadowSuns, upcoming } from "@/components/studio/analysis/options";
import { AREA, syntheticFeatures, syntheticGrid } from "./helpers";
import { roseRings, WIND_BANDS, WIND_COLORS, windClimate, windRose } from "@/lib/geo/wind";

/** Two years of hourly wind: mostly from the west (270°) at 5 m/s, sometimes from the east at 1 m/s, some calm hours. */
function sampleWind() {
  const time: string[] = [], speed: (number | null)[] = [], dir: (number | null)[] = [];
  const t0 = Date.parse("2024-01-01T00:00Z");
  for (let h = 0; h < 2 * 8760; h++) {
    time.push(new Date(t0 + h * 3600e3).toISOString().slice(0, 16));
    const k = h % 10;
    speed.push(k === 9 ? 0.2 : k >= 7 ? 1 : k === 6 ? null : 5);
    dir.push(k >= 7 ? 90 : 270);
  }
  return windClimate(time, speed, dir, 41.7, 44.8, "test records");
}

const OPTS: DiagramOptions = { radius: 280, walkSpeed: 4.8, walkMinutes: [5, 10, 15], suns: [{ azimuth: 200, altitude: 30, label: "12:00" }, { azimuth: 140, altitude: 20, label: "09:00" }], wind: { climate: sampleWind(), season: "year" }, sunHours: { dates: ["2026-03-21"], label: "March 21, 2026", min: 2, trees: true } };

function lineScene(lines: Scene["lines"]): Scene {
  return { lines, buildings: [], solids: [], areas: [], trees: [], standTrees: [], bridges: [], contours: [], labels: [] } as unknown as Scene;
}

describe("site analysis diagrams", () => {
  const scene = buildScene(AREA, syntheticGrid(), syntheticFeatures(), DEFAULT_SETTINGS);
  const heightAt = heightSampler(syntheticGrid(), new Projector(AREA));

  it("draws every diagram with a legend and a faded context", () => {
    for (const kind of DIAGRAMS) {
      const d = buildDiagram(scene, kind, OPTS, heightAt);
      expect(d.kind).toBe(kind);
      expect(d.radius).toBe(280);
      expect(d.legend.length).toBeGreaterThan(0);
      expect(d.context.length).toBeGreaterThan(0);
      if (kind !== "sketch") expect(d.prims.length).toBeGreaterThan(0);
    }
    const fig = buildDiagram(scene, "figure", OPTS);
    expect(fig.prims.every((p) => p.t === "poly" && p.fill === "#111111")).toBe(true);
    expect(fig.prims.length).toBe(scene.buildings.length);
  });

  it("colours buildings by height and counts the mapped ones", () => {
    const d = buildDiagram(scene, "heights", OPTS);
    const fills = d.prims.filter((p): p is Extract<DPrim, { t: "poly" }> => p.t === "poly").map((p) => p.fill);
    // the 12 m house and the 4-floor block are mapped; the third building has no height
    expect(fills).toContain("#f8b48a");
    expect(fills).toContain("#ececec");
    expect(d.note).toMatch(/2 of 3 buildings/);
  });

  it("measures walking distances along the street network", () => {
    const s = lineScene([
      { id: "a", kind: "road", cls: "residential", pts: [[-500, 0], [-100, 0], [0, 0], [200, 0], [500, 0]] },
      { id: "b", kind: "road", cls: "footway", pts: [[200, -300], [200, 0], [200, 300]] },
      { id: "m", kind: "road", cls: "motorway", pts: [[0, -50], [0, 50]] },
    ]);
    const w = walkDistances(s, [0, 10]);
    const at = (x: number, y: number) => w.dist[w.pts.findIndex((p) => p[0] === x && p[1] === y)];
    expect(at(-500, 0)).toBeCloseTo(500, 6);
    expect(at(200, 300)).toBeCloseTo(500, 6);
    // motorways are not walkable
    expect(w.pts.some((p) => p[0] === 0 && p[1] === 50)).toBe(false);
    const d = buildDiagram(s, "walk", { ...OPTS, walkSpeed: 6, walkMinutes: [2, 4] });
    expect(d.legend.map((l) => l.label)).toEqual(["Up to 2 min walk", "2–4 min walk", "Further", "Start"]);
    const mark = d.prims.find((p) => p.t === "mark");
    expect(mark && mark.t === "mark" && Math.hypot(mark.x, mark.y)).toBeLessThan(1);
  });

  it("models road noise falling off with distance", () => {
    const e = 10 ** (70 / 10);
    const road = [{ ax: -5000, ay: 0, bx: 5000, by: 0, e }];
    expect(noiseAt(0, 10, road)).toBeCloseTo(70, 1);
    // 4.5 dB less for each doubling of the distance
    expect(noiseAt(0, 20, road)).toBeCloseTo(65.5, 0);
    // a short stretch seen from far away is much quieter than a long road
    expect(noiseAt(0, 200, [{ ax: -10, ay: 0, bx: 10, by: 0, e }])).toBeLessThan(noiseAt(0, 200, road) - 10);
    const d = buildDiagram(scene, "noise", OPTS);
    const dots = d.prims.find((p) => p.t === "dots");
    expect(dots && dots.t === "dots" && dots.color.length).toBeGreaterThan(50);
    if (dots && dots.t === "dots") {
      expect(Math.max(...dots.color)).toBeLessThan(dots.palette.length);
      // no dots inside the test house (−10…10, −15…15)
      for (let i = 0; i < dots.xy.length; i += 2) expect(Math.abs(dots.xy[i]) < 10 && Math.abs(dots.xy[i + 1]) < 15).toBe(false);
    }
  });

  it("casts shadows away from the sun", () => {
    const sq: [number, number][] = [[-5, -5], [5, -5], [5, 5], [-5, 5]];
    const polys = shadowPolys([sq], 10, 180, 45, 1000);
    const moved = polys[polys.length - 1][0];
    expect(Math.max(...moved.map((p) => p[1]))).toBeCloseTo(15, 6);
    expect(Math.max(...moved.map((p) => Math.abs(p[0])))).toBeCloseTo(5, 6);
    expect(shadowPolys([sq], 10, 180, 0.2, 1000)).toEqual([]);
    const d = buildDiagram(scene, "shadow", { ...OPTS, when: "December 21, 2026" });
    expect(d.legend[0].label).toBe("Shadow at 12:00");
    expect(d.legend[1].label).toBe("Shadow at 09:00");
    expect(d.note).toMatch(/^December 21, 2026/);
  });

  it("maps hours of direct sun with the share of open ground over the threshold", () => {
    const d = buildDiagram(scene, "sunhours", OPTS, heightAt);
    expect(d.title).toBe("Sun hours");
    expect(d.legend.some((l) => / h/.test(l.label))).toBe(true);
    expect(d.legend.at(-1)?.label).toBe("Building");
    expect(d.note).toMatch(/March 21, 2026\. Open ground gets .* of direct sun that day .*% of it gets at least 2 h/);
    expect(d.note).toMatch(/Clear sky/);
    // a year average says so; without a date nothing is computed
    const year = buildDiagram(scene, "sunhours", { ...OPTS, sunHours: { dates: ["2026-01-21", "2026-07-21"], label: "Average", min: 3, trees: false } }, heightAt);
    expect(year.note).toMatch(/a day on average/);
    expect(year.note).not.toMatch(/tree crowns/);
    expect(buildDiagram(scene, "sunhours", { ...OPTS, sunHours: null }, heightAt).prims).toHaveLength(0);
  });

  it("reads land use, building use and building age from OpenStreetMap", () => {
    const ring = (x: number) => ({ type: "way" as const, geometry: [[44.80, 41.70], [44.801, 41.70], [44.801, 41.701], [44.80, 41.70]].map(([lon, lat]) => ({ lon: lon + x, lat })) });
    const f = normalizeOverpass([
      { id: 1, tags: { landuse: "residential" }, ...ring(0) },
      { id: 2, tags: { landuse: "forest" }, ...ring(0.01) },
      { id: 3, tags: { amenity: "school" }, ...ring(0.02) },
      { id: 4, tags: { building: "yes", amenity: "hospital", start_date: "circa 1936" }, ...ring(0.03) },
      { id: 5, tags: { building: "yes", shop: "bakery", "building:levels": "3" }, ...ring(0.04) },
    ]);
    expect(f.map((x) => [x.kind, x.cls])).toEqual([["landuse", "residential"], ["vegetation", "forest"], ["landuse", "school"], ["building", "yes"], ["building", "yes"]]);
    expect(f[3]).toMatchObject({ use: "hospital", year: 1936 });
    expect(f[4]).toMatchObject({ use: "retail", levels: 3 });
  });

  it("colours buildings by use and age, saying how many are mapped", () => {
    const s = { ...scene, buildings: scene.buildings.map((b, k) => ({ ...b, ...(k === 1 ? { use: "school", year: 1965 } : {}) })) };
    const use = buildDiagram(s, "use", OPTS);
    expect(use.legend.map((l) => l.label)).toEqual(["Residential", "School / University", "Use not mapped"]);
    expect(use.note).toMatch(/2 of 3 buildings near the centre have a use mapped/);
    const age = buildDiagram(s, "age", OPTS);
    expect(age.legend.map((l) => l.label)).toEqual(["1946–1970", "Year not mapped"]);
    expect(age.note).toMatch(/1 of 3 buildings/);
  });

  it("maps elevation, slope and aspect from the terrain", () => {
    const el = terrainDiagram(scene, "elevation", 250, heightAt);
    expect(el.legend!.length).toBeGreaterThan(2);
    expect(el.legend![0].label).toMatch(/^\d+–\d+ m$/);
    // the synthetic hill rises towards the north-east: the slope faces away from it on every side
    const sl = terrainDiagram(scene, "slope", 250, heightAt);
    expect(sl.legend!.length).toBeGreaterThan(1);
    const flat = terrainDiagram(scene, "slope", 250, () => 500);
    expect(flat.legend!.map((l) => l.label)).toEqual(["0–2 % (flat)"]);
    const tilted = terrainDiagram(scene, "aspect", 250, (x) => 500 - x * 0.2);
    // the ground falls to the east
    expect(tilted.legend!.map((l) => l.label)).toEqual(["Facing east"]);
  });

  it("works out coverage, floor area and green share inside the frame", async () => {
    const b = (x: number, y: number, levels?: number) => ({ id: `${x}`, cls: "yes", rings: [[[x, y], [x + 20, y], [x + 20, y + 20], [x, y + 20]]] as [number, number][][], base: 0, height: 9, tagged: !!levels, ground: 0, minHeight: 0, ...(levels ? { levels } : {}) });
    const s = { ...lineScene([{ id: "r", kind: "road" as const, cls: "residential", pts: [[-100, 0], [100, 0]] as [number, number][] }]), buildings: [b(0, 10, 4), b(-50, 10)], areas: [{ id: "g", kind: "vegetation" as const, cls: "park", rings: [[[-100, -100], [100, -100], [100, -50], [-100, -50]]] as [number, number][][] }] };
    const f = await siteFigures(s, 100, true, 3);
    expect(f.frameArea).toBe(40_000);
    expect(f.footprint).toBeCloseTo(800, 6);
    expect(f.coverage).toBeCloseTo(0.02, 6);
    // 4 mapped floors, and 9 m ÷ 3 m = 3 estimated
    expect(f.floorArea).toBeCloseTo(400 * 4 + 400 * 3, 6);
    expect(f.mappedShare).toBe(0.5);
    expect(f.green).toBeCloseTo(10_000, 3);
    expect(f.roads).toBeCloseTo(200, 6);
    const round = await siteFigures(s, 100, false, 3);
    expect(round.frameArea).toBeCloseTo(Math.PI * 10_000, -2);
  });

  it("finds the shadow times and the coming season", () => {
    const suns = shadowSuns("2026-12-21", "noon", true, 41.7, 44.8, "Asia/Tbilisi");
    expect(suns).toHaveLength(3);
    expect(suns[0].label).toMatch(/^1[23]:\d\d \(solar noon\)$/);
    expect(suns[0].azimuth).toBeCloseTo(180, 0);
    expect(suns[0].altitude).toBeGreaterThan(23);
    expect(suns[1].altitude).toBeLessThan(suns[0].altitude);
    expect(upcoming(["2026-03-20", "2026-06-21", "2026-09-23", "2026-12-21", "2027-03-20"], "2026-11-08")).toBe("2026-12-21");
  });
});

describe("analysis cards", () => {
  const scene = buildScene(AREA, syntheticGrid(), syntheticFeatures(), DEFAULT_SETTINGS);
  const info = { site: "Test site — თბილისი", lat: 41.7, lng: 44.8 };

  it("lays out one diagram with its legend, scale and clipping", async () => {
    const d = buildDiagram(scene, "streets", OPTS);
    const page = cardPage(d, info, "A3");
    expect([page.W, page.H]).toEqual([420, 297]);
    const svg = pageSvg(page);
    expect(svg).toContain("<clipPath");
    expect(svg).toContain("radialGradient");
    expect(svg).toContain("Streets and green");
    for (const l of d.legend) expect(svg).toContain(l.label.replace(/&/g, "&amp;"));
    expect(svg).toContain("Radius 280 m");
    const pdf = await pagePdf(page, "Test");
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
  });

  it("frames a diagram in a square", () => {
    const sq = buildDiagram(scene, "noise", { ...OPTS, shape: "square" });
    const round = buildDiagram(scene, "noise", OPTS);
    const count = (d: typeof sq) => { const p = d.prims.find((x) => x.t === "dots"); return p && p.t === "dots" ? p.color.length : 0; };
    // the corners of the square get dots too
    expect(count(sq)).toBeGreaterThan(count(round) * 1.15);
    const svg = pageSvg(cardPage(sq, info, "A3"));
    expect(svg).toContain("<rect x=");
    expect(svg).toContain("linearGradient");
    expect(svg).toContain("Square 560 × 560 m");
    expect(svg).not.toContain("#d12b4b\"");
  });

  it("puts every diagram on one sheet", () => {
    const ds = DIAGRAMS.map((k) => buildDiagram(scene, k, OPTS));
    const page = sheetPage(ds, info, "A4", null, ["Road noise: an estimate."]);
    expect(page.W).toBe(297);
    const svg = pageSvg(page);
    for (const d of ds) expect(svg).toContain(d.title);
    expect(svg).toContain("Road noise: an estimate.");
  });

  it("romanises Georgian for the PDF fonts and wraps text", () => {
    expect(latin("თბილისი, ვაკე")).toBe("tbilisi, vake");
    expect(latin("Café — 5 m")).toBe("Cafe - 5 m");
    expect(niceLength(137)).toBe(100);
    expect(niceLength(260)).toBe(200);
    const lines = wrap("one two three four five six seven eight nine ten", 3, 20);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe("one two three four five six seven eight nine ten");
  });

  it("chooses a radius that fits the area", () => {
    expect(maxRadius(800, 600)).toBe(300);
    expect(defaultRadius(800, 600)).toBe(240);
    expect(defaultRadius(15000, 10000)).toBe(4000);
    expect(normalizeSettings({}).analysis.kind).toBe("figure");
    expect(normalizeSettings({}).analysis.sheetKinds).toContain("landuse");
    expect(normalizeSettings({ analysis: { radius: 500 } }).analysis).toMatchObject({ radius: 500, walkMinutes: null });
    // automatic walking bands reach about the edge of the circle
    expect(autoWalkMinutes(320, 4.8)).toEqual([2, 4, 6]);
    expect(autoWalkMinutes(1000, 4.8)).toEqual([5, 10, 15]);
    expect(autoWalkMinutes(4000, 4.8)).toEqual([20, 40, 60]);
  });
});


describe("wind rose", () => {
  it("counts hours by direction, speed band and month, and sums seasons", () => {
    const c = sampleWind();
    expect(c.years).toEqual([2024, 2025]);
    const all = c.hours.reduce((a, b) => a + b, 0);
    expect(all).toBe(Math.round(2 * 8760 * 0.9)); // one hour in ten has no speed
    const r = windRose(c, "year");
    // west (index 12) at 5 m/s is band 4–6 (index 2); east (index 4) at 1 m/s is band 0.5–2 (index 0)
    expect(r.freq[12][2]).toBeCloseTo(6 / 9, 2);
    expect(r.freq[4][0]).toBeCloseTo(2 / 9, 2);
    expect(r.calm).toBeCloseTo(1 / 9, 2);
    expect(r.prevailing.dir).toBe(12);
    expect(r.meanSpeed).toBeCloseTo((6 * 5 + 2 * 1 + 0.2) / 9, 2);
    const summer = windRose(c, "jja");
    expect(summer.hours).toBeLessThan(r.hours / 3);
    expect(summer.prevailing.dir).toBe(12);
    expect(roseRings(0.667)).toEqual({ step: 0.2, outer: 0.8 });
    expect(roseRings(0.12).step).toBe(0.025);
  });

  it("draws petals pointing where the wind comes from, with a band legend and the source", () => {
    const scene = buildScene(AREA, syntheticGrid(), syntheticFeatures(), DEFAULT_SETTINGS);
    const d = buildDiagram(scene, "wind", OPTS);
    expect(d.legend.map((l) => l.color).slice(0, WIND_BANDS.length)).toEqual(WIND_COLORS);
    expect(d.legend.at(-1)?.label).toMatch(/Calm, under 0.5 m\/s: 11 %/);
    expect(d.note).toMatch(/Mostly from the W/);
    expect(d.note).toMatch(/test records/);
    const petals = d.prims.filter((p): p is Extract<DPrim, { t: "poly" }> => p.t === "poly" && WIND_COLORS.includes(p.fill ?? ""));
    expect(petals.length).toBe(2);
    const west = petals.find((p) => p.fill === WIND_COLORS[2])!;
    const xs = west.rings[0].map((q) => q[0]);
    expect(Math.min(...xs)).toBeLessThan(-200); // reaches out to the west
    expect(Math.max(...west.rings[0].map((q) => Math.hypot(q[0], q[1])))).toBeLessThanOrEqual(280 * 0.9 + 1e-6);
    const none = buildDiagram(scene, "wind", { ...OPTS, wind: null });
    expect(none.note).toMatch(/have not loaded/);
  });
});


describe("sheet sizes", () => {
  it("lays out A2 and A1 sheets with line weights that grow with the paper", () => {
    const scene = buildScene(AREA, syntheticGrid(), syntheticFeatures(), DEFAULT_SETTINGS);
    const d = buildDiagram(scene, "shadow", OPTS);
    const info = { site: "Test", lat: 41.7, lng: 44.8 };
    const a3 = cardPage(d, info, "A3"), a1 = cardPage(d, info, "A1"), a2 = sheetPage([d, d], info, "A2");
    expect([a1.W, a1.H]).toEqual([841, 594]);
    expect([a2.W, a2.H]).toEqual([594, 420]);
    const outline = (p: typeof a3) => p.prims.find((q) => q.t === "path" && q.stroke === "#3c4048") as { width: number } | undefined;
    expect(outline(a1)!.width / outline(a3)!.width).toBeCloseTo(841 / 420, 2);
  });
});
