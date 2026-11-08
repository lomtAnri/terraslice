import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, schema } from "../db";
import type { PublicUser } from "./types";

export const SESSION_COOKIE = "ts_session";
const TTL_MS = 30 * 24 * 3600 * 1000;
const RENEW_MS = 15 * 24 * 3600 * 1000;

export type { PublicUser };

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

function cookieOptions(expires: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
    path: "/",
    expires,
  };
}

export function toPublic(u: typeof schema.users.$inferSelect): PublicUser {
  return { id: u.id, email: u.email, name: u.name, emailVerified: !!u.emailVerifiedAt, createdAt: u.createdAt.toISOString() };
}

/** Create a session and set the cookie (route handlers / server actions only). */
export async function createSession(userId: string, userAgent: string | null) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + TTL_MS);
  await db().insert(schema.sessions).values({ id: hashToken(token), userId, expiresAt, userAgent: userAgent?.slice(0, 300) ?? null });
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions(expiresAt));
}

async function lookup() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const id = hashToken(token);
  const rows = await db()
    .select({ session: schema.sessions, user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, id), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0] ? { token, ...rows[0] } : null;
}

/** Current user for this request (memoised per render). Never sets cookies. */
export const getCurrentUser = cache(async (): Promise<PublicUser | null> => {
  try {
    const s = await lookup();
    return s ? toPublic(s.user) : null;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("DATABASE_URL")) return null;
    throw e;
  }
});

/** For route handlers: the session row and user, renewing the expiry when it gets old. */
export async function getSessionForApi() {
  const s = await lookup();
  if (!s) return null;
  if (s.session.expiresAt.getTime() - Date.now() < TTL_MS - RENEW_MS) {
    const expiresAt = new Date(Date.now() + TTL_MS);
    await db().update(schema.sessions).set({ expiresAt }).where(eq(schema.sessions.id, s.session.id));
    (await cookies()).set(SESSION_COOKIE, s.token, cookieOptions(expiresAt));
  }
  return { sessionId: s.session.id, user: s.user };
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db().delete(schema.sessions).where(eq(schema.sessions.id, hashToken(token)));
  jar.delete(SESSION_COOKIE);
}

export async function destroyAllSessions(userId: string) {
  await db().delete(schema.sessions).where(eq(schema.sessions.userId, userId));
}

export async function destroyOtherSessions(userId: string, keepSessionId: string) {
  await db().delete(schema.sessions).where(and(eq(schema.sessions.userId, userId), ne(schema.sessions.id, keepSessionId)));
}

/** For pages that need a signed-in user. */
export async function requireUser(next: string): Promise<PublicUser> {
  const u = await getCurrentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}
