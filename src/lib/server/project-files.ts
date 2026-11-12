import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, lt, ne, sql } from "drizzle-orm";
import { db, schema } from "../db";
import { MAX_PROJECT_FILE_BYTES, MAX_PROJECT_FILES, MAX_STORED_FILE_BYTES } from "../settings";
import { partPlan, partRange, SHA256_HEX } from "../storage/plan";
import { StorageError } from "../storage/s3";
import { HttpError } from "./http";
import { log } from "./log";
import { deleteObjects, objectStore, projectFileKey } from "./storage";

/** Largest file before compression that a project keeps (the compressed size is checked separately). */
export const MAX_FILE_SIZE = 1024 * 1024 * 1024;
/** How long a started upload may take before it is cleaned up. */
const UPLOAD_TTL_MS = 6 * 3600_000;
/** Presigned URLs stay valid this long (each part is retried with fresh URLs when they expire). */
const URL_TTL_S = 3600;
/** Download links are short-lived: the app fetches them at once. */
const DOWNLOAD_TTL_S = 300;

/** Size thresholds; overridable (STORAGE_SINGLE_PUT_MAX, STORAGE_PART_SIZE in bytes) to test multipart with small files. */
function uploadLimits(): { singlePutMax?: number; partSize?: number } {
  const n = (v: string | undefined) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : undefined);
  return { singlePutMax: n(process.env.STORAGE_SINGLE_PUT_MAX), partSize: n(process.env.STORAGE_PART_SIZE) };
}

export const FILE_ID = /^[A-Za-z0-9_-]{1,40}$/;

export function cleanFileName(raw: string | null | undefined): string {
  // control characters and path separators never reach storage or headers
  return (raw ?? "").replace(/[\u0000-\u001f\u007f/\\]/g, "").trim().slice(0, 255) || "file";
}

