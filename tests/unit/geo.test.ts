import { describe, expect, it } from "vitest";
import { clipPolyline, levelsFor, placeLabels, polylineLength, simplify, traceContours } from "@/lib/geo/contours";
import { clipRing, pointInPolygon, ringArea } from "@/lib/geo/clip";
import { blitTerrariumTile, emptyGrid, fillGaps, flattenWater, gaussianBlur, sampleAt, terrariumHeight } from "@/lib/geo/dem";
import { latToPy, lngToPx, metresPerPixel, pickDemZoom, pxToLng, pyToLat } from "@/lib/geo/mercator";
import { extrudePolygon, sampleTerrain, terrainMesh } from "@/lib/geo/mesh";
import { assembleRings, buildingHeight, buildingMinHeight, normalizeOverpass, overpassQuery, parseLength } from "@/lib/geo/osm";
import { Projector, utmFor } from "@/lib/geo/projection";
import { buildScene, heightSampler, MAX_STAND_TREES } from "@/lib/geo/scene";
import { computeSection, insideIntervals } from "@/lib/geo/section";
import { DEFAULT_SETTINGS, normalizeSettings, areaSchema } from "@/lib/settings";
import { sceneToGeoJson } from "@/lib/export/geojson";
import { buildModel } from "@/lib/export/model";
import type { OsmFeature } from "@/lib/geo/types";
import { AREA, at, hillHeight, syntheticFeatures, syntheticGrid } from "./helpers";

describe("mercator", () => {
  it("round-trips lon/lat through pixel space", () => {
    for (const [lng, lat] of [[44.8, 41.7], [-122.4, 37.8], [151.2, -33.9]]) {
      expect(pxToLng(lngToPx(lng, 15), 15)).toBeCloseTo(lng, 9);
      expect(pyToLat(latToPy(lat, 15), 15)).toBeCloseTo(lat, 9);
    }
  });
  it("picks a zoom that keeps the grid near the target size", () => {
    const z = pickDemZoom(41.7, 1000);
    expect(z).toBe(15);
    expect(pickDemZoom(41.7, 10000, 1200)).toBeLessThan(15);
    expect(metresPerPixel(0, 15)).toBeCloseTo(4.777, 2);
  });
});

describe("projection", () => {
  it("centres the local plane on the area and inverts exactly", () => {
    const p = new Projector(AREA);
    const [x, y] = p.toLocal(...AREA.center);
    expect(Math.abs(x)).toBeLessThan(1e-6);
    expect(Math.abs(y)).toBeLessThan(1e-6);
    const ll = p.toLngLat(123.4, -56.7);
    const back = p.toLocal(ll[0], ll[1]);
    expect(back[0]).toBeCloseTo(123.4, 6);
    expect(back[1]).toBeCloseTo(-56.7, 6);
  });
  it("chooses the UTM zone and outputs sensible coordinates", () => {
    expect(utmFor(44.8, 41.7).epsg).toBe(32638);
    expect(utmFor(-70.6, -33.4).epsg).toBe(32719);
    const p = new Projector(AREA);
    const [E, N] = p.output("utm")(0, 0);
    expect(E).toBeGreaterThan(480000);
    expect(E).toBeLessThan(500000);
    expect(N).toBeGreaterThan(4600000);
    const sw = p.output("local-sw")(-400, -300);
    expect(sw[0]).toBeCloseTo(0, 9);
    expect(sw[1]).toBeCloseTo(0, 9);
    const mc = p.utmMapConversion("local-sw");
    expect(Math.hypot(mc.xAxisAbscissa, mc.xAxisOrdinate)).toBeCloseTo(1, 9);
    expect(mc.scale).toBeGreaterThan(0.999);
    expect(mc.scale).toBeLessThan(1.001);
  });
});

