import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { ownedProject } from "@/lib/server/projects";
import { deleteShare, revokeShare } from "@/lib/server/shares";

type Ctx = { params: Promise<{ id: string; shareId: string }> };

export const dynamic = "force-dynamic";

/** Revoke a link: it stops working at once and stays listed. */
export const PATCH = route<Ctx>(async (req, ctx) => {
  const { user } = await requireApiUser();
  const { id, shareId } = await ctx.params;
  const p = await ownedProject(user.id, id);
  await readJson(req, z.object({ revoked: z.literal(true) }));
  return json({ share: await revokeShare(p.id, shareId) });
});

export const DELETE = route<Ctx>(async (_req, ctx) => {
  const { user } = await requireApiUser();
  const { id, shareId } = await ctx.params;
  const p = await ownedProject(user.id, id);
  await deleteShare(p.id, shareId);
  return json({ ok: true });
});
