import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { PROVIDER_ID_RE } from "@/lib/imagery/providers";
import { requireApiUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";

export const dynamic = "force-dynamic";

const prefsSchema = z.object({ imagery: z.string().regex(PROVIDER_ID_RE).nullable() });

/** The signed-in user's own preferences (only theirs: the session decides whose row is read). */
export const GET = route(async () => {
  const { user } = await requireApiUser();
  const [row] = await db().select({ p: schema.users.preferences }).from(schema.users).where(eq(schema.users.id, user.id)).limit(1);
  return json({ imagery: row?.p?.imagery ?? null }, { headers: { "Cache-Control": "no-store" } });
});

/** Save the preferred satellite imagery; null clears it. */
export const PUT = route(async (req) => {
  const { user } = await requireApiUser();
  const body = await readJson(req, prefsSchema, 500);
  const [row] = await db().select({ p: schema.users.preferences }).from(schema.users).where(eq(schema.users.id, user.id)).limit(1);
  const next = { ...(row?.p ?? {}) };
  if (body.imagery) next.imagery = body.imagery; else delete next.imagery;
  await db().update(schema.users).set({ preferences: next }).where(eq(schema.users.id, user.id));
  return json({ imagery: next.imagery ?? null });
});
