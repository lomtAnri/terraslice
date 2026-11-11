/**
 * Repair of gaps ("no data") in Terrarium elevation tiles.
 *
 * The free AWS Terrain Tiles have whole tiles, and sometimes whole rows of tiles, at high zoom
 * levels that are plain black: R = G = B = 0, which decodes to −32 768 m. Taken at face value they
 * cut bottomless trenches into the 3D view, the contours and the exported models. The coarser
 * tiles above them are usually complete, so missing pixels are rebuilt from the nearest complete
 * parent tile (bilinear, ignoring the parent's own gaps), and any pixel still missing after that
 * from its nearest valid neighbour in the same tile.
 */

/** Real terrain never goes this low (the deepest ocean trench is about −11 000 m); anything below is "no data". */
export const NODATA_BELOW = -12000;

export function terrariumAt(rgba: ArrayLike<number>, k: number): number {
  return rgba[k] * 256 + rgba[k + 1] + rgba[k + 2] / 256 - 32768;
}

export const isNoData = (h: number) => !(h >= NODATA_BELOW);

/** Write height `h` (metres) into pixel offset `k` of a Terrarium RGBA buffer. */
export function encodeTerrarium(rgba: Uint8ClampedArray | Uint8Array, k: number, h: number): void {
  const v = Math.min(65535.996, Math.max(0, h + 32768));
  const whole = Math.floor(v);
  rgba[k] = whole >> 8;
  rgba[k + 1] = whole & 255;
  rgba[k + 2] = Math.min(255, Math.floor((v - whole) * 256));
  rgba[k + 3] = 255;
}

export function countNoData(rgba: ArrayLike<number>, size: number): number {
  let n = 0;
  for (let k = 0; k < size * size * 4; k += 4) if (isNoData(terrariumAt(rgba, k))) n++;
  return n;
}

/**
 * Fill the missing pixels of tile (z, x, y) from its ancestor (z − dz, x >> dz, y >> dz).
 * Bilinear on the ancestor's pixel centres, leaving out the ancestor's own missing pixels.
 * Returns how many pixels are still missing.
 */
export function fillFromParent(
  child: Uint8ClampedArray | Uint8Array, size: number, x: number, y: number,
  parent: ArrayLike<number>, psize: number, dz: number,
): number {
  const f = 2 ** dz;
  const ox = (x >> dz) * psize, oy = (y >> dz) * psize;
  const scale = psize / size; // parent pixels per child pixel, before the zoom factor
  let left = 0;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const k = (j * size + i) * 4;
      if (!isNoData(terrariumAt(child, k))) continue;
      // child pixel centre in the ancestor tile's pixel space (pixel centres at n + 0.5)
      const gx = ((x * size + i + 0.5) * scale) / f - ox - 0.5;
      const gy = ((y * size + j + 0.5) * scale) / f - oy - 0.5;
      const i0 = Math.max(0, Math.min(psize - 1, Math.floor(gx))), j0 = Math.max(0, Math.min(psize - 1, Math.floor(gy)));
      const i1 = Math.min(psize - 1, i0 + 1), j1 = Math.min(psize - 1, j0 + 1);
      const tx = Math.max(0, Math.min(1, gx - i0)), ty = Math.max(0, Math.min(1, gy - j0));
      let sum = 0, wsum = 0;
      const take = (ii: number, jj: number, w: number) => {
        if (w <= 0) return;
        const h = terrariumAt(parent, (jj * psize + ii) * 4);
        if (isNoData(h)) return;
        sum += h * w; wsum += w;
      };
      take(i0, j0, (1 - tx) * (1 - ty)); take(i1, j0, tx * (1 - ty));
      take(i0, j1, (1 - tx) * ty); take(i1, j1, tx * ty);
      if (wsum > 1e-6) encodeTerrarium(child, k, sum / wsum);
      else left++;
    }
  }
  return left;
}

/** Fill remaining missing pixels from the nearest valid pixel along rows and then columns. Returns false when the tile has no valid pixel at all. */
export function fillNearest(rgba: Uint8ClampedArray | Uint8Array, size: number): boolean {
  const h = new Float32Array(size * size);
  let valid = 0;
  for (let p = 0; p < h.length; p++) { const v = terrariumAt(rgba, p * 4); h[p] = isNoData(v) ? NaN : v; if (!Number.isNaN(h[p])) valid++; }
  if (!valid) return false;
  if (valid === h.length) return true;
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < size; j++) {
      let last = NaN;
      for (let i = 0; i < size; i++) { const v = h[j * size + i]; if (!Number.isNaN(v)) last = v; else if (!Number.isNaN(last)) h[j * size + i] = last; }
      last = NaN;
      for (let i = size - 1; i >= 0; i--) { const v = h[j * size + i]; if (!Number.isNaN(v)) last = v; else if (!Number.isNaN(last)) h[j * size + i] = last; }
    }
    for (let i = 0; i < size; i++) {
      let last = NaN;
      for (let j = 0; j < size; j++) { const v = h[j * size + i]; if (!Number.isNaN(v)) last = v; else if (!Number.isNaN(last)) h[j * size + i] = last; }
      last = NaN;
      for (let j = size - 1; j >= 0; j--) { const v = h[j * size + i]; if (!Number.isNaN(v)) last = v; else if (!Number.isNaN(last)) h[j * size + i] = last; }
    }
  }
  for (let p = 0; p < h.length; p++) {
    const k = p * 4;
    if (isNoData(terrariumAt(rgba, k)) && !Number.isNaN(h[p])) encodeTerrarium(rgba, k, h[p]);
  }
  return true;
}

export interface DecodedTile { data: ArrayLike<number>; size: number }
export type TileGetter = (z: number, x: number, y: number) => Promise<DecodedTile | null>;

export interface RepairResult {
  /** pixels that were missing in the tile as delivered */
  missing: number;
  /** pixels still missing after the parent tiles (0 when fully rebuilt from coarser data) */
  left: number;
}

/**
 * Rebuild the missing pixels of a decoded Terrarium tile in place, from up to `maxUp` ancestor
 * tiles. Pixels the ancestors cannot supply are left missing; callers decide what to do with them.
 */
export async function repairTile(
  rgba: Uint8ClampedArray | Uint8Array, size: number, z: number, x: number, y: number,
  getTile: TileGetter, maxUp = 4,
): Promise<RepairResult> {
  const missing = countNoData(rgba, size);
  let left = missing;
  for (let dz = 1; left > 0 && dz <= maxUp && z - dz >= 0; dz++) {
    let parent: DecodedTile | null = null;
    try { parent = await getTile(z - dz, x >> dz, y >> dz); } catch { parent = null; }
    if (!parent) continue;
    left = fillFromParent(rgba, size, x, y, parent.data, parent.size, dz);
  }
  return { missing, left };
}
