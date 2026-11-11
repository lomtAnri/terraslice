import { describe, expect, it } from "vitest";
import { blitTerrariumTile, emptyGrid, fillGaps, levelTile, levelWater } from "@/lib/geo/dem";
import { countNoData, encodeTerrarium, fillFromParent, fillNearest, isNoData, repairTile, terrariumAt } from "@/lib/geo/dem-repair";

const S = 256;

/** A Terrarium tile whose height is f(global pixel x, global pixel y) at zoom z (pixel centres). */
function tile(z: number, x: number, y: number, f: (gx: number, gy: number, z: number) => number): Uint8ClampedArray {
  const t = new Uint8ClampedArray(S * S * 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) encodeTerrarium(t, (j * S + i) * 4, f(x * S + i + 0.5, y * S + j + 0.5, z));
  return t;
}

/** The black "no data" tiles the AWS service returns. */
const black = () => { const t = new Uint8ClampedArray(S * S * 4); for (let k = 3; k < t.length; k += 4) t[k] = 255; return t; };

// a smooth slope in metres, defined in zoom-independent (world fraction) coordinates
const slope = (gx: number, gy: number, z: number) => 200 + 300 * (gx / (S * 2 ** z) - 0.617) * 1000 + 50 * (gy / (S * 2 ** z) - 0.371) * 1000;

describe("Terrarium gaps", () => {
  it("decodes black pixels as no data and real heights as data", () => {
    const t = black();
    expect(terrariumAt(t, 0)).toBe(-32768);
    expect(isNoData(-32768)).toBe(true);
    expect(isNoData(-430)).toBe(false); // Dead Sea shore
    expect(isNoData(Number.NaN)).toBe(true);
    expect(countNoData(t, S)).toBe(S * S);
  });

  it("encodes and decodes heights to within 1/256 m", () => {
    const t = new Uint8ClampedArray(4);
    for (const h of [-11000, -0.5, 0, 248.4, 5642.25]) { encodeTerrarium(t, 0, h); expect(terrariumAt(t, 0)).toBeCloseTo(h, 2); }
  });

  it("rebuilds a black tile from its parent", () => {
    const z = 14, x = 10113, y = 6083;
    const child = black();
    const parent = tile(z - 1, x >> 1, y >> 1, slope);
    const left = fillFromParent(child, S, x, y, parent, S, 1);
    expect(left).toBe(0);
    const truth = tile(z, x, y, slope);
    let worst = 0;
    // a linear slope is reproduced exactly by bilinear sampling, apart from the clamped outer half pixel
    for (let j = 2; j < S - 2; j++) for (let i = 2; i < S - 2; i++) {
      const k = (j * S + i) * 4;
      worst = Math.max(worst, Math.abs(terrariumAt(child, k) - terrariumAt(truth, k)));
    }
    expect(worst).toBeLessThan(0.05);
  });

  it("only touches the missing pixels and skips the parent's own gaps", () => {
    const z = 14, x = 10113, y = 6083;
    const child = tile(z, x, y, () => 500);
    for (let j = 0; j < 40; j++) for (let i = 0; i < S; i++) child.set([0, 0, 0, 255], (j * S + i) * 4); // top strip missing
    const parent = tile(z - 1, x >> 1, y >> 1, () => 480);
    // parent has a gap too, in the corner above our strip
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) parent.set([0, 0, 0, 255], (j * S + i) * 4);
    fillFromParent(child, S, x, y, parent, S, 1);
    expect(countNoData(child, S)).toBe(0);
    expect(terrariumAt(child, (100 * S + 100) * 4)).toBe(500); // untouched
    expect(terrariumAt(child, (10 * S + 200) * 4)).toBeCloseTo(480, 2); // rebuilt
  });

  it("walks up to the first complete ancestor and reports the result", async () => {
    const z = 15, x = 20226, y = 12166;
    const child = black();
    const asked: string[] = [];
    const getTile = async (pz: number, px: number, py: number) => {
      asked.push(`${pz}/${px}/${py}`);
      if (pz === 14) return { data: black(), size: S }; // the parent row is empty too, as on AWS
      return { data: tile(pz, px, py, slope), size: S };
    };
    const r = await repairTile(child, S, z, x, y, getTile);
    expect(r).toEqual({ missing: S * S, left: 0 });
    expect(asked).toEqual(["14/10113/6083", "13/5056/3041"]);
    const truth = tile(z, x, y, slope);
    expect(terrariumAt(child, (128 * S + 128) * 4)).toBeCloseTo(terrariumAt(truth, (128 * S + 128) * 4), 1);
  });

  it("leaves a complete tile alone without fetching anything", async () => {
    const t = tile(14, 1, 1, () => 300);
    let calls = 0;
    const r = await repairTile(t, S, 14, 1, 1, async () => { calls++; return null; });
    expect(r).toEqual({ missing: 0, left: 0 });
    expect(calls).toBe(0);
  });

  it("fills what the ancestors cannot from the nearest valid pixel", () => {
    const t = tile(14, 1, 1, () => 120);
    for (let i = 0; i < S; i++) t.set([0, 0, 0, 255], (5 * S + i) * 4);
    expect(fillNearest(t, S)).toBe(true);
    expect(countNoData(t, S)).toBe(0);
    expect(terrariumAt(t, (5 * S + 9) * 4)).toBe(120);
    expect(fillNearest(black(), S)).toBe(false);
  });

  it("keeps no-data pixels out of the engine's elevation grid", () => {
    const g = emptyGrid(14, [0, 0, 512, 256]);
    blitTerrariumTile(g, { z: 14, x: 0, y: 0 }, tile(14, 0, 0, () => 250));
    blitTerrariumTile(g, { z: 14, x: 1, y: 0 }, black());
    expect(Number.isNaN(g.data[300])).toBe(true);
    fillGaps(g);
    let min = Infinity;
    for (const v of g.data) min = Math.min(min, v);
    expect(min).toBe(250);
  });

  it("never levels water to a no-data height", () => {
    const t = tile(14, 0, 0, () => 250);
    const rings = [[[-180, 85], [-179.99, 85], [-179.99, 84.99], [-180, 84.99], [-180, 85]]] as [number, number][][];
    expect(levelTile(t, S, 14, 0, 0, [{ level: Number.NaN, rings }, { level: -32768, rings }])).toBe(false);
    expect(countNoData(t, S)).toBe(0);
    // a lake over a grid that still holds raw no-data values gets its level from the valid cells only
    const g = emptyGrid(14, [0, 0, 64, 64]);
    g.data.fill(100);
    for (let k = 0; k < 64 * 20; k++) g.data[k] = -32768;
    // grid pixels x 5…60, y 10…50: part of it over the no-data rows
    const lake = [[[-179.9996, 85.05105], [-179.9949, 85.05105], [-179.9949, 85.05076], [-179.9996, 85.05076], [-179.9996, 85.05105]]] as [number, number][][];
    const r = levelWater(g, [lake]);
    expect(r.levels).toHaveLength(1);
    expect(r.levels[0].level).toBe(100);
  });
});
