import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COVER, coverClassAt, coverPixelArea, decodeCover, encodeCover } from "@/lib/geo/landcover";
import { Projector } from "@/lib/geo/projection";
import { buildScene, MAX_STAND_TREES } from "@/lib/geo/scene";
import type { OsmFeature } from "@/lib/geo/types";
import { readLandCover, worldCoverTile } from "@/lib/server/landcover";
import { areaSchema, DEFAULT_SETTINGS, MAX_AREA_KM2 } from "@/lib/settings";
import { AREA, at, syntheticGrid } from "./helpers";
import { startRangeServer } from "./range-server";

let srv: Awaited<ReturnType<typeof startRangeServer>>;
beforeAll(async () => {
  srv = await startRangeServer(path.resolve("tests/fixtures/worldcover"));
  process.env.WORLDCOVER_URL = `${srv.url}/ESA_WorldCover_10m_2021_v200_{tile}_Map.tif`;
});
afterAll(async () => { await srv.close(); delete process.env.WORLDCOVER_URL; });

describe("ESA WorldCover reader", () => {
  it("names the 3-degree files by their south-west corner", () => {
    expect(worldCoverTile(41.69, 44.8)).toBe("N39E042");
    expect(worldCoverTile(48.85, 2.29)).toBe("N48E000");
    expect(worldCoverTile(-33.9, 18.4)).toBe("S36E018");
    expect(worldCoverTile(40.7, -74.0)).toBe("N39W075");
  });

  it("reads only a small window of the file with range requests", async () => {
    const before = srv.requests.length;
    const g = (await readLandCover([44.795, 41.689, 44.808, 41.699]))!;
    expect(g).not.toBeNull();
    expect(g.west).toBeLessThanOrEqual(44.795);
    expect(g.north).toBeGreaterThanOrEqual(41.699);
    expect(coverClassAt(g, 44.799, 41.691)).toBe(COVER.trees);
    expect(coverClassAt(g, 44.805, 41.696)).toBe(COVER.trees);
    expect(coverClassAt(g, 44.799, 41.6958)).toBe(COVER.shrubs);
    expect(coverClassAt(g, 44.8015, 41.6938)).toBe(COVER.built);
    expect(coverClassAt(g, 44.796, 41.698)).toBe(COVER.crops);
    expect(coverClassAt(g, 10, 10)).toBe(0);
    const reqs = srv.requests.slice(before);
    expect(reqs.every((r) => r.includes("bytes="))).toBe(true);
    expect(coverPixelArea(g)).toBeGreaterThan(1000);
    // base64 round trip used by the API
    const back = decodeCover(encodeCover(g));
    expect(back.data).toEqual(g.data);
  });

  it("returns null over open sea (no file) and caches results", async () => {
    expect(await readLandCover([-30.1, 30.0, -30.0, 30.1])).toBeNull();
    const n = srv.requests.length;
    await readLandCover([44.795, 41.689, 44.808, 41.699]);
    expect(srv.requests.length).toBe(n);
  });
});