describe("dem", () => {
  it("decodes Terrarium pixels", () => {
    expect(terrariumHeight(128, 0, 0)).toBe(0);
    expect(terrariumHeight(129, 244, 128)).toBeCloseTo(500.5, 6);
  });
  it("blits tiles, fills gaps and samples bilinearly", () => {
    const g = emptyGrid(10, [256, 256, 256 + 300, 256 + 10]);
    const rgba = new Uint8Array(256 * 256 * 4);
    for (let k = 0; k < 256 * 256; k++) { rgba[k * 4] = 128; rgba[k * 4 + 1] = k % 256; }
    blitTerrariumTile(g, { z: 10, x: 1, y: 1 }, rgba);
    expect(g.data[0]).toBe(0);
    expect(g.data[5]).toBe(5);
    expect(Number.isNaN(g.data[299])).toBe(true);
    expect(fillGaps(g)).toBeGreaterThan(0);
    expect(g.data[299]).toBe(255);
    expect(sampleAt(g, 256 + 5.5, 256 + 0.5)).toBeCloseTo(5, 6);
    expect(sampleAt(g, 256 + 5.0, 256 + 0.5)).toBeCloseTo(4.5, 6);
  });
  it("blurs without shifting a linear ramp", () => {
    const g = emptyGrid(10, [0, 0, 40, 40]);
    for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) g.data[j * 40 + i] = i;
    const b = gaussianBlur(g, 2);
    expect(b.data[20 * 40 + 20]).toBeCloseTo(20, 4);
  });
});

describe("contours", () => {
  it("traces closed rings around a cone", () => {
    const g = emptyGrid(10, [0, 0, 101, 101]);
    for (let j = 0; j <= 100; j++) for (let i = 0; i <= 100; i++) g.data[j * 101 + i] = 100 - Math.hypot(i - 50, j - 50);
    const { base, count } = levelsFor(0, 100, 10);
    const lv = traceContours(g, base, 10, count);
    const l90 = lv.find((l) => l.level === 90)!;
    expect(l90.lines).toHaveLength(1);
    expect(l90.lines[0].closed).toBe(true);
    const pts = l90.lines[0].pts;
    const ring: [number, number][] = [];
    for (let k = 0; k < pts.length; k += 2) ring.push([pts[k], pts[k + 1]]);
    expect(polylineLength(ring, true)).toBeGreaterThan(2 * Math.PI * 10 * 0.97);
    expect(polylineLength(ring, true)).toBeLessThan(2 * Math.PI * 10 * 1.03);
    // level 50 touches the grid border: open lines
    const l60 = lv.find((l) => l.level === 60)!;
    expect(l60.lines.every((l) => l.closed)).toBe(true);
  });
  it("clips, simplifies and labels", () => {
    const pieces = clipPolyline([[-5, 0], [5, 0], [5, 20], [-5, 20]], { minX: 0, minY: -1, maxX: 10, maxY: 10 });
    expect(pieces).toHaveLength(1);
    expect(pieces[0][0]).toEqual([0, 0]);
    expect(pieces[0][pieces[0].length - 1]).toEqual([5, 10]);
    expect(simplify([[0, 0], [1, 0.001], [2, 0], [3, 5]], 0.01)).toHaveLength(3);
    const labels = placeLabels([[0, 0], [100, 0]], 40, 10);
    expect(labels.length).toBe(2);
    expect(labels[0].angle).toBe(0);
  });
  it("levels cover the range", () => {
    expect(levelsFor(12.3, 47.9, 5)).toEqual({ base: 15, count: 7 });
    expect(levelsFor(11, 14.5, 5).count).toBe(0);
  });
});

describe("polygons", () => {
  it("clips rings and tests containment", () => {
    const r = clipRing([[-5, -5], [5, -5], [5, 5], [-5, 5]], { minX: 0, minY: 0, maxX: 10, maxY: 10 });
    expect(Math.abs(ringArea(r))).toBeCloseTo(25, 9);
    expect(pointInPolygon(1, 1, [[[0, 0], [4, 0], [4, 4], [0, 4]], [[1.5, 1.5], [2.5, 1.5], [2.5, 2.5], [1.5, 2.5]]])).toBe(true);
    expect(pointInPolygon(2, 2, [[[0, 0], [4, 0], [4, 4], [0, 4]], [[1.5, 1.5], [2.5, 1.5], [2.5, 2.5], [1.5, 2.5]]])).toBe(false);
  });
});

