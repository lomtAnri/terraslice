import { describe, expect, it } from "vitest";
import { deckAt } from "@/lib/geo/bridges";
import { normalizeOverpass } from "@/lib/geo/osm";
import { buildScene, type Scene } from "@/lib/geo/scene";
import { computeSection } from "@/lib/geo/section";
import type { OsmFeature } from "@/lib/geo/types";
import { buildModel, meshesToObj } from "@/lib/export/model";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { AREA, at, syntheticGrid } from "./helpers";
import type { Mesh } from "@/lib/geo/mesh";

const road = (id: string, pts: [number, number][], extra: Partial<OsmFeature> = {}): OsmFeature =>
  ({ id, kind: "road", cls: "secondary", geom: { type: "LineString", coordinates: pts.map(([x, y]) => at(x, y)) }, ...extra });

/** Every edge of a closed shell is shared by exactly two triangles, in opposite directions. */
function closedShell(m: Mesh): boolean {
  const key = (p: number) => `${m.positions[p * 3].toFixed(3)},${m.positions[p * 3 + 1].toFixed(3)},${m.positions[p * 3 + 2].toFixed(3)}`;
  const edges = new Map<string, number>();
  for (let t = 0; t < m.indices.length; t += 3) {
    for (let k = 0; k < 3; k++) {
      const a = key(m.indices[t + k]), b = key(m.indices[t + ((k + 1) % 3)]);
      if (a === b) continue;
      edges.set(`${a}|${b}`, (edges.get(`${a}|${b}`) ?? 0) + 1);
    }
  }
  for (const [e, n] of edges) { const [a, b] = e.split("|"); if (n !== 1 || edges.get(`${b}|${a}`) !== 1) return false; }
  return true;
}

describe("OpenStreetMap bridge and tunnel tags", () => {
  it("reads bridge, tunnel, layer and width on roads and railways", () => {
    const g = [{ lat: 0, lon: 0 }, { lat: 0, lon: 1e-3 }];
    const f = normalizeOverpass([
      { type: "way", id: 1, tags: { highway: "primary", bridge: "viaduct", layer: "2", width: "14 m" }, geometry: g },
      { type: "way", id: 2, tags: { railway: "rail", tunnel: "yes", layer: "-1" }, geometry: g },
      { type: "way", id: 3, tags: { highway: "footway", bridge: "boardwalk" }, geometry: g },
      { type: "way", id: 4, tags: { highway: "residential", tunnel: "avalanche_protector" }, geometry: g },
    ]);
    expect(f[0]).toMatchObject({ bridge: true, layer: 2, width: 14 });
    expect(f[1]).toMatchObject({ tunnel: true, layer: -1 });
    expect(f[1].bridge).toBeUndefined();
    expect(f[2].bridge).toBeUndefined();
    expect(f[3].tunnel).toBeUndefined();
  });
});

