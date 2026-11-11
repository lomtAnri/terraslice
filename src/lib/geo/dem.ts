import { isNoData } from "./dem-repair";
import { latToPy, lngToPx, pxToLng, pyToLat, TILE_SIZE } from "./mercator";
import type { LngLat } from "./types";

/**
 * Elevation grid in Web-Mercator pixel space at zoom `z`.
 * Cell (i, j) is the pixel whose centre is at global pixel (x0 + i + 0.5, y0 + j + 0.5).
 */
export interface DemGrid {
  z: number;
  x0: number;
  y0: number;
  width: number;
  height: number;
  data: Float32Array;
}

export interface TileRef {
  z: number;
  x: number;
  y: number;
}

/** Pixel window [px0, py0, px1, py1) (integers) covering a set of lon/lat points plus a margin. */
export function pixelWindow(points: LngLat[], z: number, margin: number): [number, number, number, number] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [lng, lat] of points) {
    const px = lngToPx(lng, z);
    const py = latToPy(lat, z);
    a = Math.min(a, px); b = Math.min(b, py); c = Math.max(c, px); d = Math.max(d, py);
  }
  return [Math.floor(a - margin), Math.floor(b - margin), Math.ceil(c + margin), Math.ceil(d + margin)];
}

export function tilesForWindow(z: number, win: [number, number, number, number]): TileRef[] {
  const n = Math.pow(2, z);
  const tx0 = Math.max(0, Math.floor(win[0] / TILE_SIZE));
  const ty0 = Math.max(0, Math.floor(win[1] / TILE_SIZE));
  const tx1 = Math.min(n - 1, Math.floor((win[2] - 1) / TILE_SIZE));
  const ty1 = Math.min(n - 1, Math.floor((win[3] - 1) / TILE_SIZE));
  const out: TileRef[] = [];
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) out.push({ z, x, y });
  return out;
}

/** Terrarium encoding: height = R·256 + G + B/256 − 32768 (metres). */
export function terrariumHeight(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

/** Copy one decoded RGBA tile into the grid window. "No data" pixels become NaN, for fillGaps. */
export function blitTerrariumTile(grid: DemGrid, tile: TileRef, rgba: Uint8ClampedArray | Uint8Array): void {
  const tx = tile.x * TILE_SIZE - grid.x0;
  const ty = tile.y * TILE_SIZE - grid.y0;
  for (let j = 0; j < TILE_SIZE; j++) {
    const gy = ty + j;
    if (gy < 0 || gy >= grid.height) continue;
    for (let i = 0; i < TILE_SIZE; i++) {
      const gx = tx + i;
      if (gx < 0 || gx >= grid.width) continue;
      const k = (j * TILE_SIZE + i) * 4;
      const h = terrariumHeight(rgba[k], rgba[k + 1], rgba[k + 2]);
      grid.data[gy * grid.width + gx] = isNoData(h) ? NaN : h;
    }
  }
}

export function emptyGrid(z: number, win: [number, number, number, number]): DemGrid {
  const width = win[2] - win[0];
  const height = win[3] - win[1];
  return { z, x0: win[0], y0: win[1], width, height, data: new Float32Array(width * height).fill(NaN) };
}

/** Fill NaN cells (missing tiles) from the nearest valid neighbours, row then column wise. */
export function fillGaps(grid: DemGrid): number {
  const { width: w, height: h, data } = grid;
  let missing = 0;
  for (let k = 0; k < data.length; k++) if (Number.isNaN(data[k])) missing++;
  if (!missing || missing === data.length) return missing;
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < h; j++) {
      let last = NaN;
      for (let i = 0; i < w; i++) { const v = data[j * w + i]; if (!Number.isNaN(v)) last = v; else if (!Number.isNaN(last)) data[j * w + i] = last; }
      last = NaN;
      for (let i = w - 1; i >= 0; i--) { const v = data[j * w + i]; if (!Number.isNaN(v)) last = v; else if (!Number.isNaN(last)) data[j * w + i] = last; }
    }
    for (let i = 0; i < w; i++) {
      let last = NaN;
      for (let j = 0; j < h; j++) { const v = data[j * w + i]; if (!Number.isNaN(v)) last = v; else if (!Number.isNaN(last)) data[j * w + i] = last; }
      last = NaN;
      for (let j = h - 1; j >= 0; j--) { const v = data[j * w + i]; if (!Number.isNaN(v)) last = v; else if (!Number.isNaN(last)) data[j * w + i] = last; }
    }
  }
  return missing;
}

