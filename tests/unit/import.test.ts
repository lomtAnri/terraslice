import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { aciColor, parseDxf, plainMtext } from "@/lib/import/dxf";
import { areaAround, converter, guessCrs, parseFile, summarize, toLngLat, ImportError } from "@/lib/import";
import { buildScene } from "@/lib/geo/scene";
import { sceneToDxf2d } from "@/lib/export/plan-dxf";
import { Projector } from "@/lib/geo/projection";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { AREA, syntheticFeatures, syntheticGrid } from "./helpers";

/** A small DXF by hand: header units, a layer, a block, and one of each supported entity. */
function sampleDxf(): string {
  const p = (...pairs: (string | number)[]) => pairs.join("\n");
  return [
    p(0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, 6, 0, "ENDSEC"),
    p(0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LAYER", 0, "LAYER", 2, "PARCEL", 62, 1, 70, 0, 0, "LAYER", 2, "HIDDEN", 62, -3, 70, 0, 0, "ENDTAB", 0, "ENDSEC"),
    p(0, "SECTION", 2, "BLOCKS",
      0, "BLOCK", 8, "0", 2, "TREE", 70, 0, 10, 0, 20, 0,
      0, "CIRCLE", 8, "0", 62, 0, 10, 0, 20, 0, 40, 1,
      0, "ENDBLK", 0, "ENDSEC"),
    p(0, "SECTION", 2, "ENTITIES",
      0, "LINE", 8, "ROADS", 62, 3, 10, 0, 20, 0, 11, 10, 21, 0,
      // closed square with one bulged side (a half circle on the top edge)
      0, "LWPOLYLINE", 8, "PARCEL", 90, 4, 70, 1, 10, 0, 20, 0, 10, 20, 20, 0, 10, 20, 20, 20, 42, 1, 10, 0, 20, 20,
      0, "ARC", 8, "ROADS", 10, 50, 20, 50, 40, 5, 50, 0, 51, 90,
      0, "CIRCLE", 8, "TREES", 10, 30, 20, 30, 40, 2,
      0, "TEXT", 8, "TEXT", 10, 5, 20, 5, 40, 2.5, 1, "Parcel 058", 50, 30,
      0, "MTEXT", 8, "TEXT", 10, 1, 20, 1, 40, 1, 1, "{\\fArial|b0;Line one\\PLine two}",
      0, "INSERT", 8, "TREES", 62, 5, 2, "TREE", 10, 100, 20, 100, 41, 2, 42, 2, 50, 90,
      0, "INSERT", 8, "TREES", 2, "TREE", 10, 0, 20, 100, 70, 3, 71, 1, 44, 10,
      0, "POLYLINE", 8, "PARCEL", 66, 1, 70, 0, 0, "VERTEX", 8, "PARCEL", 10, 0, 20, 50, 0, "VERTEX", 8, "PARCEL", 10, 10, 20, 50, 0, "VERTEX", 8, "PARCEL", 10, 10, 20, 60, 0, "SEQEND",
      0, "HATCH", 8, "GREEN", 10, 0, 20, 0, 2, "SOLID", 70, 1, 71, 0, 91, 1, 92, 2, 72, 0, 73, 1, 93, 3, 10, 0, 20, 0, 10, 5, 20, 0, 10, 5, 20, 5, 97, 0, 75, 0, 76, 1, 98, 0,
      0, "SPLINE", 8, "ROADS", 70, 8, 71, 3, 72, 8, 73, 4, 40, 0, 40, 0, 40, 0, 40, 0, 40, 1, 40, 1, 40, 1, 40, 1, 10, 0, 20, 0, 10, 10, 20, 10, 10, 20, 20, 10, 10, 30, 20, 0,
      0, "MLINE", 8, "WALLS", 10, 0, 20, 0,
      0, "LINE", 8, "SHEET", 67, 1, 10, 0, 20, 0, 11, 1, 21, 1,
      0, "ENDSEC"),
    p(0, "EOF"),
  ].join("\n");
}

describe("DXF import", () => {
  const d = parseDxf(sampleDxf());

  it("reads units, layers and colours", () => {
    expect(d.units).toBe("m");
    const parcel = d.layers.find((l) => l.name === "PARCEL")!;
    expect(parcel.color).toBe("#ff0000");
    expect(d.layers.map((l) => l.name).sort()).toEqual(["GREEN", "PARCEL", "ROADS", "TEXT", "TREES"]);
    expect(aciColor(7)).toBe("#ffffff");
    expect(aciColor(10)).toBe("#ff0000");
    expect(aciColor(250)).toBe("#333333");
  });

  it("turns each entity into geometry and keeps the coordinates", () => {
    const line = d.features.find((f) => f.entity === "LINE")!;
    expect(line.geometry).toEqual({ type: "LineString", coordinates: [[0, 0], [10, 0]] });
    expect(line.color).toBe("#00ff00");
    // the closed polyline is a polygon whose bulged top edge rises above y = 20
    const lw = d.features.find((f) => f.entity === "LWPOLYLINE")!;
    expect(lw.geometry.type).toBe("Polygon");
    const ys = (lw.geometry.coordinates as number[][][])[0].map((p) => p[1]);
    expect(Math.max(...ys)).toBeCloseTo(30, 1);
    expect(lw.color).toBe("#ff0000"); // BYLAYER
    const arc = d.features.find((f) => f.entity === "ARC")!.geometry.coordinates as number[][];
    expect(arc[0][0]).toBeCloseTo(55, 6);
    expect(arc[arc.length - 1][1]).toBeCloseTo(55, 6);
    const text = d.features.find((f) => f.entity === "TEXT")!;
    expect(text).toMatchObject({ text: "Parcel 058", textHeight: 2.5, rotation: 30 });
    expect(d.features.find((f) => f.entity === "MTEXT")!.text).toBe("Line one\nLine two");
    expect(d.features.find((f) => f.entity === "HATCH")!.geometry.type).toBe("Polygon");
    expect(d.features.find((f) => f.entity === "POLYLINE")!.geometry.coordinates).toHaveLength(3);
    const spline = d.features.find((f) => f.entity === "SPLINE")!.geometry.coordinates as number[][];
    expect(spline[0]).toEqual([0, 0]);
    expect(spline[spline.length - 1][0]).toBeCloseTo(30, 3);
  });

  it("expands blocks with scale, rotation, arrays and colour by block", () => {
    const trees = d.features.filter((f) => f.layer === "TREES" && f.entity === "CIRCLE");
    // one plain circle, one scaled insert, three in the array
    expect(trees).toHaveLength(5);
    // radius 2 after scaling; the first point (angle 0 in the block) is turned 90° to the north
    const scaled = trees.find((f) => { const c = (f.geometry.coordinates as number[][][])[0]; return Math.abs(c[0][0] - 100) < 1e-6 && Math.abs(c[0][1] - 102) < 1e-6; })!;
    expect(scaled).toBeTruthy();
    expect(scaled.color).toBe("#0000ff"); // the circle is BYBLOCK, the insert is blue
    const xs = trees.map((f) => (f.geometry.coordinates as number[][][])[0].reduce((s, p) => s + p[0], 0) / (f.geometry.coordinates as number[][][])[0].length).sort((a, b) => a - b);
    expect(xs.slice(0, 3).map((x) => Math.round(x) + 0)).toEqual([0, 10, 20]);
  });

  it("reports what it could not import", () => {
    expect(d.unsupported).toEqual({ MLINE: 1 });
    expect(d.warnings.join(" ")).toMatch(/1 paper-space entities/);
    expect(() => parseDxf("AutoCAD Binary DXF\r\n")).toThrow(ImportError);
    expect(() => parseFile("site.dwg", new Uint8Array(4))).toThrow(/Save the drawing as DXF/);
    expect(plainMtext("\\A1;{\\C1;red}\\Pnext")).toBe("red\nnext");
  });

  it("reads Terraslice's own DXF plan back with every layer", () => {
    const scene = buildScene(AREA, syntheticGrid(), syntheticFeatures(), DEFAULT_SETTINGS);
    const dxf = sceneToDxf2d(scene, { toOut: (x, y) => [x + 1000, y + 2000], boundary: true, comment: "test" });
    const back = parseDxf(dxf);
    expect(Object.keys(back.unsupported)).toEqual([]);
    const s = summarize(back);
    expect(s.BUILDINGS?.polygons ?? s.buildings?.polygons).toBe(scene.buildings.reduce((n, b) => n + b.rings.length, 0));
    // coordinates are kept exactly as written
    const boundary = back.features.find((f) => /BOUNDARY/i.test(f.layer))!;
    const ring = (boundary.geometry.coordinates as number[][][])[0];
    expect(Math.min(...ring.map((p) => p[0]))).toBeCloseTo(scene.bounds.minX + 1000, 3);
  });
});

describe("GeoJSON and KML import", () => {
  it("reads GeoJSON features, properties and a stated EPSG code", () => {
    const fc = { type: "FeatureCollection", crs: { type: "name", properties: { name: "urn:ogc:def:crs:EPSG::32638" } }, features: [
      { type: "Feature", properties: { name: "Plot", area: 1200, layer: "Parcels" }, geometry: { type: "Polygon", coordinates: [[[0, 0], [10, 0], [10, 10], [0, 0]]] } },
      { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: [[[0, 0], [1, 1]], [[2, 2], [3, 3]]] } },
    ] };
    const p = parseFile("plots.geojson", strToU8(JSON.stringify(fc)));
    expect(p.crs).toEqual({ kind: "epsg", code: 32638 });
    expect(p.features).toHaveLength(3);
    expect(p.features[0]).toMatchObject({ layer: "Parcels", props: { name: "Plot", area: 1200 } });
    expect(p.features[0].geometry.coordinates).toEqual([[[0, 0], [10, 0], [10, 10]]]);
  });

  const kml = `<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Site</name>
    <Style id="red"><LineStyle><color>ff0000ff</color></LineStyle></Style>
    <Folder><name>Parcels</name><Placemark><name>058 &amp; 059</name><styleUrl>#red</styleUrl>
      <ExtendedData><Data name="code"><value>01.18.07.001.058</value></Data></ExtendedData>
      <Polygon><outerBoundaryIs><LinearRing><coordinates>44.80,41.70,0 44.81,41.70,0 44.81,41.71,0 44.80,41.70,0</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Folder>
    <Placemark><name>Gate</name><Point><coordinates>44.805,41.705</coordinates></Point></Placemark>
    <GroundOverlay><name>Photo</name></GroundOverlay></Document></kml>`;

  it("reads KML folders, styles, data and points", () => {
    const p = parseFile("site.kml", strToU8(kml));
    expect(p.crs).toEqual({ kind: "wgs84" });
    expect(p.features).toHaveLength(2);
    expect(p.features[0]).toMatchObject({ layer: "Parcels", color: "#ff0000", props: { name: "058 & 059", code: "01.18.07.001.058" } });
    expect(p.features[1]).toMatchObject({ layer: "Site", text: "Gate", geometry: { type: "Point", coordinates: [44.805, 41.705] } });
    expect(p.unsupported).toEqual({ GroundOverlay: 1 });
  });

  it("reads KMZ archives", () => {
    const p = parseFile("site.kmz", zipSync({ "doc.kml": strToU8(kml) }));
    expect(p.format).toBe("kmz");
    expect(p.features).toHaveLength(2);
  });
});

