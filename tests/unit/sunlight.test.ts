import { describe, expect, it } from "vitest";
import { heightField, hoursLabel, periodDates, sunBand, sunHours, sunlit, sunSamples } from "@/lib/geo/sunlight";
import { sunDay } from "@/lib/geo/sun";

const flat = () => 0;
const box = (x0: number, y0: number, x1: number, y1: number, top: number) => ({ rings: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as [number, number][]], top });
const spec = (n: number, cell: number) => ({ nx: n, ny: n, cell, x0: -(n * cell) / 2, y0: -(n * cell) / 2 });
const idx = (f: { nx: number; cell: number; x0: number; y0: number }, x: number, y: number) => Math.floor((y - f.y0) / f.cell) * f.nx + Math.floor((x - f.x0) / f.cell);

describe("sun samples", () => {
  it("add up to the day length", () => {
    // Tbilisi, June solstice: about 15 h 10 min from sunrise to sunset
    const lat = 41.72, lng = 44.79;
    const day = sunDay("2026-06-21", lat, lng, "Asia/Tbilisi");
    const len = (day.sunset!.getTime() - day.sunrise!.getTime()) / 3_600_000;
    const sum = sunSamples(["2026-06-21"], lat, lng, 5).reduce((a, s) => a + s.hours, 0);
    expect(Math.abs(sum - len)).toBeLessThan(0.15);
    expect(sunSamples(["2026-06-21"], lat, lng, 5).every((s) => s.altitude > 0)).toBe(true);
  });

  it("average over several days", () => {
    const one = sunSamples(["2026-03-21"], 0, 0, 10).reduce((a, s) => a + s.hours, 0);
    const two = sunSamples(["2026-03-21", "2026-09-21"], 0, 0, 10).reduce((a, s) => a + s.hours, 0);
    expect(one).toBeGreaterThan(11.8);
    expect(Math.abs(two - one)).toBeLessThan(0.2);
  });

  it("are none in the polar night", () => {
    expect(sunSamples(["2026-12-21"], 80, 15, 15)).toHaveLength(0);
  });

  it("periods pick the 21st of each month", () => {
    expect(periodDates("day", "2026-05-03")).toEqual(["2026-05-03"]);
    expect(periodDates("year", "2026-05-03")).toHaveLength(12);
    expect(periodDates("octmar", "2026-05-03")).toEqual(["2026-10-21", "2026-11-21", "2026-12-21", "2026-01-21", "2026-02-21", "2026-03-21"]);
    expect(periodDates("aprsep", "2026-05-03")[0]).toBe("2026-04-21");
  });
});

describe("shadow sweep", () => {
  it("leaves flat open ground in sun", () => {
    const f = heightField(spec(40, 2), flat, []);
    const lit = sunlit(f, 200, 15, new Uint8Array(40 * 40));
    expect(lit.every((v) => v === 1)).toBe(true);
  });

  it("casts a building's shadow away from the sun, as long as height ÷ tan(altitude)", () => {
    // a 20 m block at the centre, sun low in the east (10°): the shadow reaches about 113 m west
    const f = heightField(spec(200, 2), flat, [box(-5, -5, 5, 5, 20)]);
    const lit = sunlit(f, 90, 10, new Uint8Array(200 * 200));
    expect(lit[idx(f, -20, 0)]).toBe(0);
    expect(lit[idx(f, -100, 0)]).toBe(0);
    expect(lit[idx(f, -130, 0)]).toBe(1);
    expect(lit[idx(f, 20, 0)]).toBe(1); // the sunny side
    expect(lit[idx(f, -40, 20)]).toBe(1); // beside the shadow
    expect(lit[idx(f, 0, 0)]).toBe(1); // the roof
  });

  it("handles diagonal sun", () => {
    // sun from the south-east at 45°: a 10 m block shades about 10 m to the north-west
    const f = heightField(spec(100, 1), flat, [box(-2, -2, 2, 2, 10)]);
    const lit = sunlit(f, 135, 45, new Uint8Array(100 * 100));
    expect(lit[idx(f, -5, 5)]).toBe(0);
    expect(lit[idx(f, -12, 12)]).toBe(1);
    expect(lit[idx(f, 5, -5)]).toBe(1);
  });

  it("shades a slope that faces away from a low sun", () => {
    // ground falls 1 m per metre to the north (45°); a sun from the south at 30° cannot reach it
    const f = heightField(spec(60, 1), (_x, y) => -y, []);
    const lit = sunlit(f, 180, 30, new Uint8Array(60 * 60));
    expect(lit[idx(f, 0, 10)]).toBe(0);
    // and a sun at 60° can
    expect(sunlit(f, 180, 60, new Uint8Array(60 * 60))[idx(f, 0, 10)]).toBe(1);
  });

  it("lets tree crowns shade when given", () => {
    const f = heightField(spec(80, 1), flat, [], [{ x: 0, y: 0, top: 10, r: 3 }]);
    expect(f.cover[idx(f, 0, 0)]).toBe(2);
    const lit = sunlit(f, 180, 45, new Uint8Array(80 * 80));
    expect(lit[idx(f, 0, -6)]).toBe(1);
    expect(lit[idx(f, 0, 6)]).toBe(0);
  });
});

describe("sun hours", () => {
  it("are fewer north of a building than south of it (northern hemisphere)", () => {
    const f = heightField(spec(120, 1.5), flat, [box(-15, -4, 15, 4, 18)]);
    const h = sunHours(f, sunSamples(["2026-03-21"], 41.7, 44.8, 10));
    const south = h[idx(f, 0, -12)], north = h[idx(f, 0, 8)], open = h[idx(f, -80, -80)];
    expect(open).toBeGreaterThan(11.5);
    expect(south).toBeGreaterThan(11);
    expect(north).toBeLessThan(3);
  });

  it("band and label", () => {
    expect(sunBand(0)).toBe(0);
    expect(sunBand(1.99)).toBe(1);
    expect(sunBand(5)).toBe(4);
    expect(sunBand(20)).toBe(9);
    expect(hoursLabel(3 + 1 / 3)).toBe("3 h 20 min");
    expect(hoursLabel(0.5)).toBe("30 min");
    expect(hoursLabel(2)).toBe("2 h");
  });
});
