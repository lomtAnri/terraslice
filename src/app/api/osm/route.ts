import { z } from "zod";
import { OSM_LAYERS } from "@/lib/geo/osm";
import { Projector } from "@/lib/geo/projection";
import { clientIp, json, readJson, route } from "@/lib/server/http";
import { throttle } from "@/lib/server/throttle";
import { fetchOsm, osmTimeoutMs } from "@/lib/server/overpass";
import { areaSchema } from "@/lib/settings";

// Vercel caps this per plan; locally the Overpass wait is longer (see osmTimeoutMs)
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  area: areaSchema,
  layers: z.array(z.enum(OSM_LAYERS)).min(1, "Choose at least one map layer").max(OSM_LAYERS.length),
});

/** OpenStreetMap features for an area (anonymous use allowed; results are cached). */
export const POST = route(async (req) => {
  throttle("osm", clientIp(req));
  const body = await readJson(req, bodySchema);
  const proj = new Projector(body.area);
  const corners = proj.cornersLngLat();
  const lngs = corners.map((c) => c[0]), lats = corners.map((c) => c[1]);
  const pad = 0.0004; // ~40 m so features crossing the edge are complete before clipping
  const bbox: [number, number, number, number] = [Math.min(...lngs) - pad, Math.min(...lats) - pad, Math.max(...lngs) + pad, Math.max(...lats) + pad];
  const layers = [...new Set(body.layers)];
  const result = await fetchOsm(bbox, layers, osmTimeoutMs((body.area.width * body.area.height) / 1e6));
  return json(result, { headers: { "Cache-Control": "private, max-age=600" } });
});
