import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gt, isNull, lt, sql, type SQL } from "drizzle-orm";
import { db, schema } from "../db";
import {
  extOf, SAVED_EXPORT_MAX_BYTES, SAVED_EXPORT_QUOTA_BYTES, SAVED_EXPORT_TYPES, formatBytes,
  type SaveRequest, type SavedExportDto, type SavedExportKind, type SavedExportUsage,
} from "../saved-exports";
import { partPlan, partRange } from "../storage/plan";
import { StorageError } from "../storage/s3";
import { HttpError } from "./http";
import { log } from "./log";
import { ownedProject } from "./projects";
import { deleteObjects, objectStore } from "./storage";

const UPLOAD_TTL_MS = 6 * 3600_000;
const URL_TTL_S = 3600;
const DOWNLOAD_TTL_S = 300;

/** Saved exports need object storage; without it the feature is off (Download still works). */
export const savedExportsEnabled = () => objectStore() !== null;

function unavailable(e?: unknown): HttpError {
  if (e) log.error("saved_exports.storage_failed", { error: e instanceof Error ? e.message : String(e) });
  return new HttpError(503, "File storage is not available right now. Your file was not saved; try again in a minute.");
}

/** A name safe for storage keys and download headers; the display name keeps the user's spelling. */
export function cleanName(raw: string): string {
  return raw.replace(/[\u0000-\u001f\u007f/\\]/g, "").replace(/\s+/g, " ").trim().slice(0, 200) || "export";
}
const keySafe = (name: string) => name.normalize("NFKD").replace(/[^A-Za-z0-9._()-]+/g, "_").replace(/_+/g, "_").replace(/^[._]+/, "").slice(0, 120) || "export";

/** Bytes kept plus bytes reserved by unfinished saves (so parallel saves cannot pass the quota). */
export async function usage(userId: string): Promise<SavedExportUsage> {
  const S = schema.savedExports, U = schema.exportUploads;
  const [{ used, count }] = await db().select({ used: sql<number>`coalesce(sum(${S.sizeBytes}), 0)::bigint`, count: sql<number>`count(*)::int` })
    .from(S).where(eq(S.userId, userId));
  const [{ pending }] = await db().select({ pending: sql<number>`coalesce(sum(${U.sizeBytes}), 0)::bigint` })
    .from(U).where(and(eq(U.userId, userId), gt(U.expiresAt, new Date())));
  return { used: Number(used) + Number(pending), limit: SAVED_EXPORT_QUOTA_BYTES, fileLimit: SAVED_EXPORT_MAX_BYTES, count: Number(count) };
}

export interface SaveStart {
  id: string;
  mode: "single" | "multipart";
  url?: string;
  headers?: Record<string, string>;
  parts?: { n: number; url: string; start: number; end: number }[];
}

/** Start saving an export: the browser uploads the bytes straight to the bucket with these URLs. */
export async function startSave(userId: string, req: SaveRequest): Promise<SaveStart> {
  const store = objectStore();
  if (!store) throw new HttpError(409, "Saving files is not set up on this server.");
  const fileName = cleanName(req.fileName);
  const ext = extOf(fileName);
  const mime = SAVED_EXPORT_TYPES[ext];
  if (!mime) throw new HttpError(415, `Files of this type (.${ext || "?"}) cannot be saved.`);
  if (req.size > SAVED_EXPORT_MAX_BYTES) throw new HttpError(413, `This file is ${formatBytes(req.size)}; saved files can be up to ${formatBytes(SAVED_EXPORT_MAX_BYTES)}. Download it instead.`);
  const projectId = req.projectId ? (await ownedProject(userId, req.projectId)).id : null;
  void sweepStaleSaves();
  const u = await usage(userId);
  if (u.used + req.size > u.limit) {
    throw new HttpError(413, `Your saved files would use ${formatBytes(u.used + req.size)} of ${formatBytes(u.limit)}. Delete older saved files in the Dashboard to make room.`, { quota: "full" });
  }
  const id = randomBytes(18).toString("base64url");
  const key = `users/${userId}/exports/${randomUUID()}/${keySafe(fileName)}`;
  const plan = partPlan(req.size, uploadLimits());
  let uploadId: string | null = null;
  try {
    if (plan.parts > 1) uploadId = await store.createMultipart(key, { contentType: mime, meta: { sha256: req.sha256 } });
  } catch (e) { throw unavailable(e); }
  await db().insert(schema.exportUploads).values({
    id, userId, projectId, name: fileName, fileName, kind: req.kind, formats: req.formats, ext, mime, sizeBytes: req.size,
    sha256: req.sha256, objectKey: key, uploadId, partSize: plan.partSize, parts: plan.parts, note: req.note ?? null,
    expiresAt: new Date(Date.now() + UPLOAD_TTL_MS),
  });
  if (!uploadId) {
    const headers = { "content-type": mime, "x-amz-meta-sha256": req.sha256 };
    return { id, mode: "single", headers, url: await store.presign("PUT", key, { expiresIn: URL_TTL_S, headers: { ...headers, "content-length": String(req.size) } }) };
  }
  const parts = [];
  for (let n = 1; n <= plan.parts; n++) {
    const [start, end] = partRange(req.size, plan, n);
    parts.push({ n, start, end, url: await store.presignPart(key, uploadId, n, end - start, URL_TTL_S) });
  }
  return { id, mode: "multipart", parts };
}

