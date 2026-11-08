import { getSessionForApi, toPublic } from "@/lib/auth/session";
import { json, route } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const s = await getSessionForApi();
  return json({ user: s ? toPublic(s.user) : null }, { headers: { "Cache-Control": "no-store" } });
});
