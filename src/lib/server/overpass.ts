import "server-only";
import { createHash } from "node:crypto";
import { eq, lt } from "drizzle-orm";
import { db, schema } from "../db";
import { normalizeOverpass, overpassQuery, type OsmLayer, type OverpassElement } from "../geo/osm";
import type { OsmFeature } from "../geo/types";
import { HttpError } from "./http";

const DEFAULT_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

export function overpassEndpoints(): string[] {
  const env = process.env.OVERPASS_URLS?.split(",").map((s) => s.trim()).filter(Boolean);
  return env && env.length ? env : DEFAULT_ENDPOINTS;
}

const CACHE_DAYS = 7;
const MAX_CACHE_BYTES = 8_000_000;
const MAX_FEATURES = 150_000;
const USER_AGENT = process.env.OSM_USER_AGENT || "Terraslice/1.0 (site context exporter)";

export interface OsmResult {
  features: OsmFeature[];
  source: "cache" | "live";
  fetchedAt: string;
  truncated: boolean;
}

function cacheKey(bbox: [number, number, number, number], layers: OsmLayer[]) {
  const b = bbox.map((v) => v.toFixed(5)).join(",");
  return createHash("sha1").update(`${b}|${[...layers].sort().join(",")}|v4`).digest("hex"); // bump when the Overpass query changes
}

async function fetchOne(url: string, query: string, signal: AbortSignal): Promise<OverpassElement[]> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT, Accept: "application/json" },
    body: "data=" + encodeURIComponent(query),
    signal,
    cache: "no-store",
  });
  if (res.status === 429) throw new Error("rate limited");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  if (!text.startsWith("{")) throw new Error("non-JSON response");
  const json = JSON.parse(text) as { elements?: OverpassElement[]; remark?: string };
  if (json.remark && /runtime error|out of memory|timed out/i.test(json.remark)) throw new Error(json.remark);
  return json.elements ?? [];
}

/**
 * Overall time allowed for Overpass. Public mirrors are often slow (40 s or more for a city
 * centre), so allow longer when running locally, and longer again for large areas (up to about
 * 3 minutes at 150 km²); serverless hosts cap requests at about 60 s.
 */
export function osmTimeoutMs(areaKm2 = 0): number {
  const env = Number(process.env.OSM_TIMEOUT_MS);
  if (Number.isFinite(env) && env >= 5000) return env;
  if (process.env.VERCEL) return 55_000;
  return Math.round(110_000 + Math.max(0, Math.min(150, areaKm2) - 25) * 600);
}

/** Delay (ms) before starting the next mirror while the previous ones have not answered. */
const STAGGER_MS = 8_000;

/**
 * Query the Overpass mirrors staggered in parallel (the first mirror alone if it answers quickly,
 * otherwise the next ones join in) and take the first good answer.
 */
async function raceMirrors(query: string, timeoutMs: number): Promise<{ elements: OverpassElement[] | null; errors: string[] }> {
  const urls = overpassEndpoints();
  const errors: string[] = [];
  const ctrls = urls.map(() => new AbortController());
  const timers: ReturnType<typeof setTimeout>[] = [];
  try {
    return await new Promise((resolve) => {
      let pending = urls.length, done = false;
      const finish = (elements: OverpassElement[] | null) => { if (!done) { done = true; resolve({ elements, errors }); } };
      timers.push(setTimeout(() => { errors.push("all mirrors: timeout"); finish(null); }, timeoutMs));
      urls.forEach((url, i) => {
        const start = () => {
          if (done) return;
          fetchOne(url, query, ctrls[i].signal)
            .then((els) => finish(els))
            .catch((e) => {
              if (!done) errors.push(`${new URL(url).host}: ${e instanceof Error ? (e.name === "AbortError" ? "aborted" : e.message) : String(e)}`);
              if (--pending === 0) finish(null);
            });
        };
        if (i === 0) start(); else timers.push(setTimeout(start, i * STAGGER_MS));
      });
    });
  } finally {
    for (const t of timers) clearTimeout(t);
    for (const c of ctrls) c.abort();
  }
}

/** Query Overpass with a database cache in front. */
export async function fetchOsm(bbox: [number, number, number, number], layers: OsmLayer[], timeoutMs = osmTimeoutMs()): Promise<OsmResult> {
  const key = cacheKey(bbox, layers);
  let database: ReturnType<typeof db> | null = null;
  try { database = db(); } catch { database = null; }
  if (database) {
    try {
      const [hit] = await database.select().from(schema.osmCache).where(eq(schema.osmCache.key, key)).limit(1);
      if (hit && Date.now() - hit.createdAt.getTime() < CACHE_DAYS * 86_400_000) {
        const data = hit.data as { features: OsmFeature[]; truncated: boolean };
        return { features: data.features, truncated: data.truncated, source: "cache", fetchedAt: hit.createdAt.toISOString() };
      }
    } catch (e) {
      // the cache is an optimisation: carry on without it if the database is unavailable
      console.warn("[osm] cache unavailable:", e instanceof Error ? e.message : e);
      database = null;
    }
  }
  const query = overpassQuery(bbox, layers, Math.max(25, Math.round(timeoutMs / 1000) - 5));
  const { elements, errors } = await raceMirrors(query, timeoutMs);
  if (!elements) {
    console.warn("[osm] all endpoints failed", errors);
    throw new HttpError(503, "OpenStreetMap servers are busy right now. Terrain and contours still work — try the map layers again in a minute.");
  }
  let features = normalizeOverpass(elements);
  const truncated = features.length > MAX_FEATURES;
  if (truncated) features = features.slice(0, MAX_FEATURES);
  const fetchedAt = new Date();
  if (database) {
    try {
      const payload = { features, truncated };
      if (JSON.stringify(payload).length <= MAX_CACHE_BYTES) {
        await database.insert(schema.osmCache).values({ key, data: payload, createdAt: fetchedAt })
          .onConflictDoUpdate({ target: schema.osmCache.key, set: { data: payload, createdAt: fetchedAt } });
      }
      if (Math.random() < 0.05) await database.delete(schema.osmCache).where(lt(schema.osmCache.createdAt, new Date(Date.now() - CACHE_DAYS * 86_400_000)));
    } catch (e) {
      console.warn("[osm] could not write the cache:", e instanceof Error ? e.message : e);
    }
  }
  return { features, truncated, source: "live", fetchedAt: fetchedAt.toISOString() };
}
