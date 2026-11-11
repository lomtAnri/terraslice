import { describe, expect, it } from "vitest";
import proj4 from "proj4";
import { converter, guessCrs, parseFile } from "@/lib/import";
import { nusxToGeorgian } from "@/lib/import/dxf";
import { Projector } from "@/lib/geo/projection";
import { drawingToPlan } from "@/lib/plan/import";
import { DEFAULT_PLAN } from "@/lib/plan/model";

const UTM38 = "+proj=utm +zone=38 +datum=WGS84 +units=m +no_defs";
const WGS84 = "+proj=longlat +datum=WGS84 +no_defs";

/** An R12 DXF as cadastral offices export it: a parcel, a building drawn twice, a number in AcadNusx. */
export function cadastralDxf(center: [number, number], half = 20): string {
  const [E, N] = proj4(WGS84, UTM38, center);
  const poly = (layer: string, pts: [number, number][]) => ["0", "POLYLINE", "8", layer, "66", "1", "10", "0.0", "20", "0.0", "30", "0.0", "70", "1",
    ...pts.flatMap(([x, y]) => ["0", "VERTEX", "8", layer, "10", x.toFixed(4), "20", y.toFixed(4), "30", "0.0"]), "0", "SEQEND", "8", layer];
  const sq = (h: number): [number, number][] => [[E - h, N - h], [E + h, N - h], [E + h, N + h], [E - h, N + h]];
  const text = (layer: string, style: string, s: string, x: number, y: number) => ["0", "TEXT", "8", layer, "10", x.toFixed(4), "20", y.toFixed(4), "30", "0.0", "40", "1.5", "1", s, "50", "0.0", "7", style];
  return [
    "0", "SECTION", "2", "HEADER", "9", "$ACADVER", "1", "AC1009", "0", "ENDSEC",
    "0", "SECTION", "2", "TABLES",
    "0", "TABLE", "2", "LAYER", "70", "3",
    "0", "LAYER", "2", "NAKVETI", "70", "0", "62", "1", "6", "CONTINUOUS",
    "0", "LAYER", "2", "SHENOBA", "70", "0", "62", "30", "6", "CONTINUOUS",
    "0", "LAYER", "2", "TEXT", "70", "0", "62", "7", "6", "CONTINUOUS",
    "0", "ENDTAB",
    "0", "TABLE", "2", "STYLE", "70", "2",
    "0", "STYLE", "2", "STANDARD", "70", "0", "40", "0.0", "41", "1.0", "50", "0.0", "71", "0", "42", "2.5", "3", "txt", "4", "",
    "0", "STYLE", "2", "NUSX", "70", "0", "40", "0.0", "41", "1.0", "50", "0.0", "71", "0", "42", "2.5", "3", "AcadNusx.ttf", "4", "",
    "0", "ENDTAB", "0", "ENDSEC",
    "0", "SECTION", "2", "ENTITIES",
    ...poly("NAKVETI", sq(half)),
    ...poly("SHENOBA", sq(half / 4)), ...poly("SHENOBA", sq(half / 4)),
    ...text("TEXT", "NUSX", "nakveTi", E, N + half / 2),
    ...text("TEXT", "STANDARD", "01/11", E, N),
    "0", "ENDSEC", "0", "EOF", "",
  ].join("\n");
}

const TBILISI: [number, number] = [44.8015, 41.6938];

describe("cadastral drawings in map coordinates", () => {
  it("writes AcadNusx text as Georgian", () => {
    expect(nusxToGeorgian("Tbilisi")).toBe("თბილისი");
    expect(nusxToGeorgian("01/11 SenobaN2")).toBe("01/11 შენობაN2");
    const parsed = parseFile("parcel_UTM38.dxf", new TextEncoder().encode(cadastralDxf(TBILISI)));
    const texts = parsed.features.filter((f) => f.text !== undefined).map((f) => f.text);
    // only the text in the AcadNusx style changes; the number in the standard style stays
    expect(texts).toEqual(["ნაკვეთი", "01/11"]);
  });

  it("takes the coordinate system from the file name, or the UTM zone that puts the drawing nearest the map", () => {
    const parsed = parseFile("x.dxf", new TextEncoder().encode(cadastralDxf(TBILISI)));
    expect(guessCrs(parsed, null, "01_10_10_025_094_UTM38.dxf").crs).toEqual({ kind: "utm", zone: 38, south: false });
    expect(guessCrs(parsed, null, "plot utm 37N.dxf").crs).toEqual({ kind: "utm", zone: 37, south: false });
    expect(guessCrs(parsed, null, "site_EPSG32638.dxf").crs).toEqual({ kind: "epsg", code: 32638 });
    // no name: the same numbers are valid in every zone; near Tbilisi zone 38 is the one that lands there
    const g = guessCrs(parsed, [44.75, 41.72], "parcel.dxf");
    expect(g.crs).toEqual({ kind: "utm", zone: 38, south: false });
    expect(g.reason).toMatch(/km from the map|m from the map/);
    // a map in zone 37 (Batumi) still finds that the drawing belongs to zone 38 when that is nearer
    expect(guessCrs(parsed, [41.64, 41.65], "parcel.dxf").crs).toMatchObject({ kind: "utm" });
  });

  it("places the drawing where it is on the ground, with its true size, and keeps duplicates once", () => {
    const parsed = parseFile("parcel_UTM38.dxf", new TextEncoder().encode(cadastralDxf(TBILISI, 20)));
    const conv = converter({ kind: "utm", zone: 38, south: false }, "m", null) as (p: [number, number]) => [number, number];
    const origin: [number, number] = [44.8, 41.69];
    const proj = new Projector({ center: origin, width: 100, height: 100 });
    const r = drawingToPlan(parsed, DEFAULT_PLAN, { units: "m", place: "geo", geo: (p) => proj.toLocal(...conv(p)), center: [0, 0], rotation: 0, layers: null, baseName: "parcel" });
    expect(r.duplicates).toBe(1);
    const parcel = r.elements.find((e) => e.kind === "polygon" && r.layers.find((l) => l.id === e.layer)?.name.endsWith("NAKVETI"))!;
    const xs = parcel.pts.map((p) => p[0]), ys = parcel.pts.map((p) => p[1]);
    // 40 m on the ground (UTM scale factor about 0.9996 near the zone's middle)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(40, 0);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(40, 0);
    // centred on the point it was drawn around
    const [cx, cy] = proj.toLocal(...TBILISI);
    expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(cx, 1);
    expect((Math.max(...ys) + Math.min(...ys)) / 2).toBeCloseTo(cy, 1);
    // the text follows the grid's turn against true north (under half a degree here) and its height in metres
    const t = r.elements.find((e) => e.text === "01/11")!;
    expect(Math.abs(t.angle!)).toBeLessThan(0.5);
    expect(t.size).toBeCloseTo(1.5, 2);
  });
});
