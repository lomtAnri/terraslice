import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";
import { listSaved, savedExportsEnabled, usage } from "@/lib/server/saved-exports";

export const dynamic = "force-dynamic";

const filterSchema = z.object({
  project: z.union([z.uuid(), z.literal("none")]).optional(),
  ext: z.string().regex(/^[a-z0-9]{1,8}$/).optional(),
});

/** The user's saved exports (newest first), how much of the quota they use, and whether saving is available. */
export const GET = route(async (req) => {
  const { user } = await requireApiUser();
  const sp = new URL(req.url).searchParams;
  // ?summary=1: only whether saving is available and the quota (the studio asks this once)
  if (sp.get("summary") === "1") return json({ enabled: savedExportsEnabled(), usage: await usage(user.id) }, { headers: { "Cache-Control": "no-store" } });
  const f = filterSchema.safeParse({ project: sp.get("project") ?? undefined, ext: sp.get("ext") ?? undefined });
  const filter = f.success ? { projectId: f.data.project, ext: f.data.ext } : {};
  const [files, u] = await Promise.all([listSaved(user.id, filter), usage(user.id)]);
  return json({ enabled: savedExportsEnabled(), files, usage: u }, { headers: { "Cache-Control": "no-store" } });
});
