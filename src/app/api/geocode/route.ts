import { z } from "zod";
import { clientIp, HttpError, json, route } from "@/lib/server/http";
import { throttle } from "@/lib/server/throttle";

export const dynamic = "force-dynamic";

const PHOTON = process.env.PHOTON_URL || "https://photon.komoot.io";
const NOMINATIM = process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org";
const UA = process.env.OSM_USER_AGENT || "Terraslice/1.0 (site context exporter)";

export interface Place { label: string; name: string; center: [number, number]; bbox?: [number, number, number, number]; kind: string }

const cache = new Map<string, { at: number; places: Place[] }>();
const remember = (k: string, places: Place[]) => {
  cache.set(k, { at: Date.now(), places });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return places;
};

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: { name?: string; street?: string; housenumber?: string; city?: string; state?: string; country?: string; extent?: [number, number, number, number]; osm_value?: string; type?: string };
}

function fromPhoton(f: PhotonFeature): Place {
  const p = f.properties;
  const name = p.name || [p.street, p.housenumber].filter(Boolean).join(" ") || p.city || p.country || "Unnamed place";
  const label = [name, p.city && p.city !== name ? p.city : null, p.state, p.country].filter(Boolean).join(", ");
  const e = p.extent;
  return { label, name, center: f.geometry.coordinates, bbox: e ? [Math.min(e[0], e[2]), Math.min(e[1], e[3]), Math.max(e[0], e[2]), Math.max(e[1], e[3])] : undefined, kind: p.osm_value || p.type || "place" };
}

async function get(url: string) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: ctrl.signal, cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

const q = z.object({
  q: z.string().trim().min(2).max(200).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lon: z.coerce.number().min(-180).max(180).optional(),
}).refine((v) => v.q || (v.lat !== undefined && v.lon !== undefined), "Give a search text or coordinates");

/** Place search (Photon, falling back to Nominatim) and reverse geocoding for project names. */
export const GET = route(async (req) => {
  throttle("geocode", clientIp(req));
  const r = q.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!r.success) throw new HttpError(400, "Type at least two characters to search.");
  const { q: text, lat, lon } = r.data;
  const key = text ? `q:${text.toLowerCase()}` : `r:${lat!.toFixed(4)},${lon!.toFixed(4)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 3600_000) return json({ places: hit.places });
  try {
    const url = text
      ? `${PHOTON}/api/?q=${encodeURIComponent(text)}&limit=6&lang=en`
      : `${PHOTON}/reverse?lat=${lat}&lon=${lon}&limit=1&lang=en`;
    const data = (await get(url)) as { features?: PhotonFeature[] };
    return json({ places: remember(key, (data.features ?? []).map(fromPhoton)) });
  } catch {
    try {
      const url = text
        ? `${NOMINATIM}/search?q=${encodeURIComponent(text)}&format=jsonv2&limit=6&accept-language=en`
        : `${NOMINATIM}/reverse?lat=${lat}&lon=${lon}&format=jsonv2&zoom=14&accept-language=en`;
      const data = await get(url);
      const rows = (Array.isArray(data) ? data : data && !data.error ? [data] : []) as { display_name: string; name?: string; lat: string; lon: string; boundingbox?: string[]; type?: string }[];
      const places: Place[] = rows.map((d) => ({
        label: d.display_name, name: d.name || d.display_name.split(",")[0], center: [+d.lon, +d.lat],
        bbox: d.boundingbox ? [+d.boundingbox[2], +d.boundingbox[0], +d.boundingbox[3], +d.boundingbox[1]] : undefined, kind: d.type || "place",
      }));
      return json({ places: remember(key, places) });
    } catch {
      throw new HttpError(503, "Place search is unavailable right now. You can still pan the map or enter coordinates.");
    }
  }
});
