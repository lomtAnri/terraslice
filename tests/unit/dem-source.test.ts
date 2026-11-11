import { describe, expect, it } from "vitest";
import { encodeTerrarium, terrariumAt, type DecodedTile } from "@/lib/geo/dem-repair";
import { createDemSource } from "@/lib/geo/dem-source";

// a smooth surface in metres, defined in world-fraction coordinates so it is the same at every zoom
const surface = (u: number, v: number) => 300 + 40000 * (u - 0.6172) + 9000 * (v - 0.3713) + 25 * Math.sin(u * 4e4);

function tile(z: number, x: number, y: number, size: number, f = surface): Uint8ClampedArray {
  const t = new Uint8ClampedArray(size * size * 4);
  const n = size * 2 ** z;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) encodeTerrarium(t, (j * size + i) * 4, f((x * size + i + 0.5) / n, (y * size + j + 0.5) / n));
  return t;
}

type Reply = { status: number; tile?: DecodedTile };
/** A fake network: `route(url)` decides the reply; every request is logged. */
function network(route: (host: "mt" | "aws", z: number, x: number, y: number) => Reply | "throw") {
  const log: string[] = [];
  const byBlob = new Map<Blob, DecodedTile>();
  const fetchFn = (async (u: RequestInfo | URL) => {
    const url = String(u);
    log.push(url);
    const m = /\/(\d+)\/(\d+)\/(\d+)\.(webp|png)$/.exec(url)!;
    const r = route(m[4] === "webp" ? "mt" : "aws", +m[1], +m[2], +m[3]);
    if (r === "throw") throw new TypeError("Failed to fetch");
    const blob = new Blob([url]);
    if (r.tile) byBlob.set(blob, r.tile);
    return { status: r.status, ok: r.status >= 200 && r.status < 300, blob: async () => blob } as Response;
  }) as typeof fetch;
  const decode = async (b: Blob) => byBlob.get(b)!;
  return { log, fetchFn, decode };
}

const URLS = { primary: "https://mt.test/{z}/{x}/{y}.webp", fallback: "https://aws.test/{z}/{x}/{y}.png" };
const Z = 15, X = 20226, Y = 12167;

