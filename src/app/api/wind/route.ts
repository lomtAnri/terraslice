import { z } from "zod";
import { clientIp, HttpError, json, route, zodFields } from "@/lib/server/http";
import { throttle } from "@/lib/server/throttle";
import { getWindClimate } from "@/lib/server/wind";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const query = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });

/** The wind climate (hour counts by month, direction and speed) for a place. */
export const GET = route(async (req) => {
  throttle("wind", clientIp(req));
  const r = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!r.success) throw new HttpError(400, "Give a latitude and longitude.", zodFields(r.error));
  const climate = await getWindClimate(r.data.lat, r.data.lng);
  return json({ climate }, { headers: { "Cache-Control": "private, max-age=86400" } });
});
