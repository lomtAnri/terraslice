import { describe, expect, it } from "vitest";
import { clock, dateLabel, localToUtc, seasonDates, sunDay, sunPath, sunPosition, sunVector, tzOffsetMinutes, utcLabel } from "@/lib/geo/sun";

const KIKETI = { lat: 41.648, lng: 44.709, tz: "Asia/Tbilisi" };
const minutes = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

describe("sun", () => {
  it("finds the equinoxes and solstices", () => {
    // the December solstice is on the 21st at 20:50 UTC: already the 22nd in Tbilisi
    expect(seasonDates(2026, "Asia/Tbilisi")).toEqual({ march: "2026-03-20", june: "2026-06-21", september: "2026-09-23", december: "2026-12-22" });
    expect(seasonDates(2026, "Europe/London").december).toBe("2026-12-21");
    // the June solstice (21st, 08:24 UTC) is still the 20th in Hawaii
    expect(seasonDates(2026, "Pacific/Honolulu").june).toBe("2026-06-20");
  });

  it("matches the times on an ArchiCAD insolation sheet for Kiketi within two minutes", () => {
    // sunrise, solar noon and sunset from the sheet
    const sheet: [string, string, string, string][] = [
      ["2026-06-21", "05:28", "13:03", "20:39"],
      ["2026-09-22", "06:50", "12:54", "18:57"],
      ["2026-03-20", "07:06", "13:09", "19:13"],
      ["2026-12-21", "08:25", "12:59", "17:34"],
    ];
    for (const [date, rise, noon, set] of sheet) {
      const d = sunDay(date, KIKETI.lat, KIKETI.lng, KIKETI.tz);
      expect(Math.abs(minutes(clock(d.sunrise!, KIKETI.tz)) - minutes(rise))).toBeLessThanOrEqual(2);
      expect(Math.abs(minutes(clock(d.noon, KIKETI.tz)) - minutes(noon))).toBeLessThanOrEqual(2);
      expect(Math.abs(minutes(clock(d.sunset!, KIKETI.tz)) - minutes(set))).toBeLessThanOrEqual(2);
    }
  });

  it("puts the sun due south at solar noon, at the expected height, and on the horizon at sunrise", () => {
    const d = sunDay("2026-06-21", KIKETI.lat, KIKETI.lng, KIKETI.tz);
    const p = sunPosition(d.noon, KIKETI.lat, KIKETI.lng);
    expect(p.azimuth).toBeCloseTo(180, 0);
    // 90 − latitude + 23.44
    expect(p.altitude).toBeCloseTo(90 - 41.648 + 23.44, 0);
    const r = sunPosition(d.sunrise!, KIKETI.lat, KIKETI.lng);
    expect(Math.abs(r.altitude)).toBeLessThan(0.6);
    expect(r.azimuth).toBeGreaterThan(55);
    expect(r.azimuth).toBeLessThan(65);
    const v = sunVector(p);
    expect(v[1]).toBeLessThan(0); // towards the south
    expect(Math.hypot(...v)).toBeCloseTo(1, 9);
    const path = sunPath(d, KIKETI.lat, KIKETI.lng, 48);
    expect(path).toHaveLength(49);
    expect(Math.max(...path.map((q) => q.altitude))).toBeCloseTo(p.altitude, 0);
  });

  it("handles the polar day and night and the southern hemisphere", () => {
    expect(sunDay("2026-06-21", 78.2, 15.6, "Arctic/Longyearbyen").polar).toBe("day");
    expect(sunDay("2026-12-21", 78.2, 15.6, "Arctic/Longyearbyen").polar).toBe("night");
    const syd = sunDay("2026-12-21", -33.87, 151.21, "Australia/Sydney");
    expect(syd.polar).toBeNull();
    expect(sunPosition(syd.noon, -33.87, 151.21).azimuth).toBeLessThan(5);
  });

  it("converts clock times with daylight saving", () => {
    expect(tzOffsetMinutes(Date.UTC(2026, 6, 1), "America/New_York")).toBe(-240);
    expect(tzOffsetMinutes(Date.UTC(2026, 0, 1), "America/New_York")).toBe(-300);
    expect(new Date(localToUtc(2026, 7, 1, 9, 30, "America/New_York")).toISOString()).toBe("2026-07-01T13:30:00.000Z");
    expect(clock(Date.UTC(2026, 5, 21, 9, 2, 40), "Asia/Tbilisi")).toBe("13:03");
    expect(utcLabel(Date.UTC(2026, 5, 21), "Asia/Tbilisi")).toBe("UTC+4");
    expect(utcLabel(Date.UTC(2026, 5, 21), "Asia/Kolkata")).toBe("UTC+5:30");
    expect(dateLabel("2026-06-21")).toBe("June 21");
  });
});

describe("site time zones", () => {
  it("looks up the zone of a place, not the viewer's", async () => {
    const { siteTimeZone } = await import("@/lib/geo/sun");
    expect(await siteTimeZone(41.648, 44.709)).toBe("Asia/Tbilisi");
    expect(await siteTimeZone(40.7058, -73.9965)).toBe("America/New_York");
    expect(await siteTimeZone(41.65, 41.64)).toBe("Asia/Tbilisi"); // Batumi
  });
});

describe("sun study model", () => {
  it("packs the terrain, buildings and trees, and draws the plan for the drape", async () => {
    const { buildScene, heightSampler } = await import("@/lib/geo/scene");
    const { buildSunGeometry, drapeSize, drawDrape, SUN_MAX_TREES } = await import("@/lib/geo/sun-model");
    const { DEFAULT_SETTINGS } = await import("@/lib/settings");
    const { Projector } = await import("@/lib/geo/projection");
    const { AREA, syntheticFeatures, syntheticGrid } = await import("./helpers");
    const grid = syntheticGrid();
    const scene = buildScene(AREA, grid, syntheticFeatures(), DEFAULT_SETTINGS);
    const s = { ...DEFAULT_SETTINGS, terrain: { ...DEFAULT_SETTINGS.terrain, exaggeration: 2 } };
    const g = buildSunGeometry(scene, heightSampler(grid, new Projector(AREA)), s);
    expect(g.terrain.nx * g.terrain.ny).toBe(g.terrain.z.length);
    expect(g.terrain.minX).toBeCloseTo(-400, 6);
    expect(g.buildings.indices.length % 3).toBe(0);
    expect(g.buildings.positions.length).toBeGreaterThan(0);
    expect(g.trees.length / 4).toBeLessThanOrEqual(SUN_MAX_TREES);
    expect(g.trees.length / 4).toBe(scene.trees.length + scene.standTrees.length);
    // tree ground is exaggerated with the terrain
    expect(g.trees[2]).toBeGreaterThan(900);
    expect(g.exaggeration).toBe(2);
    expect(drapeSize(scene.bounds)).toEqual({ W: 3072, H: 2304 });
    const calls: string[] = [];
    const ctx = new Proxy({}, { get: (_t, k) => (typeof k === "string" && !["fillStyle", "strokeStyle", "lineWidth", "lineCap", "lineJoin"].includes(k) ? (...a: unknown[]) => { calls.push(k); void a; } : undefined), set: () => true });
    drawDrape(ctx as never, scene, 3072, 2304);
    expect(calls[0]).toBe("fillRect");
    expect(calls.filter((c) => c === "stroke").length).toBeGreaterThan(scene.contours.length);
  });
});
