import "server-only";
import { HttpError } from "./http";

/**
 * A per-process sliding-window limiter for anonymous endpoints that call outside services
 * (Overpass, land cover, weather, geocoding). It keeps memory bounded and needs no database
 * round trip. With several server instances each keeps its own count, so the effective limit is
 * per instance; that is acceptable for protecting upstream services from one noisy client.
 */

interface Bucket { hits: number[] }
const buckets = new Map<string, Bucket>();
let lastSweep = 0;

export interface Limit { max: number; windowMs: number }

/** Limits per route family. `THROTTLE_SCALE` (e.g. 0.05 in tests, 2 for a busy classroom) scales them all. */
export const LIMITS: Record<string, Limit> = {
  osm: { max: 30, windowMs: 10 * 60_000 },
  // one area is many small tiles (up to 64, more when dense ones are split); repeats are served by the CDN
  osmTile: { max: 600, windowMs: 10 * 60_000 },
  landcover: { max: 40, windowMs: 10 * 60_000 },
  wind: { max: 30, windowMs: 10 * 60_000 },
  geocode: { max: 300, windowMs: 10 * 60_000 },
  rhino: { max: 30, windowMs: 10 * 60_000 },
};

function scaled(l: Limit): Limit {
  const k = Number(process.env.THROTTLE_SCALE || 1);
  return { max: Math.max(1, Math.round(l.max * (Number.isFinite(k) && k > 0 ? k : 1))), windowMs: l.windowMs };
}

/** Count one request for `key` and say whether it is allowed, and when to retry if not. */
export function take(key: string, limit: Limit, now = Date.now()): { ok: boolean; retryAfterS: number; remaining: number } {
  if (now - lastSweep > 60_000) {
    lastSweep = now;
    for (const [k, b] of buckets) if (!b.hits.length || now - b.hits[b.hits.length - 1] > 3_600_000) buckets.delete(k);
    // hard cap on tracked clients
    if (buckets.size > 50_000) buckets.clear();
  }
  let b = buckets.get(key);
  if (!b) { b = { hits: [] }; buckets.set(key, b); }
  const from = now - limit.windowMs;
  while (b.hits.length && b.hits[0] <= from) b.hits.shift();
  if (b.hits.length >= limit.max) return { ok: false, retryAfterS: Math.max(1, Math.ceil((b.hits[0] + limit.windowMs - now) / 1000)), remaining: 0 };
  b.hits.push(now);
  return { ok: true, retryAfterS: 0, remaining: limit.max - b.hits.length };
}

export class ThrottleError extends HttpError {
  constructor(public retryAfterS: number) {
    super(429, `Too many requests from your network. Please wait ${retryAfterS < 90 ? `${retryAfterS} seconds` : `${Math.ceil(retryAfterS / 60)} minutes`} and try again.`);
    this.headers = { "Retry-After": String(retryAfterS) };
  }
}

/** Throw a 429 when the client at `ip` has used up the limit for `family`. */
export function throttle(family: keyof typeof LIMITS, ip: string) {
  const r = take(`${family}:${ip}`, scaled(LIMITS[family]));
  if (!r.ok) throw new ThrottleError(r.retryAfterS);
}

/** For tests. */
export function resetThrottle() { buckets.clear(); }