describe("bridge decks", () => {
  // a 40 m deep valley running north–south through the middle of the area
  const valley = (x: number) => 500 - 40 * Math.exp(-(x * x) / (2 * 60 * 60));
  const grid = syntheticGrid(AREA, undefined, (x) => valley(x));
  const features: OsmFeature[] = [
    road("w1", [[-390, 0], [-90, 0]]),
    // the bridge is mapped as two ways that meet in mid-air
    road("w2", [[-90, 0], [0, 0]], { bridge: true, layer: 1, name: "Valley Bridge" }),
    road("w3", [[0, 0], [90, 0]], { bridge: true, layer: 1, name: "Valley Bridge" }),
    road("w4", [[90, 0], [390, 0]]),
    { id: "w5", kind: "waterway", cls: "stream", geom: { type: "LineString", coordinates: [at(0, -290), at(0, 290)] } },
    road("w6", [[-390, 200], [390, 200]], { tunnel: true }),
  ];
  const scene: Scene = buildScene(AREA, grid, features, DEFAULT_SETTINGS);

  it("spans the valley between the ends where the road meets the ground", () => {
    expect(scene.bridges).toHaveLength(2);
    const [a, b] = [...scene.bridges].sort((p, q) => p.pts[0][0] - q.pts[0][0]);
    const end = valley(90);
    // level with the ground at both ends, straight across, and continuous where the two ways meet
    expect(a.pts[0][2]).toBeCloseTo(end + 0.2, 0);
    expect(b.pts[b.pts.length - 1][2]).toBeCloseTo(end + 0.2, 0);
    expect(Math.abs(a.pts[a.pts.length - 1][2] - b.pts[0][2])).toBeLessThan(0.01);
    expect(a.pts[a.pts.length - 1][2]).toBeGreaterThan(valley(0) + 20);
    for (const br of scene.bridges) for (let i = 0; i < br.pts.length; i++) expect(br.pts[i][2]).toBeGreaterThanOrEqual(br.ground[i] + 0.19);
    // supports where the deck is high above the stream
    expect(a.piers.length + b.piers.length).toBeGreaterThanOrEqual(2);
    for (const p of [...a.piers, ...b.piers]) expect(deckAt(p.x < 0 ? a : b, p.s) - p.ground).toBeGreaterThan(2.5);
    expect(a.width).toBe(10);
    expect(a.name).toBe("Valley Bridge");
  });

  it("flags bridge and tunnel lines and keeps the plan unchanged", () => {
    expect(scene.lines.filter((l) => l.bridge).map((l) => l.id).sort()).toEqual(["w2", "w3"]);
    expect(scene.lines.find((l) => l.id === "w6")?.tunnel).toBe(true);
    expect(scene.lines.find((l) => l.id === "w1")?.bridge).toBeUndefined();
  });

  it("is a closed solid in 3D models, with exaggeration", () => {
    const m = buildModel(scene, null, { exaggeration: 1, baseThickness: 0, solid: false, origin: "local-center", buildings: false, terrain: false });
    expect(m.bridges.indices.length).toBeGreaterThan(100);
    expect(closedShell(m.bridges)).toBe(true);
    const m2 = buildModel(scene, null, { exaggeration: 2, baseThickness: 0, solid: false, origin: "local-center", buildings: false, terrain: false });
    let top1 = -Infinity, top2 = -Infinity;
    for (let i = 2; i < m.bridges.positions.length; i += 3) top1 = Math.max(top1, m.bridges.positions[i]);
    for (let i = 2; i < m2.bridges.positions.length; i += 3) top2 = Math.max(top2, m2.bridges.positions[i]);
    expect(top2 / top1).toBeCloseTo(2, 1);
    const off = buildModel(scene, null, { exaggeration: 1, baseThickness: 0, solid: false, origin: "local-center", buildings: false, terrain: false, bridges: false });
    expect(off.bridges.indices).toHaveLength(0);
    expect(meshesToObj([{ name: "bridges", mesh: m.bridges }], { upAxis: "z", header: [] })).toContain("o bridges");
  });

  it("appears in sections as a raised cut at deck height, with the road label on the deck", () => {
    const sec = computeSection({ id: "s", name: "A", a: [-40, -150], b: [-40, 150], depth: 0, side: "left", exaggeration: 1 }, scene, (x) => valley(x));
    const cut = sec.cuts.find((c) => c.raised);
    expect(cut).toBeDefined();
    expect(cut!.d1 - cut!.d0).toBeCloseTo(10, 0);
    expect(cut!.top).toBeGreaterThan(valley(-40) + 8);
    expect(cut!.top - cut!.base).toBeCloseTo(1.2, 5);
    const label = sec.crossings.find((c) => c.kind === "road" && c.name === "Valley Bridge");
    expect(label?.z).toBeCloseTo(cut!.top, 1);
  });

  it("can be switched off with the road layer", () => {
    const off = buildScene(AREA, grid, features, { ...DEFAULT_SETTINGS, layers: { ...DEFAULT_SETTINGS.layers, roads: false } });
    expect(off.bridges).toHaveLength(0);
  });
});

