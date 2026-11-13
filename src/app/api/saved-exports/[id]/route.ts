import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, readJson, route } from "@/lib/server/http";
import { deleteSaved, updateSaved } from "@/lib/server/saved-exports";

type Ctx = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  /** a project of the user, or null to unlink */
  projectId: z.uuid().nullable().optional(),
}).refine((b) => b.name !== undefined || b.projectId !== undefined, "Nothing to change.");

async function fileId(ctx: Ctx) {
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new HttpError(404, "File not found.");
  return id;
}

/** Rename a saved file, link it to a project, or unlink it. */
export const PATCH = route<Ctx>(async (req, ctx) => {
  const { user } = await requireApiUser();
  const id = await fileId(ctx);
  const body = await readJson(req, patchSchema, 1000);
  return json({ file: await updateSaved(user.id, id, body) });
});

/** Delete a saved file: its object in storage and its record. */
export const DELETE = route<Ctx>(async (_req, ctx) => {
  const { user } = await requireApiUser();
  await deleteSaved(user.id, await fileId(ctx));
  return json({ ok: true });
});