describe("coordinate systems", () => {
  it("guesses UTM, longitude/latitude or a local drawing, and says why", () => {
    const utm = parseDxf(["0", "SECTION", "2", "ENTITIES", "0", "LINE", "8", "0", "10", "485000", "20", "4615000", "11", "485100", "21", "4615050", "0", "ENDSEC", "0", "EOF"].join("\n"));
    expect(guessCrs(utm, [44.8, 41.7]).crs).toEqual({ kind: "utm", zone: 38, south: false });
    expect(guessCrs(parseDxf(sampleDxf()), [44.8, 41.7]).crs).toEqual({ kind: "local-center" });
    const kml = parseFile("a.kml", strToU8(`<kml><Placemark><Point><coordinates>44.8,41.7</coordinates></Point></Placemark></kml>`));
    expect(guessCrs(kml, null).crs).toEqual({ kind: "wgs84" });
  });

  it("projects UTM, millimetre drawings and local coordinates to the right place", () => {
    // UTM 38N: 500000 E on the central meridian (45° E)
    const c = converter({ kind: "utm", zone: 38, south: false }, "m", null) as (p: [number, number]) => [number, number];
    const [lng, lat] = c([500000, 4615000]);
    expect(lng).toBeCloseTo(45, 6);
    expect(lat).toBeGreaterThan(41.6);
    // the same point drawn in millimetres
    const mm = converter({ kind: "utm", zone: 38, south: false }, "mm", null) as (p: [number, number]) => [number, number];
    expect(mm([500000000, 4615000000])[1]).toBeCloseTo(lat, 9);
    // local SW: (0, 0) is the area's south-west corner
    const sw = converter({ kind: "local-sw" }, "m", AREA) as (p: [number, number]) => [number, number];
    const corner = new Projector(AREA).cornersLngLat()[0];
    expect(sw([0, 0])[0]).toBeCloseTo(corner[0], 9);
    expect(converter({ kind: "local-center" }, "m", null)).toMatch(/Choose an area/);
    expect(converter({ kind: "epsg", code: 2039 }, "m", null)).toMatch(/not in the built-in list/);
  });

  it("refuses a system that puts the drawing off the globe, and frames an area around it", () => {
    const p = parseDxf(sampleDxf());
    expect(toLngLat(p, { kind: "wgs84" }, "m", null)).toEqual({ error: expect.stringMatching(/outside the globe/) } as never);
    const ok = toLngLat(p, { kind: "local-center" }, "m", AREA);
    expect("fc" in ok && ok.fc.features.length).toBe(p.features.length);
    if ("fc" in ok && ok.bbox) {
      const a = areaAround(ok.bbox);
      expect(a.width).toBeGreaterThan(130);
      expect(a.center[0]).toBeCloseTo(AREA.center[0], 2);
    }
  });
});

