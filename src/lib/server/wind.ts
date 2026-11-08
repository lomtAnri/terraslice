import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "../db";
import { windClimate, type WindClimate } from "../geo/wind";
import { HttpError } from "./http";

/**
 * Hourly wind for a place from the Open-Meteo historical weather API (ERA5 reanalysis, 0.25°),
 * counted into a wind climate and cached: the past does not change, so a place is fetched once.
 */

const ARCHIVE_URL = () => process.env.OPEN_METEO_ARCHIVE_URL || "https://archive-api.open-meteo.com/v1/archive";
const YEARS = 5;
const CACHE_DAYS = 365;
export const WIND_SOURCE = "ERA5 reanalysis (Copernicus Climate Change Service) via Open-Meteo.com, CC BY 4.0";

/** The last full years with data (ERA5 arrives about a week late, so the year just ended counts from mid-January). */
export function windYears(now = new Date()): [number, number] {
  const y = now.getUTCFullYear() - (now.getUTCMonth() === 0 && now.getUTCDate() < 15 ? 2 : 1);
  return [y - YEARS + 1, y];
}

export async function getWindClimate(lat: number, lng: number): Promise<WindClimate> {
  // the reanalysis grid is a quarter degree, so nearby sites share one request
  const la = Math.round(lat * 10) / 10, lo = Math.round(lng * 10) / 10;
  const [y0, y1] = windYears();
  const key = `wind:v1:${la.toFixed(1)},${lo.toFixed(1)}:${y0}-${y1}`;
  try {
    const [hit] = await db().select().from(schema.osmCache).where(eq(schema.osmCache.key, key)).limit(1);
    if (hit && Date.now() - hit.createdAt.getTime() < CACHE_DAYS * 864e5) return hit.data as WindClimate;
  } catch { /* no database: fetch every time */ }

  const url = `${ARCHIVE_URL()}?${new URLSearchParams({
    latitude: la.toFixed(1), longitude: lo.toFixed(1), start_date: `${y0}-01-01`, end_date: `${y1}-12-31`,
    hourly: "wind_speed_10m,wind_direction_10m", wind_speed_unit: "ms", timezone: "GMT", models: "era5",
  })}`;
  let body: { hourly?: { time?: string[]; wind_speed_10m?: (number | null)[]; wind_direction_10m?: (number | null)[] }; reason?: string };
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "Terraslice/1.0 (site analysis)" }, signal: AbortSignal.timeout(45_000), cache: "no-store" });
    body = await res.json();
    if (!res.ok) throw new Error(body?.reason || `HTTP ${res.status}`);
  } catch (e) {
    console.warn("[wind]", e instanceof Error ? e.message : e);
    throw new HttpError(503, "Wind records are unavailable right now. Try again in a minute.");
  }
  const h = body.hourly;
  if (!h?.time?.length || !h.wind_speed_10m || !h.wind_direction_10m) throw new HttpError(502, "The weather service returned no wind records for this place.");
  const climate = windClimate(h.time, h.wind_speed_10m, h.wind_direction_10m, la, lo, WIND_SOURCE);
  if (!climate.hours.some((n) => n > 0)) throw new HttpError(502, "The weather service returned no wind records for this place.");
  try {
    await db().insert(schema.osmCache).values({ key, data: climate }).onConflictDoUpdate({ target: schema.osmCache.key, set: { data: climate, createdAt: new Date() } });
  } catch { /* caching is optional */ }
  return climate;
}
