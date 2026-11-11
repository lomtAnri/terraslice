/**
 * Hours of direct sun on the ground, from the sun's path and shadows cast by terrain,
 * buildings and (optionally) tree crowns.
 *
 * The site is turned into a height field (terrain plus the tops of buildings and crowns),
 * and for each sun position a shadow sweep runs across the field from the sun's side: every
 * cell carries the height of the shadow surface above it, which falls by tan(altitude) per
 * metre away from the sun. A cell is in sun when it reaches above that surface. One sweep
 * costs one pass over the grid, so a whole year of sun positions stays fast.
 *
 * This is the clear-sky potential: cloud is not counted, and only terrain inside the loaded
 * area can cast shadows (mountains beyond it are not seen).
 */
import type { XY } from "./types";
import { sunPosition, type IsoDate } from "./sun";
import { SUN_PERIODS, type SunPeriod } from "../settings";

export interface SunSample { azimuth: number; altitude: number; /** hours this sample stands for, per day */ hours: number }

/** Sun positions above the horizon over the given days, each weighted so the sum is mean hours per day. */
export function sunSamples(dates: IsoDate[], lat: number, lng: number, stepMin: number): SunSample[] {
  const out: SunSample[] = [];
  if (!dates.length) return out;
  const w = stepMin / 60 / dates.length;
  for (const date of dates) {
    const [y, m, d] = date.split("-").map(Number);
    // local solar midnight from the longitude, then a whole day at the step (centred samples)
    const start = Date.UTC(y, m - 1, d) - (lng / 15) * 3_600_000;
    for (let t = (stepMin / 2) * 60_000; t < 86_400_000; t += stepMin * 60_000) {
      const p = sunPosition(start + t, lat, lng);
      if (p.altitude > 0) out.push({ azimuth: p.azimuth, altitude: p.altitude, hours: w });
    }
  }
  return out;
}

export { SUN_PERIODS, type SunPeriod };
export const SUN_PERIOD_NAMES: Record<SunPeriod, string> = {
  day: "On the shadow date",
  year: "Average over the year",
  octmar: "Average, October–March",
  aprsep: "Average, April–September",
};

/** The days a period is sampled on: the date itself, or the 21st of each month in the period. */
export function periodDates(period: SunPeriod, date: IsoDate): IsoDate[] {
  if (period === "day") return [date];
  const y = Number(date.slice(0, 4));
  const months = period === "year" ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : period === "octmar" ? [10, 11, 12, 1, 2, 3] : [4, 5, 6, 7, 8, 9];
  return months.map((m) => `${y}-${String(m).padStart(2, "0")}-21`);
}

export interface HeightField {
  nx: number; ny: number;
  /** cell size in metres */
  cell: number;
  /** lower-left corner of cell (0, 0) */
  x0: number; y0: number;
  /** surface height of each cell (row-major, rows go north) */
  h: Float32Array;
  /** 1 where a building covers the cell, 2 where a tree crown does */
  cover: Uint8Array;
}

export interface Solid { rings: XY[][]; /** absolute height of the top */ top: number }
export interface Crown { x: number; y: number; /** absolute height of the crown */ top: number; r: number }

function inRing(r: XY[], x: number, y: number) {
  let c = false;
  for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
    const [xi, yi] = r[i], [xk, yk] = r[k];
    if ((yi > y) !== (yk > y) && x < ((xk - xi) * (y - yi)) / (yk - yi) + xi) c = !c;
  }
  return c;
}

/** Terrain sampled at cell centres, raised to building tops and crowns. */
export function heightField(spec: { nx: number; ny: number; cell: number; x0: number; y0: number }, ground: (x: number, y: number) => number, solids: Solid[], crowns: Crown[] = []): HeightField {
  const { nx, ny, cell, x0, y0 } = spec;
  const h = new Float32Array(nx * ny), cover = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = ground(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell);
    h[j * nx + i] = Number.isFinite(v) ? v : 0;
  }
  const span = (a: number, b: number, n: number, o: number) => [Math.max(0, Math.floor((a - o) / cell - 0.5)), Math.min(n - 1, Math.ceil((b - o) / cell - 0.5))];
  for (const s of solids) {
    const outer = s.rings[0];
    if (!outer || outer.length < 3) continue;
    let ax = Infinity, ay = Infinity, bx = -Infinity, by = -Infinity;
    for (const [x, y] of outer) { if (x < ax) ax = x; if (x > bx) bx = x; if (y < ay) ay = y; if (y > by) by = y; }
    const [i0, i1] = span(ax, bx, nx, x0), [j0, j1] = span(ay, by, ny, y0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * cell, y = y0 + (j + 0.5) * cell;
      if (!inRing(outer, x, y) || s.rings.slice(1).some((r) => inRing(r, x, y))) continue;
      const k = j * nx + i;
      if (s.top > h[k]) h[k] = s.top;
      cover[k] = 1;
    }
  }
  for (const c of crowns) {
    const r = Math.max(c.r, cell * 0.5);
    const [i0, i1] = span(c.x - r, c.x + r, nx, x0), [j0, j1] = span(c.y - r, c.y + r, ny, y0);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = x0 + (i + 0.5) * cell - c.x, dy = y0 + (j + 0.5) * cell - c.y;
      if (dx * dx + dy * dy > r * r) continue;
      const k = j * nx + i;
      if (c.top > h[k]) { h[k] = c.top; if (!cover[k]) cover[k] = 2; }
    }
  }
  return { nx, ny, cell, x0, y0, h, cover };
}