describe("trees from land cover", () => {
  // a synthetic WorldCover raster over the test area: trees in the west half, shrubs in the
  // north-east quarter, built-up in the south-east quarter
  const proj = new Projector(AREA);
  const c = proj.cornersLngLat();
  const west = Math.min(...c.map((p) => p[0])) - 0.001, east = Math.max(...c.map((p) => p[0])) + 0.001;
  const south = Math.min(...c.map((p) => p[1])) - 0.001, north = Math.max(...c.map((p) => p[1])) + 0.001;
  const width = 200, height = 160;
  const data = new Uint8Array(width * height);
  const [cx, cy] = AREA.center;
  for (let r = 0; r < height; r++) for (let q = 0; q < width; q++) {
    const lng = west + ((q + 0.5) / width) * (east - west), lat = north - ((r + 0.5) / height) * (north - south);
    data[r * width + q] = lng < cx ? COVER.trees : lat > cy ? COVER.shrubs : COVER.built;
  }
  const cover = { west, south, east, north, width, height, data };
  const sq = (x0: number, y0: number, x1: number, y1: number) => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];
  const features: OsmFeature[] = [
    { id: "g1", kind: "vegetation", cls: "grass", geom: { type: "Polygon", coordinates: [sq(-300, 100, -100, 300)] } },
    { id: "b1", kind: "building", cls: "house", height: 6, geom: { type: "Polygon", coordinates: [sq(-300, -300, -200, -200)] } },
    { id: "r1", kind: "road", cls: "primary", geom: { type: "LineString", coordinates: [at(-400, -50), at(-10, -50)] } },
  ];
  const grid = syntheticGrid();
  const scene = buildScene(AREA, grid, features, DEFAULT_SETTINGS, cover);
  const T = scene.standTrees;

  it("fills tree cover with tall trees and shrubland with low bushes, nothing on built-up land", () => {
    const tall = T.filter((t) => t.height >= 10), low = T.filter((t) => t.height <= 3.5);
    expect(tall.length).toBeGreaterThan(2000);
    expect(low.length).toBeGreaterThan(800);
    expect(tall.every((t) => t.x < 2)).toBe(true);
    expect(low.every((t) => t.x > -2 && t.y > -2)).toBe(true);
    expect(T.some((t) => t.x > 5 && t.y < -5)).toBe(false);
  });

  it("leaves mapped grass, buildings and roads clear", () => {
    expect(T.some((t) => t.x > -298 && t.x < -102 && t.y > 102 && t.y < 298)).toBe(false);
    expect(T.some((t) => t.x > -300 && t.x < -200 && t.y > -300 && t.y < -200)).toBe(false);
    // primary road: 12 m clearance
    expect(T.some((t) => t.x > -390 && t.x < -20 && Math.abs(t.y + 50) < 5)).toBe(false);
  });

  it("works without land cover and when switched off", () => {
    expect(buildScene(AREA, grid, features, DEFAULT_SETTINGS, null).standTrees).toHaveLength(0);
    expect(buildScene(AREA, grid, features, { ...DEFAULT_SETTINGS, layers: { ...DEFAULT_SETTINGS.layers, woodTrees: false } }, cover).standTrees).toHaveLength(0);
  });
});

describe("large areas", () => {
  it("accepts about 120 km² and up to the limit, nothing larger", () => {
    expect(MAX_AREA_KM2).toBeGreaterThanOrEqual(120);
    expect(areaSchema.safeParse({ center: [44.7, 41.65], width: 11_000, height: 11_000 }).success).toBe(true);
    expect(areaSchema.safeParse({ center: [44.7, 41.65], width: 15_000, height: 10_000 }).success).toBe(true);
    expect(areaSchema.safeParse({ center: [44.7, 41.65], width: 15_000, height: 10_100 }).success).toBe(false);
    expect(areaSchema.safeParse({ center: [44.7, 41.65], width: 15_100, height: 5_000 }).success).toBe(false);
  });

  it("fills a 144 km² forest evenly up to the cap in reasonable time", () => {
    const area = { center: [44.7, 41.65] as [number, number], width: 12_000, height: 12_000 };
    const proj = new Projector(area);
    const c = proj.cornersLngLat();
    const west = Math.min(...c.map((p) => p[0])) - 0.001, east = Math.max(...c.map((p) => p[0])) + 0.001;
    const south = Math.min(...c.map((p) => p[1])) - 0.001, north = Math.max(...c.map((p) => p[1])) + 0.001;
    // the real raster resolution (1/12000°): about 1,700 × 1,300 pixels
    const width = Math.ceil((east - west) * 12000), height = Math.ceil((north - south) * 12000);
    const data = new Uint8Array(width * height).fill(COVER.trees);
    // a built-up block in the middle stays clear
    for (let r = Math.floor(height * 0.45); r < height * 0.55; r++) for (let q = Math.floor(width * 0.45); q < width * 0.55; q++) data[r * width + q] = COVER.built;
    const cover = { west, south, east, north, width, height, data };
    const grid = syntheticGrid(area);
    const t0 = performance.now();
    const scene = buildScene(area, grid, [], DEFAULT_SETTINGS, cover);
    const ms = performance.now() - t0;
    const T = scene.standTrees;
    expect(T.length).toBeLessThanOrEqual(MAX_STAND_TREES);
    expect(T.length).toBeGreaterThan(MAX_STAND_TREES * 0.8);
    expect(T.some((t) => Math.abs(t.x) < 500 && Math.abs(t.y) < 500)).toBe(false);
    // spread over the whole area: every 2 km square has trees
    for (let gx = -6000; gx < 6000; gx += 2000) for (let gy = -6000; gy < 6000; gy += 2000) {
      if (gx === 0 && gy === 0) continue;
      expect(T.some((t) => t.x >= gx && t.x < gx + 2000 && t.y >= gy && t.y < gy + 2000)).toBe(true);
    }
    expect(ms).toBeLessThan(20_000);
    console.log(`144 km² forest: ${T.length} trees in ${Math.round(ms)} ms`);
  }, 60_000);
});
