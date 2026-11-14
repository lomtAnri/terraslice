import { describe, expect, it } from "vitest";
import { COMPARE_A, COMPARE_B, compareStyle, providerSatellite } from "@/lib/client/map-style";
import {
  builtinProviders, defaultHlsDate, esriProvider, formatResolution, hlsProvider, intersects, oamProvider, parseOamFeature,
  PROVIDER_ID_RE, qualityOf, recommend, SENTINEL_2016, USGS_IMAGERY, type ProbeResult,
} from "@/lib/imagery/providers";

describe("imagery providers", () => {
  it("lists Esri only with a key, and the other sources always", () => {
    expect(builtinProviders({}).map((p) => p.id)).toEqual(["s2-2016", "hls", "usgs"]);
    expect(builtinProviders({ arcgisKey: "k" }).map((p) => p.id)).toEqual(["esri", "s2-2016", "hls", "usgs"]);
    expect(esriProvider(" a b ").tiles[0]).toContain("token=a%20b");
  });

  it("states the published resolution of each source and no invented date", () => {
    expect(SENTINEL_2016.resolutionM).toBe(10);
    expect(SENTINEL_2016.license).toBe("CC BY 4.0");
    expect(hlsProvider("2026-11-01").resolutionM).toBe(30);
    expect(hlsProvider("2026-11-01").tiles[0]).toContain("/2026-11-01/GoogleMapsCompatible_Level12/");
    expect(esriProvider("k").resolutionM).toBeNull(); // varies by place: read from Esri's metadata
    expect(USGS_IMAGERY.bounds).toBeDefined();
    expect(defaultHlsDate(new Date("2026-11-14T12:00:00Z"))).toBe("2026-11-04");
  });

  it("reads OpenAerialMap STAC items and skips ones that are not openly licensed", () => {
    const f = { id: "abc", bbox: [44.8, 41.7, 44.82, 41.72], properties: { title: "Survey", gsd: 0.15, license: "CC-BY-4.0", start_datetime: "2025-05-31T20:00:00Z", "oam:platform_type": "uav", providers: [{ name: "Pilot" }] } };
    const it1 = parseOamFeature(f)!;
    expect(it1).toMatchObject({ id: "abc", title: "Survey", gsd: 0.15, date: "2025-05-31T20:00:00Z", producer: "Pilot", platform: "uav" });
    expect(parseOamFeature({ ...f, properties: { ...f.properties, license: "CC-BY-NC-4.0" } })).toBeNull();
    expect(parseOamFeature({ id: 1 })).toBeNull();
    const p = oamProvider(it1);
    expect(p.id).toBe("oam:abc");
    expect(p.resolutionText).toBe("15 cm");
    expect(p.bounds).toEqual([44.8, 41.7, 44.82, 41.72]);
    expect(p.tiles[0]).toContain("/items/abc/tiles/WebMercatorQuad/{z}/{x}/{y}.png");
    expect(intersects(p, [44.81, 41.71, 44.9, 41.8])).toBe(true);
    expect(intersects(p, [10, 10, 11, 11])).toBe(false);
  });

  it("rates quality approximately from resolution and coverage", () => {
    expect(qualityOf(0.3)).toBe("high");
    expect(qualityOf(10)).toBe("medium");
    expect(qualityOf(30)).toBe("low");
    expect(qualityOf(null)).toBe("unknown");
    expect(qualityOf(0.3, 0.3)).toBe("medium"); // mostly missing here
    expect(qualityOf(10, 0)).toBe("unknown");
    expect(formatResolution(0.34)).toBe("34 cm");
    expect(formatResolution(1.25)).toBe("1.3 m");
  });

  it("recommends the finest source that actually has imagery, with measured reasons", () => {
    const r = (o: Partial<ProbeResult> & { id: ProbeResult["id"] }): ProbeResult => ({ name: o.id, coverage: 1, failed: 0, probed: 4, resolutionM: null, date: null, cloud: null, inBounds: true, ...o });
    const rec = recommend([
      r({ id: "s2-2016", resolutionM: 10, date: "2016-06-01" }),
      r({ id: "esri", resolutionM: 0.34, date: "2025-10-09" }),
      r({ id: "hls", resolutionM: 30, coverage: 0.25, failed: 3 }),
      r({ id: "usgs", resolutionM: 1, inBounds: false, coverage: 0, probed: 0 }),
      r({ id: "oam:x", resolutionM: 0.12, coverage: 0 }),
    ]);
    expect(rec.best).toBe("esri");
    expect(rec.ranked.map((x) => x.id).slice(0, 2)).toEqual(["esri", "s2-2016"]);
    const esri = rec.ranked[0];
    expect(esri.quality).toBe("high");
    expect(esri.reasons.join(" ")).toMatch(/Resolution 34 cm/);
    expect(esri.reasons.join(" ")).toMatch(/Taken 2025-10-09/);
    expect(rec.ranked.find((x) => x.id === "oam:x")!.reasons[0]).toMatch(/No imagery here/);
    expect(rec.ranked.find((x) => x.id === "usgs")!.reasons[0]).toMatch(/Outside/);
    expect(recommend([r({ id: "hls", coverage: 0 })]).best).toBeNull();
    expect(recommend([r({ id: "s2-2016", resolutionM: 10, dateText: "2016–2017 composite" })]).ranked[0].reasons).toContain("Date: 2016–2017 composite.");
  });

  it("validates stored preferences", () => {
    for (const ok of ["esri", "s2-2016", "hls", "usgs", "oam:68507fd4e0b4c808ff6073e0"]) expect(PROVIDER_ID_RE.test(ok)).toBe(true);
    for (const bad of ["google", "oam:", "oam:../x", "esri;drop"]) expect(PROVIDER_ID_RE.test(bad)).toBe(false);
  });
});

describe("comparison style", () => {
  it("puts provider B (with its own blank background) above provider A, ready to be clipped", () => {
    const s = compareStyle(SENTINEL_2016, hlsProvider("2026-11-01"), false);
    expect(s.layers.map((l) => l.id)).toEqual(["cmp-bg", COMPARE_A, "cmp-b-bg", COMPARE_B]);
    // B's background must be translucent so MapLibre draws it in the same pass as the clip
    const bBg = s.layers[2] as unknown as { paint: Record<string, number> };
    expect(bBg.paint["background-opacity"]).toBeLessThan(1);
    expect(Object.keys(s.sources)).toEqual([COMPARE_A, COMPARE_B]);
    const side = compareStyle(USGS_IMAGERY, null, true);
    expect(side.layers.map((l) => l.id)).toEqual(["cmp-bg", COMPARE_A]);
    expect((side.sources[COMPARE_A] as { bounds?: number[] }).bounds).toEqual(USGS_IMAGERY.bounds);
  });

  it("turns a provider into the Satellite basemap source", () => {
    expect(providerSatellite(USGS_IMAGERY)).toMatchObject({ id: "usgs", maxzoom: 16, bounds: USGS_IMAGERY.bounds });
  });
});
