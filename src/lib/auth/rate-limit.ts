import "server-only";
import { and, count, eq, gt, lt } from "drizzle-orm";
import { db, schema } from "../db";
import { HttpError } from "../server/http";

/** Throws 429 when `key` had at least `max` failed attempts of `kind` within the window. */
export async function assertNotLimited(kind: string, key: string, max: number, windowMinutes: number, message: string) {
  const since = new Date(Date.now() - windowMinutes * 60_000);
  const [row] = await db()
    .select({ n: count() })
    .from(schema.authAttempts)
    .where(and(eq(schema.authAttempts.kind, kind), eq(schema.authAttempts.key, key), eq(schema.authAttempts.success, false), gt(schema.authAttempts.createdAt, since)));
  if ((row?.n ?? 0) >= max) {
    const err = new HttpError(429, message);
    err.headers = { "Retry-After": String(windowMinutes * 60) };
    throw err;
  }
}

export async function recordAttempt(kind: string, keys: string[], success: boolean) {
  if (!keys.length) return;
  await db().insert(schema.authAttempts).values(keys.map((key) => ({ kind, key, success })));
  if (Math.random() < 0.02) {
    await db().delete(schema.authAttempts).where(lt(schema.authAttempts.createdAt, new Date(Date.now() - 2 * 24 * 3600_000)));
  }
}