/** Bilinear sample at global pixel coordinates (pixel centres at integer + 0.5). */
export function sampleAt(grid: DemGrid, gx: number, gy: number): number {
  const fx = gx - grid.x0 - 0.5;
  const fy = gy - grid.y0 - 0.5;
  const i0 = Math.max(0, Math.min(grid.width - 1, Math.floor(fx)));
  const j0 = Math.max(0, Math.min(grid.height - 1, Math.floor(fy)));
  const i1 = Math.min(grid.width - 1, i0 + 1);
  const j1 = Math.min(grid.height - 1, j0 + 1);
  const tx = Math.max(0, Math.min(1, fx - i0));
  const ty = Math.max(0, Math.min(1, fy - j0));
  const d = grid.data, w = grid.width;
  const a = d[j0 * w + i0], b = d[j0 * w + i1], c = d[j1 * w + i0], e = d[j1 * w + i1];
  return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty;
}

export function sampleLngLat(grid: DemGrid, lng: number, lat: number): number {
  return sampleAt(grid, lngToPx(lng, grid.z), latToPy(lat, grid.z));
}

/** Global pixel → lon/lat for this grid's zoom. */
export function gridPxToLngLat(grid: DemGrid, gx: number, gy: number): LngLat {
  return [pxToLng(gx, grid.z), pyToLat(gy, grid.z)];
}

/** Separable Gaussian blur (σ in pixels); returns a new grid. σ ≤ 0 returns the input. */
export function gaussianBlur(grid: DemGrid, sigma: number): DemGrid {
  if (!(sigma > 0)) return grid;
  const r = Math.max(1, Math.ceil(sigma * 3));
  const k = new Float32Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); s += k[i + r]; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  const { width: w, height: h, data } = grid;
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    const row = j * w;
    for (let i = 0; i < w; i++) {
      let acc = 0;
      for (let t = -r; t <= r; t++) acc += data[row + Math.min(w - 1, Math.max(0, i + t))] * k[t + r];
      tmp[row + i] = acc;
    }
  }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      let acc = 0;
      for (let t = -r; t <= r; t++) acc += tmp[Math.min(h - 1, Math.max(0, j + t)) * w + i] * k[t + r];
      out[j * w + i] = acc;
    }
  }
  return { ...grid, data: out };
}

export function gridRange(grid: DemGrid): { min: number; max: number } {
  let min = Infinity, max = -Infinity;
  for (const v of grid.data) { if (v < min) min = v; if (v > max) max = v; }
  return { min, max };
}

/**
 * Level water bodies. Elevation models are noisy over water, which produces
 * rings of spurious contours on rivers and lakes. Every cell inside a water
 * polygon (holes respected) is set to a low percentile of the cells inside it,
 * i.e. the water surface. Returns a new grid; the input is left untouched.
 */
export function flattenWater(grid: DemGrid, polygons: LngLat[][][], percentile = 0.2): DemGrid {
  return levelWater(grid, polygons, percentile).grid;
}

