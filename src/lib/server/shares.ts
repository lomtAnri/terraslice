import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { MAX_LINKS_PER_PROJECT, shareSnapshotSchema, type ShareSnapshot } from "../massing/share";
import { HttpError } from "./http";

/**
 * Read-only share links. The token in the link is 32 random bytes; the database keeps only its
 * SHA-256, so a copy of the database cannot be turned into working links. A link shows its frozen
 * snapshot and nothing else, and stops working when it is revoked, expires or its project is deleted.
 */

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export interface ShareDto { id: string; title: string; hint: string; createdAt: string; expiresAt: string | null; revokedAt: string | null; views: number; lastViewedAt: string | null; scenarios: number; active: boolean }

type Row = typeof schema.shareLinks.$inferSelect;
export function shareDto(r: Row, now = new Date()): ShareDto {
  const snap = r.snapshot as { scenarios?: unknown[] };
  return {
    id: r.id, title: r.title, hint: r.hint, createdAt: r.createdAt.toISOString(), expiresAt: r.expiresAt?.toISOString() ?? null,
    revokedAt: r.revokedAt?.toISOString() ?? null, views: r.views, lastViewedAt: r.lastViewedAt?.toISOString() ?? null,
    scenarios: Array.isArray(snap.scenarios) ? snap.scenarios.length : 0,
    active: !r.revokedAt && (!r.expiresAt || r.expiresAt > now),
  };
}

export async function createShare(userId: string, projectId: string, input: { snapshot: unknown; expiresInDays: number | null }, now = new Date()): Promise<{ token: string; share: ShareDto }> {
  const snap = shareSnapshotSchema.safeParse(input.snapshot);
  if (!snap.success) throw new HttpError(400, "The shared view is not valid.");
  const L = schema.shareLinks;
  const [{ n }] = await db().select({ n: count() }).from(L).where(and(eq(L.projectId, projectId), isNull(L.revokedAt)));
  if (n >= MAX_LINKS_PER_PROJECT) throw new HttpError(409, `A project can have at most ${MAX_LINKS_PER_PROJECT} links. Revoke one first.`);
  const token = randomBytes(32).toString("base64url");
  const expiresAt = input.expiresInDays ? new Date(now.getTime() + input.expiresInDays * 86_400_000) : null;
  const [row] = await db().insert(L).values({
    tokenHash: hashToken(token), projectId, userId, hint: token.slice(-4), title: snap.data.title, snapshot: snap.data as unknown as Record<string, unknown>, expiresAt,
  }).returning();
  return { token, share: shareDto(row, now) };
}

export async function listShares(projectId: string, now = new Date()): Promise<ShareDto[]> {
  const L = schema.shareLinks;
  const rows = await db().select().from(L).where(eq(L.projectId, projectId)).orderBy(desc(L.createdAt));
  return rows.map((r) => shareDto(r, now));
}

async function ownedShare(projectId: string, id: string): Promise<Row> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "Unknown link");
  const L = schema.shareLinks;
  const [r] = await db().select().from(L).where(and(eq(L.id, id), eq(L.projectId, projectId)));
  if (!r) throw new HttpError(404, "Unknown link");
  return r;
}

export async function revokeShare(projectId: string, id: string, now = new Date()): Promise<ShareDto> {
  const r = await ownedShare(projectId, id);
  const L = schema.shareLinks;
  const [u] = await db().update(L).set({ revokedAt: r.revokedAt ?? now }).where(eq(L.id, r.id)).returning();
  return shareDto(u, now);
}

export async function deleteShare(projectId: string, id: string): Promise<void> {
  const r = await ownedShare(projectId, id);
  await db().delete(schema.shareLinks).where(eq(schema.shareLinks.id, r.id));
}

/** The snapshot behind a token, or null when the link does not exist, was revoked or has expired. Counts the view. */
export async function openShare(token: string, now = new Date()): Promise<ShareSnapshot | null> {
  if (!TOKEN.test(token)) return null;
  const L = schema.shareLinks;
  const [r] = await db().select().from(L).where(eq(L.tokenHash, hashToken(token)));
  if (!r || r.revokedAt || (r.expiresAt && r.expiresAt <= now)) return null;
  const snap = shareSnapshotSchema.safeParse(r.snapshot);
  if (!snap.success) return null;
  await db().update(L).set({ views: sql`${L.views} + 1`, lastViewedAt: now }).where(eq(L.id, r.id));
  return snap.data;
}