describe("meshes", () => {
  it("builds a watertight terrain solid", () => {
    const t = sampleTerrain({ minX: 0, minY: 0, maxX: 100, maxY: 50 }, 10, (x, y) => x * 0.1 + y * 0.2);
    const m = terrainMesh(t, 1, -5);
    expect(edgesBalanced(m.indices)).toBe(true);
    expect(signedVolume(m.positions, m.indices)).toBeGreaterThan(0);
  });
  it("extrudes polygons with holes into closed prisms", () => {
    const m = extrudePolygon([[[0, 0], [10, 0], [10, 10], [0, 10]], [[3, 3], [6, 3], [6, 6], [3, 6]]], 0, 5);
    expect(edgesBalanced(m.indices)).toBe(true);
    expect(signedVolume(m.positions, m.indices)).toBeCloseTo((100 - 9) * 5, 6);
  });
});

/** Every directed edge must be matched by its reverse exactly once in a closed, consistently oriented mesh. */
export function edgesBalanced(idx: number[]): boolean {
  const m = new Map<string, number>();
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = idx[t + k], b = idx[t + ((k + 1) % 3)];
    m.set(`${a},${b}`, (m.get(`${a},${b}`) ?? 0) + 1);
  }
  for (const [key, n] of m) { const [a, b] = key.split(","); if (m.get(`${b},${a}`) !== n) return false; }
  return true;
}
export function signedVolume(P: number[], idx: number[]): number {
  let v = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    v += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  return v;
}

describe("osm", () => {
  it("builds a bbox query with the requested layers", () => {
    const q = overpassQuery([44.79, 41.69, 44.81, 41.71], ["buildings", "trees"]);
    expect(q).toContain("[bbox:41.6900000,44.7900000,41.7100000,44.8100000]");
    expect(q).toContain('way["building"]');
    expect(q).toContain('node["natural"="tree"]');
    expect(q).not.toContain("highway");
  });
  it("parses heights", () => {
    expect(parseLength("12")).toBe(12);
    expect(parseLength("12.5 m")).toBe(12.5);
    expect(parseLength("40'")).toBeCloseTo(12.192, 3);
    expect(parseLength("tall")).toBeUndefined();
  });
  it("normalises ways, nodes and multipolygon relations", () => {
    const g = (pts: number[][]) => pts.map(([lon, lat]) => ({ lon, lat }));
    const f = normalizeOverpass([
      { type: "way", id: 1, tags: { building: "house", "building:levels": "3" }, geometry: g([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]) },
      { type: "way", id: 2, tags: { highway: "residential", name: "A" }, geometry: g([[0, 0], [2, 2]]) },
      { type: "node", id: 3, lat: 1, lon: 2, tags: { natural: "tree", height: "9" } },
      { type: "way", id: 4, tags: { natural: "water" }, geometry: g([[0, 0], [1, 0], [1, 1]]) },
      {
        type: "relation", id: 5, tags: { type: "multipolygon", natural: "wood" },
        members: [
          { type: "way", role: "outer", geometry: g([[0, 0], [10, 0], [10, 10]]) },
          { type: "way", role: "outer", geometry: g([[10, 10], [0, 10], [0, 0]]) },
          { type: "way", role: "inner", geometry: g([[2, 2], [4, 2], [4, 4], [2, 4], [2, 2]]) },
        ],
      },
    ]);
    expect(f.map((x) => x.kind)).toEqual(["building", "road", "tree", "vegetation"]);
    expect(f[0].levels).toBe(3);
    expect(f[2].height).toBe(9);
    expect(f[3].cls).toBe("forest");
    expect(f[3].geom.type).toBe("Polygon");
    if (f[3].geom.type === "Polygon") expect(f[3].geom.coordinates).toHaveLength(2);
  });
  it("assembles rings regardless of member direction", () => {
    const r = assembleRings([[[0, 0], [1, 0]], [[1, 1], [1, 0]], [[1, 1], [0, 0]]]);
    expect(r).toHaveLength(1);
    expect(r[0]).toHaveLength(3);
  });
});

