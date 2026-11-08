import { Projector } from "./projection";
import type { LngLat } from "./types";

const R = 6_371_008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in metres (haversine on the mean Earth sphere). */
export function distance(a: LngLat, b: LngLat): number {
  const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function pathLength(pts: LngLat[], closed = false): number {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += distance(pts[i - 1], pts[i]);
  if (closed && pts.length > 2) s += distance(pts[pts.length - 1], pts[0]);
  return s;
}

/**
 * Area in m² of a polygon given in longitude/latitude: projected to a transverse Mercator centred on
 * it (true scale at the centre, errors far below 0.1 % over a few kilometres), then the shoelace sum.
 */
export function polygonArea(pts: LngLat[]): number {
  if (pts.length < 3) return 0;
  const lng = pts.reduce((s, p) => s + p[0], 0) / pts.length, lat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const p = new Projector({ center: [lng, lat], width: 1, height: 1 });
  const xy = pts.map(([x, y]) => p.toLocal(x, y));
  let a = 0;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) a += (xy[j][0] + xy[i][0]) * (xy[j][1] - xy[i][1]);
  return Math.abs(a / 2);
}

export function formatLength(m: number): string {
  return m >= 1000 ? `${(m / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 })} km` : `${m.toLocaleString("en-US", { maximumFractionDigits: m < 100 ? 2 : 1 })} m`;
}

export function formatArea(m2: number): string {
  if (m2 >= 1_000_000) return `${(m2 / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: 3 })} km²`;
  if (m2 >= 10_000) return `${Math.round(m2).toLocaleString("en-US")} m² (${(m2 / 10_000).toLocaleString("en-US", { maximumFractionDigits: 2 })} ha)`;
  return `${m2.toLocaleString("en-US", { maximumFractionDigits: 1 })} m²`;
}
