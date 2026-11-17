import { z } from "zod";
import { requireApiUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { ownedProject } from "@/lib/server/projects";
import { createShare, listShares } from "@/lib/server/shares";
import { SHARE_EXPIRY_DAYS } from "@/lib/massing/share";

type Ctx = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

/** The project's share links (never their tokens). */
export const GET = route<Ctx>(async (_req, ctx) => {
  const { user } = await requireApiUser();
  const p = await ownedProject(user.id, (await ctx.params).id);
  return json({ shares: await listShares(p.id) }, { headers: { "Cache-Control": "no-store" } });
});

const createSchema = z.object({
  snapshot: z.unknown(),
  expiresInDays: z.union([z.literal(SHARE_EXPIRY_DAYS[0]), z.literal(SHARE_EXPIRY_DAYS[1]), z.literal(SHARE_EXPIRY_DAYS[2]), z.literal(SHARE_EXPIRY_DAYS[3])]).nullable(),
});

/** A new read-only link; the token is returned once, here, and only its hash is kept. */
export const POST = route<Ctx>(async (req, ctx) => {
  const { user } = await requireApiUser();
  const p = await ownedProject(user.id, (await ctx.params).id);
  const body = await readJson(req, createSchema, 4_000_000);
  const { token, share } = await createShare(user.id, p.id, body);
  const origin = new URL(req.url).origin;
  return json({ share, url: `${origin}/share/${token}` }, { status: 201, headers: { "Cache-Control": "no-store" } });
});
