import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, readJson, route } from "@/lib/server/http";
import { FILE_ID, startUpload } from "@/lib/server/project-files";
import { ownedProject } from "@/lib/server/projects";

type Ctx = { params: Promise<{ id: string; fileId: string }> };

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  name: z.string().max(1000),
  size: z.number().int().min(0),
  stored: z.number().int().min(18),
  sha256: z.string().regex(/^[0-9a-f]{64}$/, "Invalid checksum."),
});

/**
 * Start a direct upload of a project file to object storage. Answers with presigned URLs for the
 * browser (one PUT, or one per part for large files, resuming parts already sent), or
 * `{ mode: "database" }` when object storage is not configured.
 */
export const POST = route<Ctx>(async (req, ctx) => {
  const { user } = await requireApiUser();
  const { id, fileId } = await ctx.params;
  const p = await ownedProject(user.id, id);
  if (!FILE_ID.test(fileId)) throw new HttpError(404, "File not found.");
  const body = await readJson(req, bodySchema, 4000);
  return json(await startUpload(user.id, p.id, fileId, body), { headers: { "Cache-Control": "no-store" } });
});
