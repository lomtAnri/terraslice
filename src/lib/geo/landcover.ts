/**
 * ESA WorldCover 2021 (10 m, worldwide, CC BY 4.0) as a small raster of class codes covering
 * an area, in geographic coordinates. Rows run north to south.
 */
export interface CoverGrid {
  west: number;
  south: number;
  east: number;
  north: number;
  width: number;
  height: number;
  data: Uint8Array;
}

/** WorldCover class codes used for trees. */
export const COVER = { trees: 10, shrubs: 20, grass: 30, crops: 40, built: 50, bare: 60, snow: 70, water: 80, wetland: 90, mangroves: 95, moss: 100 } as const;

/** Spacing (m) and height range (m) of trees generated from each land cover class. */
export const COVER_TREES: Record<number, { spacing: number; min: number; max: number }> = {
  [COVER.trees]: { spacing: 7, min: 10, max: 19 },
  [COVER.mangroves]: { spacing: 6, min: 5, max: 11 },
  [COVER.shrubs]: { spacing: 7, min: 1.5, max: 3.5 },
};

export const COVER_ATTRIBUTION = "© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021)";

export function coverClassAt(c: CoverGrid, lng: number, lat: number): number {
  const col = Math.floor(((lng - c.west) / (c.east - c.west)) * c.width);
  const row = Math.floor(((c.north - lat) / (c.north - c.south)) * c.height);
  if (col < 0 || row < 0 || col >= c.width || row >= c.height) return 0;
  return c.data[row * c.width + col];
}

/** Approximate ground area of one cover pixel in square metres. */
export function coverPixelArea(c: CoverGrid): number {
  const lat = ((c.north + c.south) / 2) * (Math.PI / 180);
  return (((c.east - c.west) / c.width) * 111_320 * Math.cos(lat)) * (((c.north - c.south) / c.height) * 110_574);
}

export function encodeCover(c: CoverGrid): Omit<CoverGrid, "data"> & { data: string } {
  return { ...c, data: Buffer.from(c.data).toString("base64") };
}

export function decodeCover(c: Omit<CoverGrid, "data"> & { data: string }): CoverGrid {
  const bin = atob(c.data);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  return { ...c, data };
}