describe("scene", () => {
  const grid = syntheticGrid();
  const scene = buildScene(AREA, grid, syntheticFeatures(), { ...DEFAULT_SETTINGS, layers: { ...DEFAULT_SETTINGS.layers, trees: true } });
  it("produces contours at whole levels with index lines and labels", () => {
    expect(scene.contours.length).toBeGreaterThan(30);
    expect(scene.contours.every((c) => Math.abs(c.elev - Math.round(c.elev)) < 1e-9)).toBe(true);
    expect(scene.contours.some((c) => c.index)).toBe(true);
    expect(scene.labels.length).toBeGreaterThan(0);
    for (const c of scene.contours) for (const [x, y] of c.pts) {
      expect(Math.abs(x)).toBeLessThanOrEqual(400 + 1e-6);
      expect(Math.abs(y)).toBeLessThanOrEqual(300 + 1e-6);
    }
    expect(scene.maxZ).toBeGreaterThan(575);
    expect(scene.minZ).toBeLessThan(495);
  });
  it("places contour vertices on the true elevation", () => {
    const h = heightSampler(grid, new Projector(AREA));
    let worst = 0;
    for (const c of scene.contours.slice(0, 50)) for (const [x, y] of c.pts) worst = Math.max(worst, Math.abs(hillHeight(x, y) - c.elev), Math.abs(h(x, y) - c.elev));
    expect(worst).toBeLessThan(0.6);
  });
  it("keeps buildings inside the area with heights from tags and defaults", () => {
    const ids = scene.buildings.map((b) => b.id).sort();
    expect(ids).toEqual(["w1", "w2", "w3"]);
    const w1 = scene.buildings.find((b) => b.id === "w1")!;
    expect(w1.height).toBe(12);
    expect(w1.base).toBeLessThan(hillHeight(0, 0));
    expect(scene.buildings.find((b) => b.id === "w2")!.height).toBe(12);
    expect(scene.buildings.find((b) => b.id === "w2")!.rings).toHaveLength(2);
    expect(scene.buildings.find((b) => b.id === "w3")!.height).toBe(DEFAULT_SETTINGS.buildings.defaultHeight);
  });
  it("clips lines and areas to the area", () => {
    const road = scene.lines.find((l) => l.id === "w4")!;
    expect(road.pts[0][0]).toBeCloseTo(-400, 6);
    expect(road.pts[road.pts.length - 1][0]).toBeCloseTo(400, 6);
    expect(scene.areas.filter((a) => a.kind === "vegetation")).toHaveLength(2);
    expect(scene.trees).toHaveLength(2);
  });
  it("cuts sections through buildings and records crossings", () => {
    const p = new Projector(AREA);
    const sec = computeSection({ id: "s1", name: "A", a: [-300, 0], b: [300, 0], depth: 200, side: "left", exaggeration: 2 }, scene, heightSampler(grid, p));
    expect(sec.length).toBeCloseTo(600, 6);
    const cut = sec.cuts.find((c) => Math.abs((c.d0 + c.d1) / 2 - 300) < 1)!;
    expect(cut.d1 - cut.d0).toBeCloseTo(20, 3);
    expect(sec.behind.length).toBeGreaterThan(0);
    expect(sec.crossings.some((c) => c.kind === "waterway")).toBe(true);
    expect(sec.crossings.some((c) => c.kind === "road" && c.cls === "footway")).toBe(true);
    expect(sec.samples[0].z).toBeCloseTo(hillHeight(-300, 0), 0);
  });
  it("finds inside intervals exactly", () => {
    const iv = insideIntervals([0, 0], [10, 0], [[[2, -1], [4, -1], [4, 1], [2, 1]]]);
    expect(iv).toHaveLength(1);
    expect(iv[0][0]).toBeCloseTo(0.2, 9);
    expect(iv[0][1]).toBeCloseTo(0.4, 9);
  });
});

describe("settings", () => {
  it("merges partial settings over defaults and rejects oversize areas", () => {
    const s = normalizeSettings({ contours: { interval: 2 }, output: { crs: "utm" } });
    expect(s.contours.interval).toBe(2);
    expect(s.contours.indexEvery).toBe(5);
    expect(s.output.crs).toBe("utm");
    expect(normalizeSettings({ contours: { interval: -1 } })).toEqual(DEFAULT_SETTINGS);
    expect(areaSchema.safeParse({ center: [0, 0], width: 15_000, height: 10_500 }).success).toBe(false);
    expect(areaSchema.safeParse({ center: [0, 0], width: 5000, height: 5000 }).success).toBe(true);
  });
});