const FAR_BELOW = -1e7;

/**
 * Cells in sun for one sun position (1 = sunlit), by sweeping from the sun's side.
 * `shadow` is scratch space of the grid's size.
 */
export function sunlit(f: HeightField, azimuth: number, altitude: number, lit: Uint8Array, shadow: Float32Array = new Float32Array(f.nx * f.ny)): Uint8Array {
  const { nx, ny, cell, h } = f;
  if (altitude <= 0) { lit.fill(0); return lit; }
  const sx = Math.sin((azimuth * Math.PI) / 180), sy = Math.cos((azimuth * Math.PI) / 180);
  const m = Math.max(Math.abs(sx), Math.abs(sy));
  const dx = sx / m, dy = sy / m;
  const drop = cell * Math.hypot(dx, dy) * Math.tan((altitude * Math.PI) / 180);
  const eps = 1e-3;
  const at = (i: number, j: number) => (i >= 0 && i < nx && j >= 0 && j < ny ? shadow[j * nx + i] : FAR_BELOW);
  if (Math.abs(dx) >= Math.abs(dy)) {
    // whole columns, from the sun's side; the point one step towards the sun lies on the previous column
    const di = dx > 0 ? 1 : -1;
    for (let s = 0; s < nx; s++) {
      const i = di > 0 ? nx - 1 - s : s;
      for (let j = 0; j < ny; j++) {
        const jj = j + dy, j0 = Math.floor(jj), t = jj - j0;
        const up = at(i + di, j0) * (1 - t) + at(i + di, j0 + 1) * t;
        const k = j * nx + i, thr = up - drop;
        lit[k] = h[k] >= thr - eps ? 1 : 0;
        shadow[k] = h[k] > thr ? h[k] : thr;
      }
    }
  } else {
    const dj = dy > 0 ? 1 : -1;
    for (let s = 0; s < ny; s++) {
      const j = dj > 0 ? ny - 1 - s : s;
      for (let i = 0; i < nx; i++) {
        const ii = i + dx, i0 = Math.floor(ii), t = ii - i0;
        const up = at(i0, j + dj) * (1 - t) + at(i0 + 1, j + dj) * t;
        const k = j * nx + i, thr = up - drop;
        lit[k] = h[k] >= thr - eps ? 1 : 0;
        shadow[k] = h[k] > thr ? h[k] : thr;
      }
    }
  }
  return lit;
}

/** Mean hours of direct sun per day in each cell. */
export function sunHours(f: HeightField, samples: SunSample[]): Float32Array {
  const n = f.nx * f.ny;
  const hours = new Float32Array(n), lit = new Uint8Array(n), shadow = new Float32Array(n);
  for (const s of samples) {
    sunlit(f, s.azimuth, s.altitude, lit, shadow);
    for (let k = 0; k < n; k++) if (lit[k]) hours[k] += s.hours;
  }
  return hours;
}

/** Hour bands for the map: one hour apart up to 4, then two hours apart. */
export const SUN_HOUR_BANDS = [0, 1, 2, 3, 4, 6, 8, 10, 12, 14] as const;
export const SUN_HOUR_COLORS = ["#262a63", "#463a8a", "#71489b", "#a2568f", "#cf6b72", "#ea8f55", "#f4b84a", "#f8db6d", "#fcefa8", "#fffbe2"];
export const sunBand = (h: number) => { let b = 0; for (let k = 1; k < SUN_HOUR_BANDS.length; k++) if (h >= SUN_HOUR_BANDS[k]) b = k; return b; };
export const sunBandLabel = (b: number) => (b + 1 < SUN_HOUR_BANDS.length ? `${SUN_HOUR_BANDS[b]}–${SUN_HOUR_BANDS[b + 1]} h` : `${SUN_HOUR_BANDS[b]} h or more`);

/** "3 h 20 min" style. */
export function hoursLabel(h: number): string {
  const total = Math.round(h * 60);
  const hh = Math.floor(total / 60), mm = total % 60;
  return hh && mm ? `${hh} h ${mm} min` : hh ? `${hh} h` : `${mm} min`;
}
