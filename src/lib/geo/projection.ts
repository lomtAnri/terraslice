import proj4 from "proj4";
import type { Area, Bounds, LngLat, XY } from "./types";

export type CrsMode = "local-sw" | "local-center" | "utm";

export interface UtmInfo {
  zone: number;
  south: boolean;
  epsg: number;
  def: string;
  name: string;
}

export function utmFor(lng: number, lat: number): UtmInfo {
  const zone = Math.min(60, Math.max(1, Math.floor((lng + 180) / 6) + 1));
  const south = lat < 0;
  const epsg = (south ? 32700 : 32600) + zone;
  const def = `+proj=utm +zone=${zone}${south ? " +south" : ""} +datum=WGS84 +units=m +no_defs`;
  return { zone, south, epsg, def, name: `WGS 84 / UTM zone ${zone}${south ? "S" : "N"}` };
}

/** Transverse Mercator centred on the area: true north is "up", scale 1 at the centre. */
export function localDef(center: LngLat): string {
  return `+proj=tmerc +lat_0=${center[1]} +lon_0=${center[0]} +k=1 +x_0=0 +y_0=0 +ellps=WGS84 +units=m +no_defs`;
}

/**
 * Converts between WGS 84, the local plane of an area (origin = area centre, metres)
 * and the output coordinate system chosen for an export.
 */
export class Projector {
  readonly area: Area;
  readonly utm: UtmInfo;
  private local: proj4.Converter;
  private localToUtm: proj4.Converter;

  constructor(area: Area) {
    this.area = area;
    const ldef = localDef(area.center);
    this.utm = utmFor(area.center[0], area.center[1]);
    this.local = proj4("WGS84", ldef);
    this.localToUtm = proj4(ldef, this.utm.def);
  }

  toLocal(lng: number, lat: number): XY {
    const p = this.local.forward([lng, lat]);
    return [p[0], p[1]];
  }

  toLngLat(x: number, y: number): LngLat {
    const p = this.local.inverse([x, y]);
    return [p[0], p[1]];
  }

  /** Local plane bounds of the area. */
  bounds(): Bounds {
    const hw = this.area.width / 2;
    const hh = this.area.height / 2;
    return { minX: -hw, minY: -hh, maxX: hw, maxY: hh };
  }

  /** The four corners (SW, SE, NE, NW) in lon/lat. */
  cornersLngLat(): LngLat[] {
    const b = this.bounds();
    return [
      this.toLngLat(b.minX, b.minY),
      this.toLngLat(b.maxX, b.minY),
      this.toLngLat(b.maxX, b.maxY),
      this.toLngLat(b.minX, b.maxY),
    ];
  }

  /** A function mapping local coordinates to the requested output coordinates. */
  output(mode: CrsMode): (x: number, y: number) => XY {
    if (mode === "local-center") return (x, y) => [x, y];
    if (mode === "local-sw") {
      const b = this.bounds();
      return (x, y) => [x - b.minX, y - b.minY];
    }
    const conv = this.localToUtm;
    return (x, y) => {
      const p = conv.forward([x, y]);
      return [p[0], p[1]];
    };
  }

  /** UTM easting/northing back to the local plane (origin = area centre). */
  utmToLocal(e: number, n: number): XY {
    const p = this.localToUtm.inverse([e, n]);
    return [p[0], p[1]];
  }

  /** Human-readable description of an output mode, for file headers and legends. */
  describe(mode: CrsMode): string {
    if (mode === "utm") return `${this.utm.name} (EPSG:${this.utm.epsg}), metres`;
    const c = this.area.center;
    const where = mode === "local-sw" ? "origin at the south-west corner of the area" : "origin at the centre of the area";
    return `Local transverse Mercator centred on ${c[1].toFixed(6)}, ${c[0].toFixed(6)}; ${where}; true north up; metres`;
  }

  /**
   * Georeferencing of the local plane (origin at SW corner) in UTM, for IFC map conversion:
   * eastings/northings of the origin, direction of the local x axis, and scale.
   */
  utmMapConversion(origin: "local-sw" | "local-center") {
    const b = this.bounds();
    const ox = origin === "local-sw" ? b.minX : 0;
    const oy = origin === "local-sw" ? b.minY : 0;
    const a = this.localToUtm.forward([ox, oy]);
    const e = this.localToUtm.forward([ox + 1000, oy]);
    const dx = e[0] - a[0];
    const dy = e[1] - a[1];
    const len = Math.hypot(dx, dy);
    return { eastings: a[0], northings: a[1], xAxisAbscissa: dx / len, xAxisOrdinate: dy / len, scale: len / 1000 };
  }
}

export function areaKm2(area: Area): number {
  return (area.width * area.height) / 1e6;
}
