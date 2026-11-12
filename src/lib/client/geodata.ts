"use client";

import { PMTiles } from "pmtiles";
import { mergeTileFeatures } from "../geo/osm-tiles";
import type { Area, OsmFeature } from "../geo/types";
import { datasetFor, EMPTY_MANIFEST, type Dataset, type Manifest } from "../geodata/manifest";
import { decodeTile } from "../geodata/mvt";
import { tilesToRead } from "../geodata/tiling";
import { areaBbox } from "./osm-tiles";

/** Tile requests in flight at once (HTTP range requests to object storage). */
const CONCURRENCY = 8;

let manifest: Promise<Manifest> | null = null;
const archives = new Map<string, PMTiles>();

function loadManifest(): Promise<Manifest> {
  manifest ??= fetch("/api/geodata/manifest")
    .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : EMPTY_MANIFEST))
    .catch(() => { manifest = null; return EMPTY_MANIFEST; });
  return manifest;
}

export interface GeodataResult {
  features: OsmFeature[];
  dataset: Dataset;
  tiles: number;
  bytes: number;
  ms: number;
}

/**
 * The area's map features from Terraslice's own data (PMTiles read with HTTP range requests), or
 * null when no region covers the area. Throws when a covering region cannot be read, so the
 * caller can fall back to Overpass.
 */
export async function loadGeodata(area: Area, signal?: AbortSignal): Promise<GeodataResult | null> {
  const t0 = performance.now();
  const bbox = areaBbox(area);
  const dataset = datasetFor(await loadManifest(), bbox);
  if (!dataset) return null;
  let archive = archives.get(dataset.url);
  if (!archive) { archive = new PMTiles(dataset.url); archives.set(dataset.url, archive); }
  const queue = tilesToRead(bbox);
  const lists: OsmFeature[][] = [];
  let bytes = 0;
  const worker = async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      const r = await archive!.getZxy(t.z, t.x, t.y, signal);
      if (!r) continue; // no data in this tile
      bytes += r.data.byteLength;
      lists.push(decodeTile(new Uint8Array(r.data), t.z, t.x, t.y));
    }
  };
  const total = queue.length;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, total) }, worker));
  return { features: mergeTileFeatures(lists), dataset, tiles: total, bytes, ms: Math.round(performance.now() - t0) };
}
