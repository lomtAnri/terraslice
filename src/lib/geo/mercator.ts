/** Web-Mercator helpers in "global pixel" space: at zoom z the world is 256·2^z pixels wide. */

export const TILE_SIZE = 256;
const MAX_LAT = 85.0511287798066;

export function worldSize(z: number): number {
  return TILE_SIZE * Math.pow(2, z);
}

export function lngToPx(lng: number, z: number): number {
  return ((lng + 180) / 360) * worldSize(z);
}

export function latToPy(lat: number, z: number): number {
  const l = Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));
  const s = Math.sin((l * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * worldSize(z);
}

export function pxToLng(px: number, z: number): number {
  return (px / worldSize(z)) * 360 - 180;
}

export function pyToLat(py: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * py) / worldSize(z);
  return (180 / Math.PI) * Math.atan(Math.sinh(n));
}

/** Ground size of one pixel in metres at the given latitude. */
export function metresPerPixel(lat: number, z: number): number {
  return (Math.cos((lat * Math.PI) / 180) * 2 * Math.PI * 6378137) / worldSize(z);
}

/**
 * Pick the zoom level for elevation tiles so that the grid has about `targetPx` pixels
 * across the larger side of the area, never finer than `maxZoom`.
 */
export function pickDemZoom(lat: number, sizeMetres: number, targetPx = 1200, maxZoom = 15, minZoom = 8): number {
  for (let z = maxZoom; z >= minZoom; z--) {
    if (sizeMetres / metresPerPixel(lat, z) <= targetPx) return z;
  }
  return minZoom;
}