describe("overpasses", () => {
  const flat = syntheticGrid(AREA, undefined, () => 500);
  const features: OsmFeature[] = [
    road("r1", [[0, -290], [0, 290]], { cls: "primary" }),
    road("r2", [[-390, -100], [-80, -100]]),
    road("r3", [[-80, -100], [80, -100]], { bridge: true, layer: 1 }),
    road("r4", [[80, -100], [390, -100]]),
    // a footbridge over a stream on flat ground: no clearance needed
    road("r5", [[-200, 150], [-170, 150]], { cls: "footway", bridge: true }),
    { id: "r6", kind: "waterway", cls: "stream", geom: { type: "LineString", coordinates: [at(-185, 0), at(-185, 280)] } },
  ];
  const scene = buildScene(AREA, flat, features, DEFAULT_SETTINGS);

  it("rises to clear the road underneath and comes down to the ground at the ends", () => {
    const br = scene.bridges.find((b) => b.id === "r3")!;
    const mid = deckAt(br, 80);
    expect(mid).toBeGreaterThan(505);
    expect(mid).toBeLessThan(506);
    expect(br.pts[0][2]).toBeCloseTo(500.2, 1);
    expect(br.pts[br.pts.length - 1][2]).toBeCloseTo(500.2, 1);
  });

  it("keeps a footbridge over a stream low, thin and narrow", () => {
    const fb = scene.bridges.find((b) => b.id === "r5")!;
    expect(Math.max(...fb.pts.map((p) => p[2]))).toBeCloseTo(500.2, 1);
    expect(fb.width).toBe(3);
    expect(fb.thickness).toBe(0.6);
    expect(fb.piers).toHaveLength(0);
  });

  it("clips at the area edge and keeps the deck height there", () => {
    const edge: OsmFeature[] = [road("e1", [[300, 50], [500, 50]], { bridge: true }), road("e0", [[200, 50], [300, 50]]), road("e2", [[500, 50], [600, 50]])];
    const s = buildScene(AREA, syntheticGrid(AREA, undefined, (x) => 500 - 30 * Math.exp(-((x - 400) ** 2) / (2 * 50 * 50))), edge, DEFAULT_SETTINGS);
    expect(s.bridges).toHaveLength(1);
    const br = s.bridges[0];
    expect(Math.max(...br.pts.map((p) => p[0]))).toBeCloseTo(400, 3);
    // the edge is mid-span: the deck stays up there
    expect(br.pts[br.pts.length - 1][2] - br.ground[br.ground.length - 1]).toBeGreaterThan(20);
  });
});

describe("dressed decks", () => {
  const flat = syntheticGrid(AREA, undefined, (x) => 500 - 25 * Math.exp(-(x * x) / (2 * 80 * 80)));
  const wide = buildScene(AREA, flat, [
    road("a", [[-390, 0], [-150, 0]], { cls: "primary" }),
    road("b", [[-150, 0], [150, 0]], { cls: "primary", bridge: true }),
    road("c", [[150, 0], [390, 0]], { cls: "primary" }),
    road("d", [[-390, 100], [-150, 100]], { cls: "primary", oneway: true }),
    road("e", [[-150, 100], [150, 100]], { cls: "primary", bridge: true, oneway: true, lanes: 3 }),
    road("f", [[150, 100], [390, 100]], { cls: "primary", oneway: true }),
  ], DEFAULT_SETTINGS);

  it("sizes decks by lanes and one-way carriageways", () => {
    expect(wide.bridges.find((b) => b.id === "b")!.width).toBe(12);
    expect(wide.bridges.find((b) => b.id === "e")!.width).toBeCloseTo(3 * 3.25 + 1, 5);
  });

  it("adds parapets and supports, and keeps every part a closed solid", () => {
    const one = { ...wide, bridges: wide.bridges.filter((b) => b.id === "b") };
    const m = buildModel(one, null, { exaggeration: 1, baseThickness: 0, solid: false, origin: "local-center", buildings: false, terrain: false });
    expect(closedShell(m.bridges)).toBe(true);
    const br = one.bridges[0];
    let top = -Infinity;
    for (let i = 2; i < m.bridges.positions.length; i += 3) top = Math.max(top, m.bridges.positions[i]);
    // parapets stand 1 m above the deck
    expect(top).toBeCloseTo(Math.max(...br.pts.map((p) => p[2])) + 1, 1);
    expect(br.piers.length).toBeGreaterThan(3);
    // supports reach the ground under the piers
    let low = Infinity;
    for (let i = 2; i < m.bridges.positions.length; i += 3) low = Math.min(low, m.bridges.positions[i]);
    expect(low).toBeLessThan(Math.min(...br.piers.map((p) => p.ground)));
  });

  it("leaves the water clear under suspension spans and thins supports in rivers", () => {
    const river: OsmFeature = { id: "r", kind: "water", cls: "river", geom: { type: "Polygon", coordinates: [[at(-100, -300), at(100, -300), at(100, 300), at(-100, 300)]] } };
    const base = [road("a", [[-390, 0], [-150, 0]]), road("c", [[150, 0], [390, 0]]), river];
    const beam = buildScene(AREA, flat, [...base, road("b", [[-150, 0], [150, 0]], { bridge: true })], DEFAULT_SETTINGS);
    const susp = buildScene(AREA, flat, [...base, road("b", [[-150, 0], [150, 0]], { bridge: true, structure: "suspension" })], DEFAULT_SETTINGS);
    const wet = (b: Scene) => b.bridges[0].piers.filter((p) => Math.abs(p.x) < 100).length;
    const dry = (b: Scene) => b.bridges[0].piers.filter((p) => Math.abs(p.x) >= 100).length;
    expect(wet(susp)).toBe(0);
    expect(dry(susp)).toBe(dry(beam));
    expect(wet(beam)).toBeGreaterThan(0);
    expect(wet(beam)).toBeLessThan(200 / 32);
  });
});