/** Count and total-size limits of a project, leaving out the file being replaced. */
export async function assertRoom(projectId: string, fileId: string, stored: number): Promise<void> {
  if (stored > MAX_STORED_FILE_BYTES) throw new HttpError(413, `This file is too large to keep with the project (up to ${MAX_STORED_FILE_BYTES / 1024 / 1024} MB compressed).`);
  const F = schema.projectFiles;
  const [{ n, total }] = await db()
    .select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${F.stored}), 0)::bigint` })
    .from(F).where(and(eq(F.projectId, projectId), ne(F.id, fileId)));
  if (Number(n) >= MAX_PROJECT_FILES) throw new HttpError(403, `A project can keep up to ${MAX_PROJECT_FILES} files.`);
  if (Number(total) + stored > MAX_PROJECT_FILE_BYTES) throw new HttpError(403, `A project can keep up to ${MAX_PROJECT_FILE_BYTES / 1024 / 1024} MB of files (compressed).`);
}

export interface UploadStart {
  mode: "database" | "single" | "multipart";
  id?: string;
  /** single PUT */
  url?: string;
  headers?: Record<string, string>;
  /** multipart: one URL per part still to send */
  partSize?: number;
  parts?: { n: number; url: string; start: number; end: number }[];
  /** parts already in the bucket from an earlier, interrupted attempt */
  done?: number[];
}

export interface UploadRequest { name: string; size: number; stored: number; sha256: string }

/**
 * Start (or resume) a direct upload to the bucket. The browser sends the compressed bytes itself;
 * nothing larger than this JSON passes through the server.
 */
export async function startUpload(userId: string, projectId: string, fileId: string, req: UploadRequest): Promise<UploadStart> {
  const store = objectStore();
  if (!store) return { mode: "database" };
  if (!SHA256_HEX.test(req.sha256)) throw new HttpError(400, "Invalid checksum.");
  if (!Number.isInteger(req.stored) || req.stored < 18) throw new HttpError(400, "Send the file gzip-compressed.");
  if (!Number.isInteger(req.size) || req.size < 0 || req.size > MAX_FILE_SIZE) throw new HttpError(413, "This file is too large.");
  await assertRoom(projectId, fileId, req.stored);
  void sweepStaleUploads();

  const U = schema.fileUploads;
  const plan = partPlan(req.stored, uploadLimits());
  // the same bytes again (a retry, a reload): carry on with the parts already sent
  const [prev] = await db().select().from(U)
    .where(and(eq(U.projectId, projectId), eq(U.fileId, fileId), eq(U.sha256, req.sha256), eq(U.stored, req.stored)))
    .limit(1);
  if (prev && prev.uploadId && prev.expiresAt.getTime() > Date.now() + 10 * 60_000) {
    let done: number[] | null = null;
    try {
      done = (await store.listParts(prev.objectKey, prev.uploadId))
        .filter((p) => { const [s, e] = partRange(prev.stored, prev, p.partNumber); return p.size === e - s; })
        .map((p) => p.partNumber);
    } catch (e) {
      // the bucket no longer knows this upload: start a new one below
      if (!(e instanceof StorageError && e.status === 404)) throw storageFailure(e);
    }
    if (done) {
      const partsOut = await partUrls(prev.objectKey, prev.uploadId, prev.stored, prev, done);
      return { mode: "multipart", id: prev.id, partSize: prev.partSize, parts: partsOut, done };
    }
    await db().delete(U).where(eq(U.id, prev.id));
  }

  const key = projectFileKey(projectId, fileId);
  const id = randomBytes(18).toString("base64url");
  const name = cleanFileName(req.name);
  const meta = { sha256: req.sha256 };
  let uploadId: string | null = null;
  try {
    if (plan.parts > 1) uploadId = await store.createMultipart(key, { contentType: "application/gzip", meta });
  } catch (e) { throw storageFailure(e); }
  await db().insert(U).values({
    id, projectId, userId, fileId, name, size: req.size, stored: req.stored, sha256: req.sha256,
    objectKey: key, uploadId, partSize: plan.partSize, parts: plan.parts, expiresAt: new Date(Date.now() + UPLOAD_TTL_MS),
  });
  if (!uploadId) {
    const headers = { "content-type": "application/gzip", "x-amz-meta-sha256": req.sha256 };
    const url = await store.presign("PUT", key, { expiresIn: URL_TTL_S, headers: { ...headers, "content-length": String(req.stored) } });
    return { mode: "single", id, url, headers };
  }
  return { mode: "multipart", id, partSize: plan.partSize, parts: await partUrls(key, uploadId, req.stored, plan, []), done: [] };
}

async function partUrls(key: string, uploadId: string, stored: number, plan: { partSize: number; parts: number }, done: number[]) {
  const store = objectStore()!;
  const out: { n: number; url: string; start: number; end: number }[] = [];
  for (let n = 1; n <= plan.parts; n++) {
    if (done.includes(n)) continue;
    const [start, end] = partRange(stored, plan, n);
    out.push({ n, start, end, url: await store.presignPart(key, uploadId, n, end - start, URL_TTL_S) });
  }
  return out;
}

function storageFailure(e: unknown): HttpError {
  log.error("storage.failed", { error: e instanceof Error ? e.message : String(e) });
  return new HttpError(503, "File storage is not available right now. Try again in a minute.");
}

/**
 * Finish an upload: check what arrived in the bucket (size, gzip header, every part), then make it
 * the project's file. Only a verified object ever replaces the previous version.
 */
export async function completeUpload(userId: string, projectId: string, fileId: string, uploadKey: string): Promise<{ stored: number }> {
  const store = objectStore();
  if (!store) throw new HttpError(409, "File storage is not configured.");
  const U = schema.fileUploads;
  const [u] = await db().select().from(U)
    .where(and(eq(U.id, uploadKey), eq(U.projectId, projectId), eq(U.fileId, fileId), eq(U.userId, userId))).limit(1);
  if (!u) throw new HttpError(404, "This upload has expired. Save the project again to send the file.");

  try {
    if (u.uploadId) {
      const parts = await store.listParts(u.objectKey, u.uploadId);
      const ok = parts.length === u.parts && parts.every((p, i) => {
        const [s, e] = partRange(u.stored, u, i + 1);
        return p.partNumber === i + 1 && p.size === e - s;
      });
      if (!ok) throw new HttpError(409, `Only ${parts.length} of ${u.parts} parts of the file arrived. Save again to send the rest.`);
      await store.completeMultipart(u.objectKey, u.uploadId, parts);
    }
    const head = await store.head(u.objectKey);
    if (!head) throw new HttpError(409, "The file did not arrive in storage. Save again to retry.");
    if (head.size !== u.stored) {
      await deleteObjects([u.objectKey]);
      await db().delete(U).where(eq(U.id, u.id));
      throw new HttpError(422, "The stored file has the wrong size, so it was discarded. Save again to retry.");
    }
    const magic = await store.get(u.objectKey, [0, 2]);
    if (magic[0] !== 0x1f || magic[1] !== 0x8b) {
      await deleteObjects([u.objectKey]);
      await db().delete(U).where(eq(U.id, u.id));
      throw new HttpError(422, "The stored file is not gzip-compressed, so it was discarded.");
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw storageFailure(e);
  }

  // limits again: other files may have been added while this one was uploading
  await assertRoom(projectId, fileId, u.stored);
  const F = schema.projectFiles;
  const [old] = await db().select({ storage: F.storage, objectKey: F.objectKey }).from(F)
    .where(and(eq(F.projectId, projectId), eq(F.id, fileId))).limit(1);
  const row = { name: u.name, size: u.size, stored: u.stored, data: null, storage: "r2" as const, objectKey: u.objectKey, sha256: u.sha256, createdAt: new Date() };
  await db().insert(F).values({ projectId, id: fileId, ...row })
    .onConflictDoUpdate({ target: [F.projectId, F.id], set: row });
  await db().delete(U).where(eq(U.id, u.id));
  // the replaced version (a different object) is no longer referenced by anything
  if (old?.objectKey && old.objectKey !== u.objectKey) await deleteObjects([old.objectKey]);
  return { stored: u.stored };
}

/** A short-lived link to a stored file, or its bytes when it lives in the database. */
export async function readFile(projectId: string, fileId: string, opts: { preferDatabase?: boolean } = {}):
  Promise<{ kind: "link"; url: string; sha256: string | null; stored: number; name: string } | { kind: "bytes"; data: Uint8Array; name: string; sha256: string | null }> {
  const F = schema.projectFiles;
  const [f] = await db().select().from(F).where(and(eq(F.projectId, projectId), eq(F.id, fileId))).limit(1);
  if (!f) throw new HttpError(404, "File not found.");
  const store = objectStore();
  if (f.storage === "r2" && f.objectKey && store && !(opts.preferDatabase && f.data)) {
    const url = await store.presign("GET", f.objectKey, { expiresIn: DOWNLOAD_TTL_S });
    return { kind: "link", url, sha256: f.sha256, stored: f.stored, name: f.name };
  }
  if (f.data) return { kind: "bytes", data: f.data, name: f.name, sha256: f.sha256 };
  throw new HttpError(503, "File storage is not available right now. Try again in a minute.");
}

/** Copy every file of a project to another (duplicate): object copies stay inside the bucket. */
export async function copyProjectFiles(fromProject: string, toProject: string): Promise<void> {
  const F = schema.projectFiles;
  const files = await db().select().from(F).where(eq(F.projectId, fromProject));
  const store = objectStore();
  for (const f of files) {
    let objectKey = f.objectKey, storage = f.storage;
    if (f.storage === "r2" && f.objectKey) {
      if (store) {
        objectKey = projectFileKey(toProject, f.id);
        try { await store.copy(f.objectKey, objectKey); }
        catch (e) {
          if (!f.data) throw storageFailure(e);
          // the database still has the bytes: keep the copy there
          objectKey = null; storage = "db";
        }
      } else if (f.data) { objectKey = null; storage = "db"; }
      else throw new HttpError(503, "File storage is not available right now. Try again in a minute.");
    }
    await db().insert(F).values({ ...f, projectId: toProject, storage, objectKey, createdAt: new Date() });
  }
}

/** Object keys of a project's files and unfinished uploads (before the rows are deleted). */
export async function projectObjectKeys(projectId: string, onlyFileIds?: string[] | "all"): Promise<string[]> {
  const F = schema.projectFiles, U = schema.fileUploads;
  const files = await db().select({ id: F.id, key: F.objectKey }).from(F).where(eq(F.projectId, projectId));
  const keys = files.filter((f) => onlyFileIds === undefined || onlyFileIds === "all" || onlyFileIds.includes(f.id)).map((f) => f.key);
  if (onlyFileIds === "all") {
    const ups = await db().select({ key: U.objectKey, uploadId: U.uploadId }).from(U).where(eq(U.projectId, projectId));
    await abortUploads(ups);
    keys.push(...ups.map((u) => u.key));
  }
  return keys.filter((k): k is string => !!k);
}

async function abortUploads(ups: { key: string; uploadId: string | null }[]) {
  const store = objectStore();
  if (!store) return;
  for (const u of ups) {
    if (!u.uploadId) continue;
    try { await store.abortMultipart(u.key, u.uploadId); }
    catch (e) { log.warn("storage.abort_failed", { error: e instanceof Error ? e.message : String(e) }); }
  }
}

let lastSweep = 0;
/** Drop uploads that were started and never finished (their parts or objects included). */
export async function sweepStaleUploads(force = false): Promise<number> {
  if (!force && Date.now() - lastSweep < 10 * 60_000) return 0;
  lastSweep = Date.now();
  try {
    const U = schema.fileUploads;
    const stale = await db().select().from(U).where(lt(U.expiresAt, new Date())).limit(200);
    if (!stale.length) return 0;
    await abortUploads(stale.map((u) => ({ key: u.objectKey, uploadId: u.uploadId })));
    const F = schema.projectFiles;
    // never delete an object a file row points at
    const used = new Set((await db().select({ key: F.objectKey }).from(F)
      .where(sql`${F.objectKey} in ${stale.map((u) => u.objectKey)}`)).map((r) => r.key));
    await deleteObjects(stale.filter((u) => !u.uploadId && !used.has(u.objectKey)).map((u) => u.objectKey));
    for (const u of stale) await db().delete(U).where(eq(U.id, u.id));
    return stale.length;
  } catch (e) {
    log.warn("storage.sweep_failed", { error: e instanceof Error ? e.message : String(e) });
    return 0;
  }
}