function uploadLimits(): { singlePutMax?: number; partSize?: number } {
  const n = (v: string | undefined) => (v && Number(v) > 0 ? Number(v) : undefined);
  return { singlePutMax: n(process.env.STORAGE_SINGLE_PUT_MAX), partSize: n(process.env.STORAGE_PART_SIZE) };
}

/** Remove what an unfinished or failed save left behind: its parts or object and its row. */
async function discard(u: typeof schema.exportUploads.$inferSelect) {
  const store = objectStore();
  if (store && u.uploadId) {
    try { await store.abortMultipart(u.objectKey, u.uploadId); } catch (e) { log.warn("saved_exports.abort_failed", { error: e instanceof Error ? e.message : String(e) }); }
  }
  await deleteObjects([u.objectKey]);
  await db().delete(schema.exportUploads).where(eq(schema.exportUploads.id, u.id));
}

/**
 * Finish a save: join the parts, then read the stored object back and compare its size and
 * SHA-256 with what the browser computed. Only a verified file becomes a saved export; anything
 * else is removed again (object and row).
 */
export async function completeSave(userId: string, uploadKey: string): Promise<SavedExportDto> {
  const store = objectStore();
  if (!store) throw new HttpError(409, "Saving files is not set up on this server.");
  const U = schema.exportUploads;
  const [u] = await db().select().from(U).where(and(eq(U.id, uploadKey), eq(U.userId, userId))).limit(1);
  if (!u) throw new HttpError(404, "This save has expired. Save the file again.");
  try {
    if (u.uploadId) {
      const parts = await store.listParts(u.objectKey, u.uploadId);
      const ok = parts.length === u.parts && parts.every((p, i) => { const [s, e] = partRange(u.sizeBytes, u, i + 1); return p.partNumber === i + 1 && p.size === e - s; });
      if (!ok) { await discard(u); throw new HttpError(409, `Only ${parts.length} of ${u.parts} parts arrived; nothing was saved. Try again.`); }
      await store.completeMultipart(u.objectKey, u.uploadId, parts);
    }
    const head = await store.head(u.objectKey);
    if (!head || head.size !== u.sizeBytes) { await discard(u); throw new HttpError(422, "The file did not arrive complete; nothing was saved. Try again."); }
    const hash = createHash("sha256");
    const reader = (await store.stream(u.objectKey)).getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) hash.update(r.value);
    if (hash.digest("hex") !== u.sha256) { await discard(u); throw new HttpError(422, "The stored file differs from the one in your browser; nothing was saved. Try again."); }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    // storage trouble: leave the row for the sweep (it removes the object and the parts later)
    throw unavailable(e);
  }
  const S = schema.savedExports;
  const [row] = await db().insert(S).values({
    userId, projectId: u.projectId, name: u.name, fileName: u.fileName, kind: u.kind, formats: u.formats, ext: u.ext, mime: u.mime,
    sizeBytes: u.sizeBytes, sha256: u.sha256, objectKey: u.objectKey, note: u.note,
  }).returning();
  await db().delete(U).where(eq(U.id, u.id));
  return (await listSaved(userId, { id: row.id }))[0];
}

export interface SavedFilter { id?: string; projectId?: string | "none"; ext?: string }

