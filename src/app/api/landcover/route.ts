import { z } from "zod";
import { encodeCover } from "@/lib/geo/landcover";
import { Projector } from "@/lib/geo/projection";
import { clientIp, HttpError, json, readJson, route } from "@/lib/server/http";
import { throttle } from "@/lib/server/throttle";
import { readLandCover } from "@/lib/server/landcover";
import { areaSchema } from "@/lib/settings";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const bodySchema = z.object({ area: areaSchema });

/**
 * ESA WorldCover land cover classes (10 m) for an area. Read on the server because the
 * public files do not allow cross-origin requests from browsers. `cover` is null over open sea.
 */
export const POST = route(async (req) => {
  throttle("landcover", clientIp(req));
  const { area } = await readJson(req, bodySchema);
  const corners = new Projector(area).cornersLngLat();
  const lngs = corners.map((c) => c[0]), lats = corners.map((c) => c[1]);
  const pad = 0.0002;
  const bbox: [number, number, number, number] = [Math.min(...lngs) - pad, Math.min(...lats) - pad, Math.max(...lngs) + pad, Math.max(...lats) + pad];
  let cover;
  try {
    cover = await readLandCover(bbox);
  } catch (e) {
    console.warn("[landcover]", e instanceof Error ? e.message : e);
    throw new HttpError(503, "Land cover data is unavailable right now. Trees are generated from OpenStreetMap woods and parks only.");
  }
  return json({ cover: cover ? encodeCover(cover) : null }, { headers: { "Cache-Control": "private, max-age=86400" } });
});