/** Like flattenWater, also returning each water polygon's level (for flattening the map's own terrain). */
export function levelWater(grid: DemGrid, polygons: LngLat[][][], percentile = 0.2): { grid: DemGrid; levels: { poly: LngLat[][]; level: number }[] } {
  const levels: { poly: LngLat[][]; level: number }[] = [];
  if (!polygons.length) return { grid, levels };
  const data = new Float32Array(grid.data);
  const { width: W, height: H } = grid;
  for (const poly of polygons) {
    const rings = poly
      .filter((r) => r.length >= 3)
      .map((r) => r.map(([lng, lat]) => [lngToPx(lng, grid.z) - grid.x0 - 0.5, latToPy(lat, grid.z) - grid.y0 - 0.5] as [number, number]));
    if (!rings.length) continue;
    let ymin = Infinity, ymax = -Infinity;
    for (const [, y] of rings[0]) { ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
    const j0 = Math.max(0, Math.ceil(ymin)), j1 = Math.min(H - 1, Math.floor(ymax));
    if (j0 > j1) continue;
    // even-odd scanline fill over all rings: holes cancel out
    const cells: number[] = [];
    const xs: number[] = [];
    for (let j = j0; j <= j1; j++) {
      xs.length = 0;
      for (const r of rings) {
        for (let k = 0, m = r.length - 1; k < r.length; m = k++) {
          const [xa, ya] = r[m], [xb, yb] = r[k];
          if ((ya > j) !== (yb > j)) xs.push(xa + ((j - ya) * (xb - xa)) / (yb - ya));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil(xs[k])), i1 = Math.min(W - 1, Math.floor(xs[k + 1]));
        for (let i = i0; i <= i1; i++) cells.push(j * W + i);
      }
    }
    if (cells.length < 4) continue;
    const vals = cells.map((c) => data[c]).filter((v) => Number.isFinite(v) && !isNoData(v)).sort((a, b) => a - b);
    if (!vals.length) continue;
    let level = vals[Math.min(vals.length - 1, Math.floor(vals.length * percentile))];
    // some models carry the sea and river bed (bathymetry) instead of the water surface: then the
    // shoreline, not the inside, tells the level, and tidal water near sea level sits at 0
    const edge: number[] = [];
    for (const r of rings) {
      for (let k = 0; k < r.length; k++) {
        const [xa, ya] = r[k], [xb, yb] = r[(k + 1) % r.length];
        const n = Math.max(1, Math.ceil(Math.hypot(xb - xa, yb - ya)));
        for (let t = 0; t < n && edge.length < 20000; t++) {
          const x = xa + ((xb - xa) * t) / n, y = ya + ((yb - ya) * t) / n;
          if (x >= 0 && y >= 0 && x <= W - 1 && y <= H - 1) {
            const v = sampleAt(grid, grid.x0 + x + 0.5, grid.y0 + y + 0.5);
            if (Number.isFinite(v) && !isNoData(v)) edge.push(v);
          }
        }
      }
    }
    if (edge.length >= 8) {
      edge.sort((a, b) => a - b);
      // shoreline samples mix bank and bed: the upper quartile is the bank, the median about the waterline
      const bank = edge[Math.floor(edge.length * 0.75)], mid = edge[Math.floor(edge.length / 2)];
      if (level < bank - 6) level = Math.abs(bank) < 4 ? 0 : Math.max(level, mid);
    }
    for (const c of cells) data[c] = level;
    levels.push({ poly, level });
  }
  return { grid: { ...grid, data }, levels };
}

/** Terrarium-encode `level` into the pixels of an RGBA tile covered by each polygon. Returns whether any changed. */
export function levelTile(rgba: Uint8ClampedArray, size: number, z: number, x: number, y: number, list: { level: number; rings: LngLat[][] }[]): boolean {
  const world = size * 2 ** z;
  const px = (lng: number) => ((lng + 180) / 360) * world - x * size;
  const py = (lat: number) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * world - y * size; };
  let changed = false;
  const xs: number[] = [];
  for (const w of list) {
    if (!Number.isFinite(w.level) || isNoData(w.level)) continue;
    const v = Math.min(65535.99, Math.max(0, w.level + 32768));
    const r = Math.floor(v / 256), g = Math.floor(v) % 256, b = Math.min(255, Math.round((v - Math.floor(v)) * 256));
    const rings = w.rings.map((ring) => ring.map(([lng, lat]) => [px(lng), py(lat)] as [number, number]));
    for (let j = 0; j < size; j++) {
      const cy = j + 0.5;
      xs.length = 0;
      for (const ring of rings) {
        for (let k = 0, m = ring.length - 1; k < ring.length; m = k++) {
          const [xa, ya] = ring[m], [xb, yb] = ring[k];
          if ((ya > cy) !== (yb > cy)) xs.push(xa + ((cy - ya) * (xb - xa)) / (yb - ya));
        }
      }
      if (xs.length < 2) continue;
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil(xs[k] - 0.5)), i1 = Math.min(size - 1, Math.floor(xs[k + 1] - 0.5));
        for (let i = i0; i <= i1; i++) {
          const o = (j * size + i) * 4;
          rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = 255;
          changed = true;
        }
      }
    }
  }
  return changed;
}
