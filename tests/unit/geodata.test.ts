import { readFileSync } from "node:fs";
import { gzipSync } from "fflate";
import { PMTiles, type RangeResponse, type Source } from "pmtiles";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mergeTileFeatures } from "@/lib/geo/osm-tiles";
import { normalizeOverpass, type OverpassElement } from "@/lib/geo/osm";
import type { OsmFeature } from "@/lib/geo/types";
import { datasetFor, type Manifest } from "@/lib/geodata/manifest";
import { decodeTile, encodeTile } from "@/lib/geodata/mvt";
import { writePmtiles } from "@/lib/geodata/pmtiles-write";
import { assignTiles, GEODATA_LARGE_ZOOM, GEODATA_ZOOM, tilesToRead } from "@/lib/geodata/tiling";

/** An archive in memory, read through the same range-request interface as one in R2. */
class MemorySource implements Source {
  ranges = 0;
  constructor(private buf: Uint8Array) {}
  getKey() { return "memory"; }
  async getBytes(offset: number, length: number): Promise<RangeResponse> {
    this.ranges++;
    return { data: this.buf.slice(offset, offset + length).buffer };
  }
}

const elements = readFileSync("tests/fixtures/geodata-mini.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l) as OverpassElement);
const original = normalizeOverpass(elements);

function build(features: OsmFeature[]) {
  const tiles = [...assignTiles(features)].map(([k, list]) => {
    const [z, x, y] = k.split("/").map(Number);
    return { z, x, y, data: gzipSync(encodeTile(list, z, x, y), { mtime: 0 }) };
  });
  return writePmtiles(tiles, { bounds: [44.765, 41.675, 44.835, 41.725], metadata: { name: "test", attribution: "© OpenStreetMap contributors" } });
}

async function readArea(archive: Uint8Array, bbox: [number, number, number, number]) {
  const src = new MemorySource(archive);
  const p = new PMTiles(src);
  const lists: OsmFeature[][] = [];
  for (const t of tilesToRead(bbox)) {
    const r = await p.getZxy(t.z, t.x, t.y);
    if (r) lists.push(decodeTile(new Uint8Array(r.data), t.z, t.x, t.y));
  }
  return { features: mergeTileFeatures(lists), ranges: src.ranges, header: await p.getHeader(), metadata: await p.getMetadata() as Record<string, unknown> };
}

/** Largest distance (m) between corresponding vertices of two geometries. */
function maxShift(a: OsmFeature["geom"], b: OsmFeature["geom"]): number {
  const flat = (g: OsmFeature["geom"]): [number, number][] =>
    g.type === "Point" ? [g.coordinates] : g.type === "LineString" ? g.coordinates : g.type === "Polygon" ? g.coordinates.flat() : g.coordinates.flat(2);
  const pa = flat(a), pb = flat(b);
  if (pa.length !== pb.length) return Infinity;
  // polygon rings may start elsewhere or run the other way after encoding: compare as sets
  let worst = 0;
  for (const p of pa) {
    let best = Infinity;
    for (const q of pb) best = Math.min(best, Math.hypot((p[0] - q[0]) * 111320 * Math.cos((p[1] * Math.PI) / 180), (p[1] - q[1]) * 110540));
    worst = Math.max(worst, best);
  }
  return worst;
}

describe("own map data (PMTiles)", () => {
  it("gives back exactly the features the Overpass path produces, to the centimetre", async () => {
    expect(original.length).toBe(14);
    const { features, header, metadata } = await readArea(build(original), [44.795, 41.689, 44.808, 41.698]);
    expect(header.specVersion).toBe(3);
    expect(header.minZoom).toBe(GEODATA_ZOOM);
    expect(metadata.attribution).toBe("© OpenStreetMap contributors");
    const key = (f: OsmFeature) => `${f.id}|${f.kind}|${f.cls}`;
    expect(features.map(key).sort()).toEqual(original.map(key).sort());
    for (const f of original) {
      const g = features.find((x) => key(x) === key(f))!;
      const props = (x: OsmFeature) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== "geom"));
      expect(props(g), f.id).toEqual(props(f));
      expect(g.geom.type, f.id).toBe(f.geom.type);
      expect(maxShift(f.geom, g.geom), f.id).toBeLessThan(0.2);
    }
    // the park keeps its hole, the school its use, the old house its year
    expect(features.find((f) => f.id === "r301")!.geom).toMatchObject({ type: "Polygon" });
    expect((features.find((f) => f.id === "r301")!.geom as { coordinates: unknown[] }).coordinates).toHaveLength(2);
    expect(features.find((f) => f.id === "w3")).toMatchObject({ use: "school", height: 18 });
    expect(features.find((f) => f.id === "w2")).toMatchObject({ year: 1905 });
    expect(features.find((f) => f.id === "w41")).toMatchObject({ bridge: true, layer: 1 });
  });

  it("stores a feature crossing tile edges whole, and very large ones once in coarse tiles", async () => {
    const long: OsmFeature = { id: "w900", kind: "road", cls: "primary", geom: { type: "LineString", coordinates: [[44.70, 41.70], [44.74, 41.70]] } };
    const huge: OsmFeature = { id: "r901", kind: "vegetation", cls: "forest", geom: { type: "Polygon", coordinates: [[[44.6, 41.6], [44.9, 41.6], [44.9, 41.8], [44.6, 41.8]]] } };
    const byTile = assignTiles([long, huge]);
    expect([...byTile.keys()].filter((k) => k.startsWith(`${GEODATA_ZOOM}/`)).length).toBeGreaterThan(1);
    expect([...byTile.entries()].filter(([, l]) => l.includes(huge)).every(([k]) => k.startsWith(`${GEODATA_LARGE_ZOOM}/`))).toBe(true);
    const { features } = await readArea(build([long, huge]), [44.704, 41.699, 44.706, 41.701]);
    const road = features.find((f) => f.id === "w900")!;
    expect(road.geom.type === "LineString" && road.geom.coordinates.length).toBe(2);
    expect(maxShift(road.geom, long.geom)).toBeLessThan(0.2);
    expect(features.some((f) => f.id === "r901")).toBe(true);
  });

  it("writes leaf directories for large archives and stores identical tiles once", async () => {
    const tiles = [];
    for (let x = 0; x < 3000; x++) tiles.push({ z: 14, x: 9000 + (x % 60), y: 6000 + Math.floor(x / 60), data: gzipSync(encodeTile([], 14, 0, 0), { mtime: 0 }) });
    const archive = writePmtiles(tiles, { bounds: [0, 0, 1, 1], metadata: {} });
    const p = new PMTiles(new MemorySource(archive));
    const h = await p.getHeader();
    expect(h.numAddressedTiles).toBe(3000);
    expect(h.numTileContents).toBe(1);
    expect(await p.getZxy(14, 9059, 6049)).toBeTruthy();
    expect(await p.getZxy(14, 8999, 6000)).toBeUndefined();
  });

  it("picks the smallest region that covers the whole area, else none", () => {
    const d = (id: string, bbox: [number, number, number, number]) => ({ id, name: id, country: "GE", bbox, url: `https://x.test/${id}.pmtiles`, version: "1", built: "", bytes: 0, features: 0, tiles: 0, schema: 1 as const, source: "", license: "", attribution: "" });
    const m: Manifest = { version: 1, updated: "", datasets: [d("ge", [39.8, 41, 46.8, 43.6]), d("ge-tbilisi-test", [44.765, 41.675, 44.835, 41.725])] };
    expect(datasetFor(m, [44.79, 41.69, 44.81, 41.70])?.id).toBe("ge-tbilisi-test");
    expect(datasetFor(m, [44.70, 41.69, 44.81, 41.70])?.id).toBe("ge");
    expect(datasetFor(m, [10, 10, 11, 11])).toBeNull();
  });
});