describe("building parts, trees and water", () => {
  const ring = (x0: number, y0: number, x1: number, y1: number) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  // a tower modelled like the Eiffel Tower in OSM: an outline plus parts (two legs, a raised deck and a mast)
  const tower: OsmFeature[] = [
    { id: "w100", kind: "building", cls: "yes", name: "Tower", height: 300, geom: { type: "Polygon", coordinates: [ring(-60, -60, 60, 60)] } },
    { id: "w101", kind: "building", cls: "part", part: true, height: 57, geom: { type: "Polygon", coordinates: [ring(-60, -60, -30, -30)] } },
    { id: "w102", kind: "building", cls: "part", part: true, height: 57, geom: { type: "Polygon", coordinates: [ring(30, 30, 60, 60)] } },
    { id: "w103", kind: "building", cls: "part", part: true, minHeight: 57, height: 64, geom: { type: "Polygon", coordinates: [ring(-50, -50, 50, 50)] } },
    { id: "w104", kind: "building", cls: "part", part: true, minHeight: 64, height: 300, geom: { type: "Polygon", coordinates: [ring(-8, -8, 8, 8)] } },
    { id: "w105", kind: "building", cls: "house", height: 9, geom: { type: "Polygon", coordinates: [ring(200, 100, 220, 120)] } },
    { id: "n100", kind: "tree", cls: "tree", height: 12, geom: { type: "Point", coordinates: at(-150, -100) } },
  ];
  const grid = syntheticGrid();
  const scene = buildScene(AREA, grid, tower, { ...DEFAULT_SETTINGS, layers: { ...DEFAULT_SETTINGS.layers, trees: true } });

  it("applies corrections made on the map: height, floors, category, year; a new height replaces the parts", () => {
    const edits = {
      w105: { use: "office", levels: 5, levelHeight: 3.5, height: 17.5, year: 1975 },
      w100: { use: "religious" },
    };
    const sc = buildScene(AREA, grid, tower, { ...DEFAULT_SETTINGS, buildings: { ...DEFAULT_SETTINGS.buildings, edits } });
    const h = sc.buildings.find((b) => b.id === "w105")!;
    expect(h.height + h.minHeight).toBeCloseTo(17.5);
    expect(h).toMatchObject({ levels: 5, use: "office", year: 1975, edited: true, levelHeight: 3.5, tagged: true });
    // a category alone keeps the parts, which take on the outline's category
    expect(sc.solids.filter((b) => b.parent === "w100").map((b) => b.use)).toEqual(["religious", "religious", "religious", "religious"]);
    // a height on the tower replaces its parts with one block
    const block = buildScene(AREA, grid, tower, { ...DEFAULT_SETTINGS, buildings: { ...DEFAULT_SETTINGS.buildings, edits: { w100: { height: 40, levels: 13, levelHeight: 3 } } } });
    expect(block.solids.map((b) => b.id).sort()).toEqual(["w100", "w105"]);
    expect(block.solids.find((b) => b.id === "w100")!.height).toBeCloseTo(40);
  });

  it("guesses the category of unlabelled buildings from the land use they stand in", () => {
    const withLanduse: OsmFeature[] = [
      ...tower,
      { id: "w200", kind: "landuse", cls: "residential", geom: { type: "Polygon", coordinates: [ring(150, 50, 300, 200)] } },
      { id: "w201", kind: "building", cls: "yes", height: 9, geom: { type: "Polygon", coordinates: [ring(250, 150, 270, 170)] } },
    ];
    const sc = buildScene(AREA, grid, withLanduse, DEFAULT_SETTINGS);
    expect(sc.buildings.find((b) => b.id === "w201")!.inferred).toBe("residential");
    // a mapped type is never overridden, and the tower outside any land use gets no guess
    expect(sc.buildings.find((b) => b.id === "w105")!.inferred).toBeUndefined();
    expect(sc.buildings.find((b) => b.id === "w100")!.inferred).toBeUndefined();
  });

  it("parses building:part with min_height and min_level", () => {
    const f = normalizeOverpass([
      { type: "way", id: 1, tags: { "building:part": "yes", min_height: "57", height: "64" }, geometry: [{ lat: 0, lon: 0 }, { lat: 0, lon: 1e-4 }, { lat: 1e-4, lon: 1e-4 }, { lat: 0, lon: 0 }] },
      { type: "way", id: 2, tags: { "building:part": "roof", "building:min_level": "3", "building:levels": "2" }, geometry: [{ lat: 0, lon: 0 }, { lat: 0, lon: 1e-4 }, { lat: 1e-4, lon: 1e-4 }, { lat: 0, lon: 0 }] },
    ]);
    expect(f[0]).toMatchObject({ kind: "building", part: true, minHeight: 57, height: 64 });
    expect(f[1]).toMatchObject({ kind: "building", cls: "roof", part: true, minLevel: 3, levels: 2 });
    expect(buildingHeight(f[1], 3, 7)).toBe(15);
    expect(buildingMinHeight(f[1], 3)).toBe(9);
    expect(overpassQuery([0, 0, 1, 1], ["buildings"])).toContain('way["building:part"]');
  });

  it("draws outlines in plan and parts in 3D", () => {
    expect(scene.buildings.map((b) => b.id).sort()).toEqual(["w100", "w105"]);
    expect(scene.solids.map((b) => b.id).sort()).toEqual(["w101", "w102", "w103", "w104", "w105"]);
    const outline = scene.buildings.find((b) => b.id === "w100")!;
    expect(outline.hasParts).toBe(true);
    const deck = scene.solids.find((b) => b.id === "w103")!;
    // parts stand on the outline's ground, so the deck and the legs line up
    expect(deck.ground).toBe(outline.ground);
    expect(deck.minHeight).toBe(57);
    expect(deck.base).toBeCloseTo(outline.ground + 57, 6);
    expect(deck.height).toBeCloseTo(7, 6);
    const mast = scene.solids.find((b) => b.id === "w104")!;
    expect(mast.base + mast.height).toBeCloseTo(outline.ground + 300, 6);
  });

  it("builds raised parts at their true height and trees as closed shells", () => {
    const m = buildModel(scene, null, { exaggeration: 2, baseThickness: 0, solid: false, origin: "local-center", buildings: true, terrain: false, trees: true });
    const outline = scene.buildings.find((b) => b.id === "w100")!;
    let deckBottom = Infinity;
    const P = m.buildings.positions;
    // the deck's corners are the only vertices at (±50, ±50)
    for (let i = 0; i < P.length; i += 3) if (Math.abs(Math.abs(P[i]) - 50) < 1e-6 && Math.abs(Math.abs(P[i + 1]) - 50) < 1e-6) deckBottom = Math.min(deckBottom, P[i + 2]);
    // only the terrain is exaggerated: the deck floats 57 m above the (doubled) ground, not sunk 1 m
    expect(deckBottom).toBeCloseTo(outline.ground * 2 + 57, 5);
    expect(m.trees.indices.length / 3).toBe(84);
    const sec = computeSection({ id: "s", name: "A", a: [-100, 0], b: [100, 0], depth: 0, side: "left", exaggeration: 1 }, scene, heightSampler(grid, new Projector(AREA)));
    expect(sec.cuts.some((c) => c.raised && Math.abs(c.base - (outline.ground + 57)) < 1e-6)).toBe(true);
  });

  it("levels water bodies and leaves the rest of the grid alone", () => {
    const noisy = syntheticGrid(AREA, undefined, (x, y) => 500 + 3 * Math.sin(x / 7) * Math.cos(y / 5));
    const lake = [[at(-100, -100), at(100, -100), at(100, 100), at(-100, 100)], [at(-20, -20), at(20, -20), at(20, 20), at(-20, 20)]];
    const flat = flattenWater(noisy, [lake]);
    const p = new Projector(AREA);
    const h0 = heightSampler(noisy, p), h1 = heightSampler(flat, p);
    const inLake = [[-80, -60], [60, 70], [-50, 80]].map(([x, y]) => h1(x, y));
    expect(Math.max(...inLake) - Math.min(...inLake)).toBeLessThan(1e-6);
    expect(inLake[0]).toBeLessThan(500);
    // the island (hole) and the land outside keep their elevation
    expect(h1(0, 0)).toBeCloseTo(h0(0, 0), 6);
    expect(h1(250, 200)).toBeCloseTo(h0(250, 200), 6);
    expect(noisy.data).not.toBe(flat.data);
    expect(flattenWater(noisy, [])).toBe(noisy);
  });

  it("uses the shoreline when the model shows the river bed, and sea level for tidal water", () => {
    const bed = (shore: number) => syntheticGrid(AREA, undefined, (x) => (Math.abs(x) < 100 ? shore - 20 + Math.abs(x) * 0.05 : shore + 1));
    const river = [[at(-100, -290), at(100, -290), at(100, 290), at(-100, 290)]];
    const p = new Projector(AREA);
    // a bed 20 m below a shore near sea level: the water is at 0, not down on the bed
    expect(heightSampler(flattenWater(bed(0.5), [river]), p)(0, 0)).toBe(0);
    // an inland river whose bed is mapped: about the level of its banks
    const inland = heightSampler(flattenWater(bed(300), [river]), p)(0, 0);
    expect(inland).toBeGreaterThan(285);
    expect(inland).toBeLessThanOrEqual(301);
  });
});

