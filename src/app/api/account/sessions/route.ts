import { and, count, eq, gt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { destroyOtherSessions } from "@/lib/auth/session";
import { requireApiUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";

export const GET = route(async () => {
  const { user } = await requireApiUser();
  const [row] = await db().select({ n: count() }).from(schema.sessions).where(and(eq(schema.sessions.userId, user.id), gt(schema.sessions.expiresAt, new Date())));
  return json({ active: row?.n ?? 0 });
});

/** Sign out everywhere else. */
export const DELETE = route(async () => {
  const { user, sessionId } = await requireApiUser();
  await destroyOtherSessions(user.id, sessionId);
  return json({ ok: true });
});
