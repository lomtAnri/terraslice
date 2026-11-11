/**
 * proj4 definitions for EPSG coordinate systems that site drawings commonly come in, without
 * a network lookup. Families of zones (UTM on several datums, Gauss–Krüger zones) are built
 * from their parameters; single national grids are listed with the parameters published in
 * the EPSG registry. Datum shifts use the registry's default Helmert parameters, which are
 * good to about a metre (Pulkovo 1942: a few metres). For anything else, paste the proj4
 * definition or the WKT from the .prj file.
 */

export interface EpsgInfo { code: number; name: string; def: string; /** longitude and latitude in degrees, not metres */ geographic: boolean }

const ETRS = "+ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs";
const PULKOVO = "+ellps=krass +towgs84=23.92,-141.27,-80.9,0,0.35,0.82,-0.12 +units=m +no_defs";
const DHDN = "+ellps=bessel +towgs84=598.1,73.7,418.2,0.202,0.045,-2.455,6.7 +units=m +no_defs";

const SINGLE: Record<number, [string, string, boolean?]> = {
  4326: ["WGS 84", "+proj=longlat +datum=WGS84 +no_defs", true],
  4258: ["ETRS89", "+proj=longlat +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +no_defs", true],
  4269: ["NAD83", "+proj=longlat +datum=NAD83 +no_defs", true],
  4283: ["GDA94", "+proj=longlat +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +no_defs", true],
  7844: ["GDA2020", "+proj=longlat +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +no_defs", true],
  4490: ["China Geodetic Coordinate System 2000", "+proj=longlat +ellps=GRS80 +no_defs", true],
  3857: ["WGS 84 / Pseudo-Mercator", "+proj=merc +a=6378137 +b=6378137 +lat_ts=0 +lon_0=0 +x_0=0 +y_0=0 +k=1 +units=m +nadgrids=@null +no_defs"],
  3395: ["WGS 84 / World Mercator", "+proj=merc +lon_0=0 +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs"],
  27700: ["OSGB 1936 / British National Grid", "+proj=tmerc +lat_0=49 +lon_0=-2 +k=0.9996012717 +x_0=400000 +y_0=-100000 +ellps=airy +towgs84=446.448,-125.157,542.06,0.15,0.247,0.842,-20.489 +units=m +no_defs"],
  2154: ["RGF93 v1 / Lambert-93 (France)", `+proj=lcc +lat_0=46.5 +lon_0=3 +lat_1=49 +lat_2=44 +x_0=700000 +y_0=6600000 ${ETRS}`],
  3035: ["ETRS89-extended / LAEA Europe", `+proj=laea +lat_0=52 +lon_0=10 +x_0=4321000 +y_0=3210000 ${ETRS}`],
  2056: ["CH1903+ / LV95 (Switzerland)", "+proj=somerc +lat_0=46.9524055555556 +lon_0=7.43958333333333 +k_0=1 +x_0=2600000 +y_0=1200000 +ellps=bessel +towgs84=674.374,15.056,405.346,0,0,0,0 +units=m +no_defs"],
  21781: ["CH1903 / LV03 (Switzerland)", "+proj=somerc +lat_0=46.9524055555556 +lon_0=7.43958333333333 +k_0=1 +x_0=600000 +y_0=200000 +ellps=bessel +towgs84=674.374,15.056,405.346,0,0,0,0 +units=m +no_defs"],
  28992: ["Amersfoort / RD New (Netherlands)", "+proj=sterea +lat_0=52.1561605555556 +lon_0=5.38763888888889 +k=0.9999079 +x_0=155000 +y_0=463000 +ellps=bessel +towgs84=565.4171,50.3319,465.5524,1.9342,-1.6677,9.1019,4.0725 +units=m +no_defs"],
  31370: ["Belge 1972 / Belgian Lambert 72", "+proj=lcc +lat_0=90 +lon_0=4.36748666666667 +lat_1=51.1666672333333 +lat_2=49.8333339 +x_0=150000.013 +y_0=5400088.438 +ellps=intl +towgs84=-106.8686,52.2978,-103.7239,0.3366,-0.457,1.8422,-1.2747 +units=m +no_defs"],
  3812: ["ETRS89 / Belgian Lambert 2008", `+proj=lcc +lat_0=50.797815 +lon_0=4.35921583333333 +lat_1=49.8333333333333 +lat_2=51.1666666666667 +x_0=649328 +y_0=665262 ${ETRS}`],
  2180: ["ETRF2000-PL / CS92 (Poland)", `+proj=tmerc +lat_0=0 +lon_0=19 +k=0.9993 +x_0=500000 +y_0=-5300000 ${ETRS}`],
  3067: ["ETRS89 / TM35FIN (Finland)", `+proj=utm +zone=35 ${ETRS}`],
  3006: ["SWEREF99 TM (Sweden)", `+proj=utm +zone=33 ${ETRS}`],
  2100: ["GGRS87 / Greek Grid", "+proj=tmerc +lat_0=0 +lon_0=24 +k=0.9996 +x_0=500000 +y_0=0 +ellps=GRS80 +towgs84=-199.87,74.79,246.62,0,0,0,0 +units=m +no_defs"],
  2193: ["NZGD2000 / New Zealand Transverse Mercator", `+proj=tmerc +lat_0=0 +lon_0=173 +k=0.9996 +x_0=1600000 +y_0=10000000 ${ETRS}`],
  3577: ["GDA94 / Australian Albers", `+proj=aea +lat_0=0 +lon_0=132 +lat_1=-18 +lat_2=-36 +x_0=0 +y_0=0 ${ETRS}`],
  5179: ["Korea 2000 / Unified CS", "+proj=tmerc +lat_0=38 +lon_0=127.5 +k=0.9996 +x_0=1000000 +y_0=2000000 +ellps=GRS80 +units=m +no_defs"],
};

