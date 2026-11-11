import { describe, expect, it } from "vitest";
import { converter, crsLabel, isGeographic } from "@/lib/import";
import { epsgInfo } from "@/lib/import/epsg";
import { crsFromPrj } from "@/lib/import/shapefile";
import type { XY } from "@/lib/geo/types";

const to = (code: number, p: XY, units: "m" | "mm" = "m") => {
  const c = converter({ kind: "epsg", code }, units, null);
  if (typeof c === "string") throw new Error(c);
  return c(p);
};
const near = (a: number[], b: number[], tol: number) => { expect(Math.abs(a[0] - b[0])).toBeLessThan(tol); expect(Math.abs(a[1] - b[1])).toBeLessThan(tol); };

describe("built-in EPSG systems", () => {
  it("put each grid's natural origin where it belongs", () => {
    // projection origins (false easting/northing) map back to the origin's longitude and latitude;
    // a datum shift of up to ~150 m (0.002°) is allowed where the grid is not on WGS 84
    near(to(2154, [700000, 6600000]), [3, 46.5], 1e-6);
    near(to(27700, [400000, -100000]), [-2, 49], 0.003);
    near(to(28992, [155000, 463000]), [5.38763889, 52.15616056], 0.003);
    near(to(2056, [2600000, 1200000]), [7.43958333, 46.95240556], 0.003);
    near(to(21781, [600000, 200000]), [7.43958333, 46.95240556], 0.003);
    near(to(3035, [4321000, 3210000]), [10, 52], 1e-6);
    near(to(2193, [1600000, 10000000]), [173, 0], 1e-6);
  });

  it("builds zone families from their parameters", () => {
    expect(to(28408, [8500000, 4620000])[0]).toBeCloseTo(45, 2); // Pulkovo 1942, zone 8 (Georgia)
    expect(to(28407, [7500000, 4620000])[0]).toBeCloseTo(39, 2);
    expect(to(31468, [4500000, 5400000])[0]).toBeCloseTo(12, 2); // DHDN zone 4
    expect(to(4549, [500000, 4400000])[0]).toBeCloseTo(120, 5); // CGCS2000 CM 120E
    expect(to(26915, [500000, 4500000])[0]).toBeCloseTo(-93, 5); // NAD83 UTM 15N
    expect(to(7856, [500000, 6250000])[0]).toBeCloseTo(153, 5); // GDA2020 MGA 56
    expect(to(28356, [500000, 6250000])[1]).toBeLessThan(-33); // MGA is south
    // ETRS89 and WGS 84 UTM agree to well under a metre here
    near(to(25832, [690000, 5335000]), to(32632, [690000, 5335000]), 1e-5);
  });

  it("matches the Georgian cadastral UTM zone with the WGS 84 one", () => {
    near(to(32638, [490000, 4620000]), [44.88, 41.73], 0.02);
  });

  it("reads geographic systems as degrees, whatever the drawing units", () => {
    expect(isGeographic({ kind: "epsg", code: 4258 })).toBe(true);
    expect(isGeographic({ kind: "epsg", code: 2154 })).toBe(false);
    expect(isGeographic({ kind: "proj4", def: "+proj=longlat +ellps=GRS80" })).toBe(true);
    near(to(4258, [44.8, 41.7], "mm"), [44.8, 41.7], 1e-9);
  });

  it("names the system and explains unknown codes", () => {
    expect(crsLabel({ kind: "epsg", code: 28408 })).toBe("Pulkovo 1942 / Gauss-Kruger zone 8 (EPSG:28408)");
    expect(crsLabel({ kind: "epsg", code: 32638 })).toBe("WGS 84 / UTM zone 38N (EPSG:32638)");
    expect(epsgInfo(99999)).toBeNull();
    expect(epsgInfo(28403)).toBeNull();
    const c = converter({ kind: "epsg", code: 2263 }, "m", null);
    expect(typeof c).toBe("string");
    expect(c as string).toMatch(/not in the built-in list.*proj4/);
  });

  it("uses the built-in definition for a .prj that names an EPSG code", () => {
    const wkt = 'PROJCS["RGF93_Lambert_93",GEOGCS["GCS_RGF_1993",DATUM["D_RGF_1993",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Lambert_Conformal_Conic"],PARAMETER["False_Easting",700000.0],PARAMETER["False_Northing",6600000.0],PARAMETER["Central_Meridian",3.0],PARAMETER["Standard_Parallel_1",44.0],PARAMETER["Standard_Parallel_2",49.0],PARAMETER["Latitude_Of_Origin",46.5],UNIT["Meter",1.0],AUTHORITY["EPSG","2154"]]';
    expect(crsFromPrj(wkt).crs).toEqual({ kind: "epsg", code: 2154 });
    // without a code it is passed to proj4 as it is
    const r = crsFromPrj(wkt.replace(',AUTHORITY["EPSG","2154"]', ""));
    expect(r.crs?.kind).toBe("proj4");
  });
});
