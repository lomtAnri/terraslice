import "server-only";
import { randomUUID } from "node:crypto";
import { ObjectStore, StorageError, type S3Config } from "../storage/s3";
import { log } from "./log";

/**
 * Object storage for project files (Cloudflare R2, S3-compatible). On when R2_BUCKET and the
 * access keys are set; otherwise files stay in the database as before (local use, tests).
 *
 *   R2_ACCOUNT_ID         Cloudflare account id (builds the endpoint), or
 *   R2_ENDPOINT           a full S3 endpoint instead (another S3-compatible store, local tests)
 *   R2_BUCKET             bucket name
 *   R2_ACCESS_KEY_ID      R2 API token: access key id
 *   R2_SECRET_ACCESS_KEY  R2 API token: secret access key
 */
export function storageConfig(): S3Config | null {
  const bucket = process.env.R2_BUCKET?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const account = process.env.R2_ACCOUNT_ID?.trim();
  const endpoint = process.env.R2_ENDPOINT?.trim() || (account ? `https://${account}.r2.cloudflarestorage.com` : "");
  if (!bucket || !accessKeyId || !secretAccessKey || !endpoint) return null;
  return { endpoint, bucket, accessKeyId, secretAccessKey, region: process.env.R2_REGION?.trim() || "auto" };
}

const g = globalThis as unknown as { __tsStore?: { key: string; store: ObjectStore } };

/** The bucket client, or null when object storage is not configured. */
export function objectStore(): ObjectStore | null {
  const cfg = storageConfig();
  if (!cfg) return null;
  const key = `${cfg.endpoint}|${cfg.bucket}|${cfg.accessKeyId}`;
  if (g.__tsStore?.key !== key) g.__tsStore = { key, store: new ObjectStore(cfg) };
  return g.__tsStore.store;
}

export type StorageDriver = "r2" | "database";
export const storageDriver = (): StorageDriver => (storageConfig() ? "r2" : "database");

/** A fresh key for a project file's bytes; every upload gets its own, so a replaced file never mixes versions. */
export function projectFileKey(projectId: string, fileId: string): string {
  return `projects/${projectId}/files/${fileId}/${randomUUID()}.gz`;
}

/** Remove objects that are no longer referenced. Best effort: failures are logged, never thrown. */
export async function deleteObjects(keys: (string | null | undefined)[]): Promise<void> {
  const store = objectStore();
  const list = [...new Set(keys.filter((k): k is string => !!k))];
  if (!store || !list.length) return;
  for (const key of list) {
    try { await store.delete(key); }
    catch (e) { log.warn("storage.delete_failed", { key, error: e instanceof Error ? e.message : String(e) }); }
  }
}

/** For the health check: is the bucket reachable with these keys? Never returns secrets. */
export async function storageHealth(): Promise<{ driver: StorageDriver; status: "ok" | "unreachable" | "off" }> {
  const store = objectStore();
  if (!store) return { driver: "database", status: "off" };
  try { await store.headBucket(); return { driver: "r2", status: "ok" }; }
  catch (e) {
    log.warn("storage.health_failed", { error: e instanceof StorageError ? `${e.status} ${e.code}` : e instanceof Error ? e.message : String(e) });
    return { driver: "r2", status: "unreachable" };
  }
}
