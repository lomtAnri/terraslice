import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { publicSessionId } from "@/lib/auth/devices";
import { destroySession } from "@/lib/auth/session";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, route } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";

/** End one session of the signed-in user (by the id the list shows). */
export const DELETE = route<Ctx>(async (_req, ctx) => {
  const { user, sessionId } = await requireApiUser();
  const { id } = await ctx.params;
  if (!/^[0-9a-f]{24}$/.test(id)) throw new HttpError(404, "Session not found.");
  const rows = await db().select({ id: schema.sessions.id }).from(schema.sessions).where(eq(schema.sessions.userId, user.id));
  const target = rows.find((r) => publicSessionId(r.id) === id);
  if (!target) throw new HttpError(404, "Session not found.");
  if (target.id === sessionId) {
    await destroySession();
    return json({ ok: true, signedOut: true });
  }
  await db().delete(schema.sessions).where(eq(schema.sessions.id, target.id));
  return json({ ok: true });
});