describe("measuring", async () => {
  const { distance, pathLength, polygonArea, formatArea, formatLength } = await import("@/lib/geo/measure");
  it("measures lengths and areas on the ground", () => {
    // one degree of latitude is about 111.2 km
    expect(distance([44.8, 41], [44.8, 42]) / 1000).toBeCloseTo(111.19, 1);
    // a 100 m × 100 m square near Tbilisi
    const p = new Projector({ center: [44.8, 41.7], width: 1, height: 1 });
    const sq = [[0, 0], [100, 0], [100, 100], [0, 100]].map(([x, y]) => p.toLngLat(x, y));
    expect(polygonArea(sq)).toBeCloseTo(10_000, 0);
    expect(pathLength(sq, true)).toBeCloseTo(400, 0);
    expect(pathLength(sq)).toBeCloseTo(300, 0);
    expect(formatArea(12_345)).toBe("12,345 m² (1.23 ha)");
    expect(formatLength(1234.5)).toBe("1.235 km");
    expect(formatLength(12.345)).toBe("12.35 m");
  });
});

/** A tiny shapefile writer for the tests: polygons (rings as given), polylines or points, with a .dbf. */
function shapefile(type: 1 | 3 | 5, shapes: [number, number][][][], fields: { name: string; type: "C" | "N"; len: number }[], rows: (string | number)[][]) {
  const recs = shapes.map((parts) => {
    if (type === 1) {
      const b = new DataView(new ArrayBuffer(20));
      b.setInt32(0, 1, true); b.setFloat64(4, parts[0][0][0], true); b.setFloat64(12, parts[0][0][1], true);
      return new Uint8Array(b.buffer);
    }
    const np = parts.reduce((s, p) => s + p.length, 0);
    const b = new DataView(new ArrayBuffer(44 + parts.length * 4 + np * 16));
    b.setInt32(0, type, true); b.setInt32(36, parts.length, true); b.setInt32(40, np, true);
    let k = 0;
    parts.forEach((p, i) => { b.setInt32(44 + i * 4, k, true); k += p.length; });
    let o = 44 + parts.length * 4;
    for (const p of parts) for (const [x, y] of p) { b.setFloat64(o, x, true); b.setFloat64(o + 8, y, true); o += 16; }
    return new Uint8Array(b.buffer);
  });
  const total = 100 + recs.reduce((s, r) => s + 8 + r.length, 0);
  const shp = new Uint8Array(total);
  const v = new DataView(shp.buffer);
  v.setInt32(0, 9994, false); v.setInt32(24, total / 2, false); v.setInt32(28, 1000, true); v.setInt32(32, type, true);
  let o = 100;
  recs.forEach((r, i) => { v.setInt32(o, i + 1, false); v.setInt32(o + 4, r.length / 2, false); shp.set(r, o + 8); o += 8 + r.length; });
  const recLen = 1 + fields.reduce((s, f) => s + f.len, 0), headLen = 32 + fields.length * 32 + 1;
  const dbf = new Uint8Array(headLen + rows.length * recLen + 1).fill(0x20, headLen);
  const d = new DataView(dbf.buffer);
  dbf[0] = 3; d.setUint32(4, rows.length, true); d.setUint16(8, headLen, true); d.setUint16(10, recLen, true);
  fields.forEach((f, i) => { const at = 32 + i * 32; dbf.fill(0, at, at + 32); dbf.set(strToU8(f.name), at); dbf[at + 11] = f.type.charCodeAt(0); dbf[at + 16] = f.len; });
  dbf[headLen - 1] = 0x0d;
  rows.forEach((row, r) => {
    let at = headLen + r * recLen + 1;
    row.forEach((val, i) => { const s = strToU8(String(val)).slice(0, fields[i].len); dbf.set(s, at); at += fields[i].len; });
  });
  dbf[dbf.length - 1] = 0x1a;
  return { shp, dbf };
}