const utm = (zone: number, south: boolean, datum: string) => `+proj=utm +zone=${zone}${south ? " +south" : ""} ${datum}`;

/** proj4 definition, name and kind of an EPSG code, or null when it is not in the list. */
export function epsgInfo(code: number): EpsgInfo | null {
  if (!Number.isInteger(code)) return null;
  const s = SINGLE[code];
  if (s) return { code, name: s[0], def: s[1], geographic: !!s[2] };
  const make = (name: string, def: string): EpsgInfo => ({ code, name, def, geographic: false });
  if (code === 900913) return { ...epsgInfo(3857)!, code };
  if (code >= 32601 && code <= 32660) return make(`WGS 84 / UTM zone ${code - 32600}N`, utm(code - 32600, false, "+datum=WGS84 +units=m +no_defs"));
  if (code >= 32701 && code <= 32760) return make(`WGS 84 / UTM zone ${code - 32700}S`, utm(code - 32700, true, "+datum=WGS84 +units=m +no_defs"));
  if (code >= 25828 && code <= 25838) return make(`ETRS89 / UTM zone ${code - 25800}N`, utm(code - 25800, false, ETRS));
  if (code >= 26901 && code <= 26923) return make(`NAD83 / UTM zone ${code - 26900}N`, utm(code - 26900, false, "+datum=NAD83 +units=m +no_defs"));
  if (code >= 28348 && code <= 28358) return make(`GDA94 / MGA zone ${code - 28300}`, utm(code - 28300, true, ETRS));
  if (code >= 7846 && code <= 7859) return make(`GDA2020 / MGA zone ${code - 7800}`, utm(code - 7800, true, ETRS));
  if (code >= 31466 && code <= 31469) {
    const z = code - 31464;
    return make(`DHDN / 3-degree Gauss-Kruger zone ${z} (Germany)`, `+proj=tmerc +lat_0=0 +lon_0=${z * 3} +k=1 +x_0=${z * 1_000_000 + 500_000} +y_0=0 ${DHDN}`);
  }
  if (code >= 28404 && code <= 28432) {
    // Pulkovo 1942, 6° zones with the zone number in front of the false easting (used across the former USSR, Georgia included)
    const z = code - 28400;
    return make(`Pulkovo 1942 / Gauss-Kruger zone ${z}`, `+proj=tmerc +lat_0=0 +lon_0=${z * 6 - 3} +k=1 +x_0=${z * 1_000_000 + 500_000} +y_0=0 ${PULKOVO}`);
  }
  if (code >= 4534 && code <= 4554) {
    const cm = 75 + (code - 4534) * 3;
    return make(`CGCS2000 / 3-degree Gauss-Kruger CM ${cm}E (China)`, `+proj=tmerc +lat_0=0 +lon_0=${cm} +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs`);
  }
  return null;
}

/** A few codes to suggest in the interface. */
export const EPSG_EXAMPLES = [32638, 28408, 25832, 27700, 2154, 2056, 28992, 3857] as const;
