import { and, desc, eq, gt } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { deviceName, publicSessionId } from "@/lib/auth/devices";
import { destroyAllSessions, destroyOtherSessions, destroySession } from "@/lib/auth/session";
import { requireApiUser } from "@/lib/server/auth";
import { json, route } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** The devices where the user is signed in, newest first; `active` is kept for older clients. */
export const GET = route(async () => {
  const { user, sessionId } = await requireApiUser();
  const S = schema.sessions;
  const rows = await db()
    .select({ id: S.id, createdAt: S.createdAt, expiresAt: S.expiresAt, userAgent: S.userAgent })
    .from(S)
    .where(and(eq(S.userId, user.id), gt(S.expiresAt, new Date())))
    .orderBy(desc(S.createdAt))
    .limit(50);
  const sessions = rows.map((r) => ({
    id: publicSessionId(r.id),
    current: r.id === sessionId,
    device: deviceName(r.userAgent),
    createdAt: r.createdAt.toISOString(),
    expiresAt: r.expiresAt.toISOString(),
  }));
  return json({ active: sessions.length, sessions }, { headers: { "Cache-Control": "no-store" } });
});

/** Sign out everywhere else, or with ?all=1 everywhere including this browser. */
export const DELETE = route(async (req) => {
  const { user, sessionId } = await requireApiUser();
  if (new URL(req.url).searchParams.get("all") === "1") {
    await destroyAllSessions(user.id);
    await destroySession();
    return json({ ok: true, signedOut: true });
  }
  await destroyOtherSessions(user.id, sessionId);
  return json({ ok: true });
});
