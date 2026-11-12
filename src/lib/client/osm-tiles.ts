"use client";

import { childTiles, mergeTileFeatures, OSM_MAX_ZOOM, tilesForArea, type OsmTile } from "../geo/osm-tiles";
import { Projector } from "../geo/projection";
import type { Area, OsmFeature } from "../geo/types";

/** Tiles requested at once (public Overpass servers allow only a few parallel queries per client). */
export const OSM_TILE_CONCURRENCY = 3;
/** Attempts per tile for busy-server answers (429, 502, 503, 504) and network errors. */
const ATTEMPTS = 3;
const BACKOFF_MS = [1500, 4000];

export interface OsmTilesResult {
  features: OsmFeature[];
  truncated: boolean;
  /** tiles that could not be loaded after retries (0 = complete) */
  failed: number;
  total: number;
  /** a message from the server for the first failed tile */
  error?: string;
}

/** The area's bounding box with a small margin, so features just outside its edge are complete. */
export function areaBbox(area: Area): [number, number, number, number] {
  const corners = new Projector(area).cornersLngLat();
  const lngs = corners.map((c) => c[0]), lats = corners.map((c) => c[1]);
  const pad = 0.0004; // ~40 m
  return [Math.min(...lngs) - pad, Math.min(...lats) - pad, Math.max(...lngs) + pad, Math.max(...lats) + pad];
}

const wait = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve) => {
  const t = setTimeout(resolve, ms);
  signal?.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
});

type TileAnswer = { ok: true; features: OsmFeature[]; truncated: boolean } | { ok: false; split?: boolean; error: string };

async function fetchTile(t: OsmTile, signal?: AbortSignal): Promise<TileAnswer> {
  let error = "OpenStreetMap could not be reached.";
  for (let i = 0; i < ATTEMPTS; i++) {
    if (signal?.aborted) break;
    if (i) await wait(BACKOFF_MS[Math.min(i - 1, BACKOFF_MS.length - 1)], signal);
    let res: Response;
    try { res = await fetch(`/api/osm/tile/${t.z}/${t.x}/${t.y}`, { signal }); }
    catch { error = "Can't reach the server."; continue; }
    if (res.ok) {
      const body = (await res.json()) as { features: OsmFeature[]; truncated: boolean };
      return { ok: true, features: body.features, truncated: body.truncated };
    }
    let msg = "";
    let split = false;
    try {
      const b = (await res.json()) as { error?: { message?: string; fields?: Record<string, string> } };
      msg = b.error?.message ?? ""; split = b.error?.fields?.split === "true";
    } catch { /* not JSON */ }
    if (res.status === 413 && split) return { ok: false, split: true, error: msg };
    error = msg || `Request failed (${res.status}).`;
    if (![429, 500, 502, 503, 504].includes(res.status)) break;
    if (res.status === 429) {
      // the limiter says when to come back; wait a little of it, the next attempt may still be early
      const after = Number(res.headers.get("retry-after"));
      if (after > 10) break;
    }
  }
  return { ok: false, error };
}

/**
 * Load the OpenStreetMap features of an area tile by tile: a few tiles in parallel, retries with
 * back-off for busy servers, dense tiles split in four. Tiles already loaded are cached by the
 * server (and its CDN), so loading again after a failure only costs the missing tiles.
 */
export async function loadOsmTiles(area: Area, opts: { onProgress?: (done: number, total: number) => void; signal?: AbortSignal; concurrency?: number } = {}): Promise<OsmTilesResult> {
  const queue: OsmTile[] = tilesForArea(areaBbox(area));
  const lists: OsmFeature[][] = [];
  let total = queue.length, done = 0, failed = 0, truncated = false, error: string | undefined;
  const worker = async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      const r = await fetchTile(t, opts.signal);
      if (r.ok) { lists.push(r.features); truncated ||= r.truncated; done++; }
      else if (r.split && t.z < OSM_MAX_ZOOM) { const kids = childTiles(t); queue.push(...kids); total += kids.length - 1; }
      else { failed++; done++; error ??= r.error; }
      opts.onProgress?.(done, total);
    }
  };
  const n = Math.max(1, Math.min(opts.concurrency ?? OSM_TILE_CONCURRENCY, queue.length));
  // workers pick up children of split tiles too, so keep them running until the queue stays empty
  await Promise.all(Array.from({ length: n }, worker));
  while (queue.length) await Promise.all(Array.from({ length: Math.min(n, queue.length) }, worker));
  return { features: mergeTileFeatures(lists), truncated, failed, total, error };
}
