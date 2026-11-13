import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, route } from "@/lib/server/http";
import { downloadUrl } from "@/lib/server/saved-exports";

type Ctx = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";

/** A link valid for five minutes that downloads the saved file straight from storage. */
export const GET = route<Ctx>(async (_req, ctx) => {
  const { user } = await requireApiUser();
  const { id } = await ctx.params;
  if (!z.uuid().safeParse(id).success) throw new HttpError(404, "File not found.");
  return json({ url: await downloadUrl(user.id, id) }, { headers: { "Cache-Control": "private, no-store" } });
});
