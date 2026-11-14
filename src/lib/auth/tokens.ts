import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "../db";
import { SITE } from "../site";

/** Single-use email links. The token goes in the link; only its SHA-256 is stored. */

/** reset: choose a new password · verify: confirm the current address · email-change: confirm a new address before the account moves to it */
export type TokenKind = "reset" | "verify" | "email-change";

export const TOKEN_TTL_MS: Record<TokenKind, number> = { reset: 30 * 60_000, verify: 48 * 3600_000, "email-change": 24 * 3600_000 };

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

/** Create a token (replacing unused ones of the same kind for the user) and return the raw value. */
export async function issueToken(userId: string, kind: TokenKind, email: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const T = schema.authTokens;
  await db().delete(T).where(and(eq(T.userId, userId), eq(T.kind, kind), isNull(T.usedAt)));
  await db().insert(T).values({ id: hashToken(token), userId, kind, email, expiresAt: new Date(Date.now() + TOKEN_TTL_MS[kind]) });
  return token;
}

/**
 * Use a token once: marks it used in the same statement that checks it, so two requests with the
 * same link cannot both succeed. Returns the token row, or null when unknown, used or expired.
 */
export async function consumeToken(token: string, kind: TokenKind) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  const T = schema.authTokens;
  const [row] = await db()
    .update(T)
    .set({ usedAt: new Date() })
    .where(and(eq(T.id, hashToken(token)), eq(T.kind, kind), isNull(T.usedAt), gt(T.expiresAt, new Date())))
    .returning();
  return row ?? null;
}

/** Links point at the configured public address, never at the request's Host header. */
export const tokenUrl = (page: "/reset-password" | "/verify-email" | "/confirm-email", token: string) => `${SITE.url}${page}?token=${token}`;

/** The address a pending email change is waiting to be confirmed for, if any. */
export async function pendingEmailChange(userId: string): Promise<string | null> {
  const T = schema.authTokens;
  const [row] = await db()
    .select({ email: T.email })
    .from(T)
    .where(and(eq(T.userId, userId), eq(T.kind, "email-change"), isNull(T.usedAt), gt(T.expiresAt, new Date())))
    .limit(1);
  return row?.email ?? null;
}

/** Cancel a pending email change (the unused links stop working). */
export async function cancelEmailChange(userId: string): Promise<void> {
  const T = schema.authTokens;
  await db().delete(T).where(and(eq(T.userId, userId), eq(T.kind, "email-change"), isNull(T.usedAt)));
}
