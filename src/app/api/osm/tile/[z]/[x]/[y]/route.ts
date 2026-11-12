import { OSM_LAYERS } from "@/lib/geo/osm";
import { OSM_TILE_MAX_CHARS, tileBbox, validTile } from "@/lib/geo/osm-tiles";
import { clientIp, errorResponse, HttpError, route } from "@/lib/server/http";
import { fetchOsm, osmTimeoutMs } from "@/lib/server/overpass";
import { throttle } from "@/lib/server/throttle";

// Vercel caps this per plan; a tile is small, so Overpass usually answers well within it
export const maxDuration = 60;
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ z: string; x: string; y: string }> };

/**
 * OpenStreetMap features of one web-mercator tile, every layer. Responses are the same for every
 * visitor, so the CDN keeps them (s-maxage) and the database cache sits behind it; a tile too
 * dense to send in one response answers 413 with `split: true` and the browser asks for its four
 * children instead.
 */
export const GET = route<Ctx>(async (req, ctx) => {
  const p = await ctx.params;
  const t = { z: Number(p.z), x: Number(p.x), y: Number(p.y) };
  if (!validTile(t)) throw new HttpError(404, "Unknown tile.");
  throttle("osmTile", clientIp(req));
  const bbox = tileBbox(t);
  const result = await fetchOsm(bbox, [...OSM_LAYERS], Math.min(osmTimeoutMs(), 55_000));
  const body = JSON.stringify({ tile: t, features: result.features, truncated: result.truncated, source: result.source, fetchedAt: result.fetchedAt });
  if (body.length > OSM_TILE_MAX_CHARS) {
    return errorResponse(413, "This map tile is too dense for one response.", { split: "true" }, { "Cache-Control": "public, max-age=3600, s-maxage=86400" });
  }
  return new Response(body, {
    headers: {
      "Content-Type": "application/json",
      // OSM changes slowly: a day in the browser, a week at the CDN (as long as the database cache)
      "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
    },
  });
});