export async function listSaved(userId: string, f: SavedFilter = {}): Promise<SavedExportDto[]> {
  const S = schema.savedExports, P = schema.projects;
  const where: SQL[] = [eq(S.userId, userId)];
  if (f.id) where.push(eq(S.id, f.id));
  if (f.projectId === "none") where.push(isNull(S.projectId));
  else if (f.projectId) where.push(eq(S.projectId, f.projectId));
  if (f.ext) where.push(eq(S.ext, f.ext));
  const rows = await db().select({
    id: S.id, name: S.name, fileName: S.fileName, kind: S.kind, formats: S.formats, ext: S.ext, sizeBytes: S.sizeBytes,
    note: S.note, projectId: S.projectId, projectName: P.name, createdAt: S.createdAt,
  }).from(S).leftJoin(P, eq(P.id, S.projectId)).where(and(...where)).orderBy(desc(S.createdAt)).limit(500);
  return rows.map((r) => ({ ...r, kind: r.kind as SavedExportKind, createdAt: r.createdAt.toISOString() }));
}

async function owned(userId: string, id: string) {
  const S = schema.savedExports;
  // someone else's file answers exactly like a missing one
  const [row] = await db().select().from(S).where(and(eq(S.id, id), eq(S.userId, userId))).limit(1);
  if (!row) throw new HttpError(404, "File not found.");
  return row;
}

/** Rename, link to one of the user's projects, or unlink (projectId null). */
export async function updateSaved(userId: string, id: string, patch: { name?: string; projectId?: string | null }): Promise<SavedExportDto> {
  await owned(userId, id);
  const set: Partial<typeof schema.savedExports.$inferInsert> = { updatedAt: new Date() };
  if (patch.name !== undefined) set.name = cleanName(patch.name);
  if (patch.projectId !== undefined) set.projectId = patch.projectId === null ? null : (await ownedProject(userId, patch.projectId)).id;
  await db().update(schema.savedExports).set(set).where(and(eq(schema.savedExports.id, id), eq(schema.savedExports.userId, userId)));
  return (await listSaved(userId, { id }))[0];
}

export async function deleteSaved(userId: string, id: string): Promise<void> {
  const row = await owned(userId, id);
  const store = objectStore();
  if (store) {
    try { await store.delete(row.objectKey); }
    catch (e) { throw unavailable(e); } // keep the row: the user can try again, nothing is left unreferenced
  }
  await db().delete(schema.savedExports).where(and(eq(schema.savedExports.id, id), eq(schema.savedExports.userId, userId)));
}

/** A short-lived link that downloads the file under its name. */
export async function downloadUrl(userId: string, id: string): Promise<string> {
  const row = await owned(userId, id);
  const store = objectStore();
  if (!store) throw unavailable();
  const ascii = row.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  const disposition = `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(row.fileName)}`;
  return store.presign("GET", row.objectKey, { expiresIn: DOWNLOAD_TTL_S, query: { "response-content-disposition": disposition, "response-content-type": row.mime } });
}

/** Every object key of a user's saved exports and unfinished saves (before the account goes). */
export async function userExportKeys(userId: string): Promise<string[]> {
  const S = schema.savedExports, U = schema.exportUploads;
  const saved = await db().select({ key: S.objectKey }).from(S).where(eq(S.userId, userId));
  const ups = await db().select().from(U).where(eq(U.userId, userId));
  const store = objectStore();
  for (const u of ups) {
    if (store && u.uploadId) { try { await store.abortMultipart(u.objectKey, u.uploadId); } catch { /* the bucket's lifecycle rule also aborts them */ } }
  }
  return [...saved.map((r) => r.key), ...ups.map((u) => u.objectKey)];
}

let lastSweep = 0;
/** Unfinished saves past their time: their parts, objects and rows go. */
export async function sweepStaleSaves(force = false): Promise<number> {
  if (!force && Date.now() - lastSweep < 10 * 60_000) return 0;
  lastSweep = Date.now();
  try {
    const U = schema.exportUploads;
    const stale = await db().select().from(U).where(lt(U.expiresAt, new Date())).limit(200);
    for (const u of stale) await discard(u);
    return stale.length;
  } catch (e) {
    log.warn("saved_exports.sweep_failed", { error: e instanceof StorageError ? `${e.status} ${e.code}` : e instanceof Error ? e.message : String(e) });
    return 0;
  }
}