describe("elevation source", () => {
  it("cuts a 256 px tile out of the 512 px tile one level up, exactly", async () => {
    const net = network((h, z, x, y) => (h === "mt" ? { status: 200, tile: { data: tile(z, x, y, 512), size: 512 } } : { status: 500 }));
    const src = createDemSource(URLS, { fetch: net.fetchFn, decode: net.decode });
    const t = (await src.tile(Z, X, Y))!;
    expect(t).toMatchObject({ source: "mapterhorn", upsampled: 0, patched: 0 });
    const truth = tile(Z, X, Y, 256);
    for (const p of [0, 1000, 32896, 65535]) expect(terrariumAt(t.data, p * 4)).toBeCloseTo(terrariumAt(truth, p * 4), 2);
    expect(net.log).toEqual(["https://mt.test/14/10113/6083.webp"]);
  });

  it("enlarges the deepest level that exists where finer data is missing", async () => {
    const net = network((h, z, x, y) => (h === "mt" && z <= 12 ? { status: 200, tile: { data: tile(z, x, y, 512), size: 512 } } : { status: 404 }));
    const src = createDemSource(URLS, { fetch: net.fetchFn, decode: net.decode });
    const t = (await src.tile(Z, X, Y))!;
    expect(t).toMatchObject({ source: "mapterhorn", upsampled: 2 });
    expect(net.log).toEqual(["https://mt.test/14/10113/6083.webp", "https://mt.test/13/5056/3041.webp", "https://mt.test/12/2528/1520.webp"]);
    // bilinear from 4× coarser data: close to the surface, not exact
    const truth = tile(Z, X, Y, 256);
    let worst = 0;
    for (let p = 0; p < 65536; p += 97) worst = Math.max(worst, Math.abs(terrariumAt(t.data, p * 4) - terrariumAt(truth, p * 4)));
    expect(worst).toBeLessThan(3);
  });

  it("shares parent tiles between neighbours and remembers what is missing", async () => {
    const net = network((h, z, x, y) => (h === "mt" && z <= 12 ? { status: 200, tile: { data: tile(z, x, y, 512), size: 512 } } : { status: 404 }));
    const src = createDemSource(URLS, { fetch: net.fetchFn, decode: net.decode });
    await Promise.all([[X, Y], [X + 1, Y], [X, Y + 1], [X + 1, Y + 1]].map(([x, y]) => src.tile(Z, x, y)));
    expect(new Set(net.log).size).toBe(net.log.length);
  });

  it("falls back to Terrain Tiles when the main service is down, and repairs black tiles there", async () => {
    const black = () => { const t = new Uint8ClampedArray(256 * 256 * 4); for (let k = 3; k < t.length; k += 4) t[k] = 255; return t; };
    const net = network((h, z, x, y) => {
      if (h === "mt") return "throw";
      if (z === Z) return { status: 200, tile: { data: black(), size: 256 } };
      return { status: 200, tile: { data: tile(z, x, y, 256), size: 256 } };
    });
    const src = createDemSource(URLS, { fetch: net.fetchFn, decode: net.decode });
    const t = (await src.tile(Z, X, Y))!;
    expect(t).toMatchObject({ source: "aws", patched: 65536 });
    expect(src.stillMissing(t)).toBe(0);
    expect(terrariumAt(t.data, 32896 * 4)).toBeCloseTo(terrariumAt(tile(Z, X, Y, 256), 32896 * 4), 0);
  });

  it("fills the main service's own empty pixels from the fallback", async () => {
    const holey = (z: number, x: number, y: number) => { const t = tile(z, x, y, 512); for (let k = 0; k < 512 * 40 * 4; k += 4) t.set([0, 0, 0, 255], k); return t; };
    const net = network((h, z, x, y) => (h === "mt" ? { status: 200, tile: { data: holey(z, x, y), size: 512 } } : { status: 200, tile: { data: tile(z, x, y, 256), size: 256 } }));
    const src = createDemSource(URLS, { fetch: net.fetchFn, decode: net.decode });
    const top = (await src.tile(Z, X, Y - 1 + (Y % 2 === 0 ? 1 : 0)))!; // the upper child of its parent, which holds the empty rows
    expect(top.source).toBe("mapterhorn");
    expect(top.patched).toBeGreaterThan(0);
    expect(src.stillMissing(top)).toBe(0);
  });

  it("returns null when neither service has the tile, and an error when both fail", async () => {
    const none = network(() => ({ status: 404 }));
    expect(await createDemSource(URLS, { fetch: none.fetchFn, decode: none.decode }).tile(Z, X, Y)).toBeNull();
    const down = network((h) => (h === "mt" ? "throw" : { status: 503 }));
    await expect(createDemSource(URLS, { fetch: down.fetchFn, decode: down.decode }).tile(Z, X, Y)).rejects.toThrow();
  }, 15_000);

  it("works without a main service", async () => {
    const net = network((h, z, x, y) => (h === "aws" ? { status: 200, tile: { data: tile(z, x, y, 256), size: 256 } } : { status: 500 }));
    const t = (await createDemSource({ primary: null, fallback: URLS.fallback }, { fetch: net.fetchFn, decode: net.decode }).tile(Z, X, Y))!;
    expect(t.source).toBe("aws");
    expect(net.log.every((u) => u.startsWith("https://aws.test/"))).toBe(true);
  });
});

describe("elevation source at zoom 0", () => {
  it("halves the 512 px world tile instead of asking the fallback", async () => {
    // at world scale the test surface leaves the Terrarium range, so use a gentle one
    const net = network((h, z, x, y) => (h === "mt" ? { status: 200, tile: { data: tile(z, x, y, 512, (u) => 100 + 50 * u), size: 512 } } : { status: 500 }));
    const t = (await createDemSource(URLS, { fetch: net.fetchFn, decode: net.decode }).tile(0, 0, 0))!;
    expect(t).toMatchObject({ source: "mapterhorn", upsampled: 0 });
    expect(net.log).toEqual(["https://mt.test/0/0/0.webp"]);
  });
});
