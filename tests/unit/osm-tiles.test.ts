import { afterEach, describe, expect, it, vi } from "vitest";
import { areaBbox, loadOsmTiles } from "@/lib/client/osm-tiles";
import { childTiles, latToTileY, lngToTileX, mergeTileFeatures, OSM_MAX_TILES, tileBbox, tilesForArea, tilesForBbox, validTile } from "@/lib/geo/osm-tiles";
import type { OsmFeature } from "@/lib/geo/types";

const tbilisi = { center: [44.8015, 41.6938] as [number, number], width: 2000, height: 2000 };

describe("OSM tiles", () => {
  it("covers an area with tiles whose boxes contain it", () => {
    const bbox = areaBbox(tbilisi);
    const tiles = tilesForArea(bbox);
    expect(tiles.every((t) => t.z === 15)).toBe(true);
    const boxes = tiles.map(tileBbox);
    expect(Math.min(...boxes.map((b) => b[0]))).toBeLessThanOrEqual(bbox[0]);
    expect(Math.min(...boxes.map((b) => b[1]))).toBeLessThanOrEqual(bbox[1]);
    expect(Math.max(...boxes.map((b) => b[2]))).toBeGreaterThanOrEqual(bbox[2]);
    expect(Math.max(...boxes.map((b) => b[3]))).toBeGreaterThanOrEqual(bbox[3]);
    // a 2 km square at 41.7° N is a few z15 tiles (about 0.9 km across), never one huge request
    expect(tiles.length).toBeGreaterThanOrEqual(9);
    expect(tiles.length).toBeLessThanOrEqual(16);
  });

  it("uses coarser tiles for very large areas, keeping the request count bounded", () => {
    const big = areaBbox({ ...tbilisi, width: 15000, height: 10000 });
    const tiles = tilesForArea(big);
    expect(tiles.length).toBeLessThanOrEqual(OSM_MAX_TILES);
    expect(tiles[0].z).toBeLessThan(15);
  });

  it("round-trips tile maths and splits a tile into its four children", () => {
    const x = lngToTileX(44.8015, 15), y = latToTileY(41.6938, 15);
    const [w, s, e, n] = tileBbox({ z: 15, x, y });
    expect(w).toBeLessThanOrEqual(44.8015); expect(e).toBeGreaterThan(44.8015);
    expect(s).toBeLessThanOrEqual(41.6938); expect(n).toBeGreaterThan(41.6938);
    const kids = childTiles({ z: 15, x, y });
    expect(kids.map((k) => tilesForBbox(tileBbox(k), 15)[0])).toEqual(Array(4).fill({ z: 15, x, y }));
    expect(validTile({ z: 15, x, y })).toBe(true);
    for (const t of [{ z: 12, x: 0, y: 0 }, { z: 18, x: 0, y: 0 }, { z: 15, x: -1, y: 0 }, { z: 15, x: 2 ** 15, y: 0 }, { z: 15.5, x: 0, y: 0 }]) expect(validTile(t)).toBe(false);
  });

  it("keeps a feature that crosses tile edges once", () => {
    const f = (id: string, kind: OsmFeature["kind"] = "building"): OsmFeature => ({ id, kind, cls: "yes", geom: { type: "Point", coordinates: [0, 0] } });
    expect(mergeTileFeatures([[f("w1"), f("w2")], [f("w2"), f("w3")], [f("w1")]]).map((x) => x.id)).toEqual(["w1", "w2", "w3"]);
  });
});

describe("loading an area tile by tile", () => {
  afterEach(() => vi.unstubAllGlobals());
  const feat = (id: string): OsmFeature => ({ id, kind: "building", cls: "yes", geom: { type: "Point", coordinates: [44.8, 41.69] } });
  const ok = (features: OsmFeature[]) => new Response(JSON.stringify({ features, truncated: false }), { status: 200 });
  const small = { ...tbilisi, width: 300, height: 300 };

  it("retries busy tiles, splits dense ones and merges everything", async () => {
    const seen: string[] = [];
    const tries = new Map<string, number>();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      const path = String(url).replace("/api/osm/tile/", "");
      seen.push(path);
      const [z] = path.split("/").map(Number);
      const n = (tries.get(path) ?? 0) + 1; tries.set(path, n);
      if (n === 1 && z === 15) return new Response(JSON.stringify({ error: { message: "busy" } }), { status: 503 });
      if (z === 15) return new Response(JSON.stringify({ error: { message: "dense", fields: { split: "true" } } }), { status: 413 });
      return ok([feat("w1"), feat(`w-${path}`)]);
    }));
    const progress: [number, number][] = [];
    const r = await loadOsmTiles(small, { onProgress: (d, t) => progress.push([d, t]) });
    const base = tilesForArea(areaBbox(small)).length;
    expect(r.failed).toBe(0);
    expect(r.total).toBe(base * 4);
    // the shared way once, plus one per child tile
    expect(r.features.length).toBe(1 + base * 4);
    expect(seen.filter((s) => s.startsWith("16/")).length).toBe(base * 4);
    expect(progress.at(-1)).toEqual([base * 4, base * 4]);
  }, 30_000);

  it("reports tiles that keep failing instead of returning a silently partial map", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { message: "OpenStreetMap servers are busy right now." } }), { status: 503 })));
    const r = await loadOsmTiles(small);
    expect(r.failed).toBe(r.total);
    expect(r.error).toMatch(/busy/);
  }, 30_000);

  it("does not retry requests that cannot succeed", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ error: { message: "Unknown tile." } }), { status: 404 }));
    vi.stubGlobal("fetch", f);
    const r = await loadOsmTiles(small);
    expect(f).toHaveBeenCalledTimes(r.total);
  });
});