describe("Shapefile import", () => {
  const UTM38 = 'PROJCS["WGS_1984_UTM_Zone_38N",GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Transverse_Mercator"],PARAMETER["False_Easting",500000.0],PARAMETER["False_Northing",0.0],PARAMETER["Central_Meridian",45.0],PARAMETER["Scale_Factor",0.9996],PARAMETER["Latitude_Of_Origin",0.0],UNIT["Meter",1.0]]';
  // a parcel (clockwise outer ring) with a courtyard (anticlockwise hole), and a second parcel
  const outer: [number, number][] = [[484000, 4615000], [484000, 4615040], [484030, 4615040], [484030, 4615000], [484000, 4615000]];
  const hole: [number, number][] = [[484010, 4615010], [484020, 4615010], [484020, 4615020], [484010, 4615020], [484010, 4615010]];
  const second: [number, number][] = [[484040, 4615000], [484040, 4615020], [484060, 4615020], [484060, 4615000], [484040, 4615000]];

  it("reads polygons with holes, attributes and a UTM .prj from a .zip", () => {
    const { shp, dbf } = shapefile(5, [[outer, hole], [second]], [{ name: "CADCODE", type: "C", len: 16 }, { name: "AREA", type: "N", len: 10 }], [["01.18.05.058", 1100], ["01.18.05.059", 400]]);
    const zip = zipSync({ "parcels/parcels.shp": shp, "parcels/parcels.dbf": dbf, "parcels/parcels.prj": strToU8(UTM38), "parcels/parcels.cpg": strToU8("UTF-8") });
    const f = parseFile("parcels.zip", zip);
    expect(f.format).toBe("shapefile");
    expect(f.crs).toEqual({ kind: "utm", zone: 38, south: false });
    expect(f.layers).toEqual([{ name: "parcels" }]);
    expect(f.features).toHaveLength(2);
    const [a, b] = f.features;
    expect(a.geometry.type).toBe("Polygon");
    if (a.geometry.type !== "Polygon" || b.geometry.type !== "Polygon") throw new Error("polygons expected");
    expect(a.geometry.coordinates).toHaveLength(2);
    expect(a.geometry.coordinates[0]).toHaveLength(4);
    expect(a.geometry.coordinates[0][0]).toEqual([484000, 4615000]);
    expect(a.props).toEqual({ CADCODE: "01.18.05.058", AREA: 1100 });
    expect(b.props?.CADCODE).toBe("01.18.05.059");
    const out = toLngLat(f, f.crs!, "m", null);
    if (!("fc" in out)) throw new Error(out.error);
    expect(out.bbox![0]).toBeCloseTo(44.8077, 3);
    expect(out.bbox![1]).toBeCloseTo(41.6866, 3);
  });

  it("reads lines and points, a lone .shp, and a .prj it does not know by name", () => {
    const { shp } = shapefile(3, [[[[0, 0], [10, 0], [10, 10]], [[20, 0], [30, 0]]]], [], []);
    const f = parseFile("roads.shp", shp);
    expect(f.features.map((x) => x.geometry.type)).toEqual(["LineString", "LineString"]);
    expect(f.warnings.join(" ")).toMatch(/no \.dbf/);
    const pts = shapefile(1, [[[[44.8, 41.7]]], [[[44.81, 41.71]]]], [{ name: "NAME", type: "C", len: 10 }], [["Tree"], ["Well"]]);
    const geo = 'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]';
    const p = parseFile("trees.zip", zipSync({ "trees.shp": pts.shp, "trees.dbf": pts.dbf, "trees.prj": strToU8(geo) }));
    expect(p.crs).toEqual({ kind: "wgs84" });
    expect(p.features.map((x) => x.props?.NAME)).toEqual(["Tree", "Well"]);
    const feet = 'PROJCS["NAD_1983_StatePlane_California_III_FIPS_0403_Feet",GEOGCS["GCS_North_American_1983",DATUM["D_North_American_1983",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Lambert_Conformal_Conic"],PARAMETER["False_Easting",6561666.666666666],PARAMETER["False_Northing",1640416.666666667],PARAMETER["Central_Meridian",-120.5],PARAMETER["Standard_Parallel_1",37.06666666666667],PARAMETER["Standard_Parallel_2",38.43333333333333],PARAMETER["Latitude_Of_Origin",36.5],UNIT["Foot_US",0.3048006096012192]]';
    const sf = shapefile(1, [[[[6010000, 2110000]]]], [], []);
    const s = parseFile("sf.zip", zipSync({ "sf.shp": sf.shp, "sf.prj": strToU8(feet) }));
    expect(s.crs?.kind).toBe("proj4");
    const ll = toLngLat(s, s.crs!, "m", null);
    if (!("fc" in ll)) throw new Error(ll.error);
    expect(ll.bbox![0]).toBeCloseTo(-122.409, 2);
    expect(ll.bbox![1]).toBeCloseTo(37.774, 2);
  });

  it("explains what is missing", () => {
    const { dbf } = shapefile(5, [[outer]], [{ name: "X", type: "N", len: 4 }], [[1]]);
    expect(() => parseFile("parcels.dbf", dbf)).toThrow(/Select the \.shp file/);
    expect(() => parseFile("parcels.zip", zipSync({ "parcels.dbf": dbf }))).toThrow(/\.shp file for parcels is missing/);
    expect(() => parseFile("notes.zip", zipSync({ "notes.txt": strToU8("hello") }))).toThrow(ImportError);
    // a zip of one KML is read as that KML
    const kml = '<?xml version="1.0"?><kml><Document><Placemark><name>P</name><Point><coordinates>44.8,41.7</coordinates></Point></Placemark></Document></kml>';
    expect(parseFile("site.zip", zipSync({ "site.kml": strToU8(kml) })).format).toBe("kml");
  });
});

describe("imports kept with the project", () => {
  it("keeps valid entries and drops a broken one without resetting the rest", async () => {
    const { normalizeSettings, DEFAULT_SETTINGS: D } = await import("@/lib/settings");
    const good = { id: "abc123", name: "survey.dxf", size: 1234, crs: { kind: "utm", zone: 38, south: false }, reason: null, units: "m", visible: true, opacity: 0.8, hidden: ["TEXT"], colors: { PARCEL: "#ff0000" }, onDiagrams: true };
    const wkt = { ...good, id: "def456", name: "parcels.zip", crs: { kind: "proj4", def: "PROJCS[...]", name: "WGS 1984 UTM Zone 38N" } };
    const s = normalizeSettings({ ...D, layers: { ...D.layers, trees: false }, imports: [good, { ...good, id: "bad id!" }, wkt, { name: "x" }] });
    expect(s.imports.map((m) => m.id)).toEqual(["abc123", "def456"]);
    expect(s.layers.trees).toBe(false);
    expect(normalizeSettings({}).imports).toEqual([]);
  });
});