describe("levelled elevation tiles", () => {
  it("writes the water level into the tile pixels inside the polygon only", async () => {
    const { levelTile } = await import("@/lib/geo/dem");
    const z = 15, x = 19_844, y = 12_142, size = 256;
    const lng = (px: number) => ((x + px / size) / 2 ** z) * 360 - 180;
    const lat = (py: number) => (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + py / size)) / 2 ** z)));
    const rgba = new Uint8ClampedArray(size * size * 4).fill(7);
    const square = [[lng(64), lat(64)], [lng(192), lat(64)], [lng(192), lat(192)], [lng(64), lat(192)]] as [number, number][];
    expect(levelTile(rgba, size, z, x, y, [{ level: 412.25, rings: [square] }])).toBe(true);
    const h = (i: number, j: number) => { const o = (j * size + i) * 4; return rgba[o] * 256 + rgba[o + 1] + rgba[o + 2] / 256 - 32768; };
    expect(h(128, 128)).toBeCloseTo(412.25, 2);
    expect(h(65, 190)).toBeCloseTo(412.25, 2);
    expect(rgba[(10 * size + 10) * 4]).toBe(7);
    expect(rgba[(128 * size + 200) * 4]).toBe(7);
    expect(levelTile(rgba, size, z, x, y, [{ level: 1, rings: [square.map(([a, b]) => [a + 1, b] as [number, number])] }])).toBe(false);
  });
});

describe("big river bridges", () => {
  const flat = syntheticGrid(AREA, undefined, () => 500);
  const river: OsmFeature = { id: "r", kind: "water", cls: "river", geom: { type: "Polygon", coordinates: [[at(-150, -300), at(150, -300), at(150, 300), at(-150, 300)]] } };
  const ends = [road("a", [[-390, 0], [-300, 0]], { cls: "trunk" }), road("c", [[300, 0], [390, 0]], { cls: "trunk" })];

  it("rises over a wide river on gentle ramps, with no supports in the water under a high span", () => {
    const s = buildScene(AREA, flat, [...ends, river,
      road("b1", [[-300, 0], [0, 0]], { cls: "trunk", bridge: true, layer: 3 }),
      road("b2", [[0, 0], [300, 0]], { cls: "trunk", bridge: true, layer: 3 }),
    ], DEFAULT_SETTINGS);
    const all = s.bridges.flatMap((b) => b.pts);
    const mid = all.reduce((p, q) => (Math.abs(q[0]) < Math.abs(p[0]) ? q : p));
    // 300 m of water: about 24 m of clearance at full height
    expect(mid[2]).toBeGreaterThan(515);
    expect(mid[2]).toBeLessThanOrEqual(524.1);
    // no step anywhere along the deck
    const sorted = [...all].sort((p, q) => p[0] - q[0]);
    for (let i = 1; i < sorted.length; i++) expect(Math.abs(sorted[i][2] - sorted[i - 1][2])).toBeLessThan(2);
    expect(sorted[0][2]).toBeCloseTo(500.2, 1);
  });

  it("carries a promenade on a higher layer above the roadway it shares the bridge with", () => {
    const s = buildScene(AREA, flat, [...ends,
      road("rd", [[-300, 0], [300, 0]], { cls: "trunk", bridge: true, layer: 3 }),
      road("pr", [[-300, 1], [300, 1]], { cls: "footway", bridge: true, layer: 4 }),
      road("p0", [[-390, 1], [-300, 1]], { cls: "footway" }), road("p1", [[300, 1], [390, 1]], { cls: "footway" }),
    ], DEFAULT_SETTINGS);
    const rd = s.bridges.find((b) => b.id === "rd")!, pr = s.bridges.find((b) => b.id === "pr")!;
    expect(deckAt(pr, 300) - deckAt(rd, 300)).toBeCloseTo(5, 0);
    // both come down to the ground at the ends
    expect(pr.pts[0][2]).toBeLessThan(501);
  });
});
