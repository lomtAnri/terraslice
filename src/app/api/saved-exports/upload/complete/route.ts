import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { completeSave } from "@/lib/server/saved-exports";

export const dynamic = "force-dynamic";
// reading a 100 MB file back for its SHA-256 takes a few seconds
export const maxDuration = 60;

const bodySchema = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/) });

/** Finish a save: the server checks size and SHA-256 of what arrived before it lists the file. */
export const POST = route(async (req) => {
  const { user } = await requireApiUser();
  const body = await readJson(req, bodySchema, 500);
  return json({ file: await completeSave(user.id, body.id) }, 201);
});
