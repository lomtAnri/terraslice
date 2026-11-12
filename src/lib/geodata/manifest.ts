/**
 * Terraslice's own map data: one PMTiles archive per region (a test area, a country, later more
 * countries), listed in a manifest next to them in public object storage. A region is used for an
 * area only when it covers the whole area; anything else falls back to Overpass and vector tiles.
 */
import { z } from "zod";

export const datasetSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,60}$/),
  name: z.string().max(200),
  /** ISO 3166-1 alpha-2 of the country, for grouping several regions of one country */
  country: z.string().length(2),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  url: z.url(),
  version: z.string().max(40),
  /** when the OpenStreetMap data was current (the extract's timestamp) */
  dataTimestamp: z.string().max(40).optional(),
  built: z.string().max(40),
  bytes: z.number().int().nonnegative(),
  features: z.number().int().nonnegative(),
  tiles: z.number().int().nonnegative(),
  schema: z.literal(1),
  source: z.string().max(300),
  license: z.string().max(100),
  attribution: z.string().max(300),
});
export type Dataset = z.infer<typeof datasetSchema>;

export const manifestSchema = z.object({
  version: z.literal(1),
  updated: z.string().max(40),
  datasets: z.array(datasetSchema).max(500),
});
export type Manifest = z.infer<typeof manifestSchema>;

export const EMPTY_MANIFEST: Manifest = { version: 1, updated: "", datasets: [] };

/** The smallest dataset whose box contains the whole area box (most detailed coverage first). */
export function datasetFor(m: Manifest, bbox: [number, number, number, number]): Dataset | null {
  const inside = m.datasets.filter((d) => d.bbox[0] <= bbox[0] && d.bbox[1] <= bbox[1] && d.bbox[2] >= bbox[2] && d.bbox[3] >= bbox[3]);
  const size = (d: Dataset) => (d.bbox[2] - d.bbox[0]) * (d.bbox[3] - d.bbox[1]);
  return inside.sort((a, b) => size(a) - size(b))[0] ?? null;
}