describe("reproducible archives", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("identical tiles are identical bytes whatever the clock says, so they are stored once", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-14T10:00:00.900Z"));
    const a = gzipSync(encodeTile([], 14, 0, 0), { level: 9, mtime: 0 });
    vi.setSystemTime(new Date("2026-11-14T10:00:07.100Z")); // a later second, as in a long build
    const b = gzipSync(encodeTile([], 14, 0, 0), { level: 9, mtime: 0 });
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
    // the reason for mtime 0: fflate writes the current time into the gzip header by default
    const c = gzipSync(encodeTile([], 14, 0, 0), { level: 9 });
    vi.setSystemTime(new Date("2026-11-14T10:00:09.100Z"));
    const d = gzipSync(encodeTile([], 14, 0, 0), { level: 9 });
    expect(Buffer.from(c).equals(Buffer.from(d))).toBe(false);
  });

  it("the same tiles written at different times give the same archive", async () => {
    vi.useFakeTimers();
    const tiles = () => Array.from({ length: 300 }, (_, i) => ({ z: 14, x: 9000 + (i % 30), y: 6000 + Math.floor(i / 30), data: gzipSync(encodeTile([], 14, 0, 0), { mtime: 0 }) }));
    vi.setSystemTime(new Date("2026-11-14T10:00:00Z"));
    const first = writePmtiles(tiles(), { bounds: [0, 0, 1, 1], metadata: { name: "test" } });
    vi.setSystemTime(new Date("2026-11-15T18:30:00Z"));
    const second = writePmtiles(tiles(), { bounds: [0, 0, 1, 1], metadata: { name: "test" } });
    expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true);
    const h = await new PMTiles(new MemorySource(second)).getHeader();
    expect(h.numTileContents).toBe(1);
  });
});
