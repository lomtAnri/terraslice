import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, readJson, route } from "@/lib/server/http";
import { completeUpload, FILE_ID } from "@/lib/server/project-files";
import { ownedProject } from "@/lib/server/projects";

type Ctx = { params: Promise<{ id: string; fileId: string }> };

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/) });

/** Finish a direct upload: the server checks the object in the bucket before the project uses it. */
export const POST = route<Ctx>(async (req, ctx) => {
  const { user } = await requireApiUser();
  const { id, fileId } = await ctx.params;
  const p = await ownedProject(user.id, id);
  if (!FILE_ID.test(fileId)) throw new HttpError(404, "File not found.");
  const body = await readJson(req, bodySchema, 1000);
  return json({ ok: true, ...(await completeUpload(user.id, p.id, fileId, body.id)) }, 201);
});
