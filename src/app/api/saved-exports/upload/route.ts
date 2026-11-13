import { requireApiUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { saveRequestSchema } from "@/lib/saved-exports";
import { startSave } from "@/lib/server/saved-exports";

export const dynamic = "force-dynamic";

/**
 * Start saving a generated export (the user pressed Save): checks the type, the 100 MB file limit
 * and the 1 GB quota on the server, then answers with presigned URLs for a direct upload to R2.
 */
export const POST = route(async (req) => {
  const { user } = await requireApiUser();
  const body = await readJson(req, saveRequestSchema, 4000);
  return json(await startSave(user.id, body), { headers: { "Cache-Control": "no-store" } });
});