describe("generated woodland", () => {
  const sq = (x0: number, y0: number, x1: number, y1: number) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  const features: OsmFeature[] = [
    { id: "w1", kind: "vegetation", cls: "forest", geom: { type: "Polygon", coordinates: [sq(-200, -200, 0, 0)] } },
    { id: "w2", kind: "vegetation", cls: "grass", geom: { type: "Polygon", coordinates: [sq(50, 50, 250, 250)] } },
    { id: "w3", kind: "building", cls: "house", height: 6, geom: { type: "Polygon", coordinates: [sq(-120, -120, -80, -80)] } },
    { id: "w4", kind: "water", cls: "pond", geom: { type: "Polygon", coordinates: [sq(-60, -180, -20, -140)] } },
    { id: "n1", kind: "tree", cls: "tree", height: 9, geom: { type: "Point", coordinates: at(100, -100) } },
  ];
  const grid = syntheticGrid();
  const scene = buildScene(AREA, grid, features, DEFAULT_SETTINGS);

  it("fills forests at the forest spacing, not grass, and keeps mapped trees separate", () => {
    const n = scene.standTrees.length;
    // 200 m × 200 m at 7 m spacing ≈ 816 cells, minus the building and the pond
    expect(n).toBeGreaterThan(650);
    expect(n).toBeLessThan(840);
    expect(scene.standTrees.every((t) => t.x >= -200 && t.x <= 0 && t.y >= -200 && t.y <= 0)).toBe(true);
    expect(scene.trees).toHaveLength(1);
    expect(scene.standTrees.every((t) => t.height >= 12 && t.height <= 20)).toBe(true);
  });

  it("keeps clear of buildings and water and is stable between builds", () => {
    expect(scene.standTrees.some((t) => t.x > -120 && t.x < -80 && t.y > -120 && t.y < -80)).toBe(false);
    expect(scene.standTrees.some((t) => t.x > -60 && t.x < -20 && t.y > -180 && t.y < -140)).toBe(false);
    const again = buildScene(AREA, grid, features, DEFAULT_SETTINGS);
    expect(again.standTrees).toEqual(scene.standTrees);
  });

  it("thins out to stay under the cap and can be switched off", () => {
    // 2 km × 2 km of forest at 7 m spacing would be about 81,000 trees
    const big: OsmFeature[] = [{ id: "w9", kind: "vegetation", cls: "forest", geom: { type: "Polygon", coordinates: [sq(-999, -999, 999, 999)] } }];
    const area = { ...AREA, width: 2000, height: 2000 };
    const dense = buildScene(area, syntheticGrid(area), big, DEFAULT_SETTINGS);
    expect(dense.standTrees.length).toBeLessThanOrEqual(MAX_STAND_TREES);
    expect(dense.standTrees.length).toBeGreaterThan(MAX_STAND_TREES * 0.8);
    const off = buildScene(AREA, grid, features, { ...DEFAULT_SETTINGS, layers: { ...DEFAULT_SETTINGS.layers, woodTrees: false } });
    expect(off.standTrees).toHaveLength(0);
  });

  it("puts generated trees in 3D models but not in plans", () => {
    const m = buildModel(scene, null, { exaggeration: 1, baseThickness: 0, solid: false, origin: "local-center", buildings: false, terrain: false, trees: true });
    expect(m.trees.indices.length / 3).toBe(84 * (scene.trees.length + scene.standTrees.length));
    const geo = sceneToGeoJson(scene, new Projector(AREA), "t");
    expect(geo.features.filter((f) => f.properties.layer === "tree")).toHaveLength(1);
  });
});
