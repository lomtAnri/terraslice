"use client";

import { ApiError } from "./api";

/**
 * Imported files kept with a saved project: uploaded gzip-compressed next to the project, fetched
 * back when it opens. Before signing in, a draft's files wait in IndexedDB across the sign-in page.
 */

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream !== "undefined") return through(bytes, new CompressionStream("gzip"));
  const { gzipSync } = await import("fflate");
  return gzipSync(bytes, { level: 6 });
}

export async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== "undefined") return through(bytes, new DecompressionStream("gzip"));
  const { gunzipSync } = await import("fflate");
  return gunzipSync(bytes);
}

async function failure(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status}).`;
  try { message = ((await res.json()) as { error?: { message?: string } }).error?.message ?? message; } catch { /* not JSON */ }
  return new ApiError(res.status, message);
}

export async function uploadProjectFile(projectId: string, id: string, name: string, bytes: Uint8Array): Promise<void> {
  const body = await gzip(bytes);
  let res: Response;
  try {
    res = await fetch(`/api/projects/${projectId}/files/${encodeURIComponent(id)}`, {
      method: "PUT", body: body as BodyInit, credentials: "same-origin",
      headers: { "Content-Type": "application/gzip", "X-File-Name": encodeURIComponent(name), "X-File-Size": String(bytes.byteLength) },
    });
  } catch { throw new ApiError(0, "Can't reach the server. Check your connection and try again."); }
  if (!res.ok) throw await failure(res);
}

export async function downloadProjectFile(projectId: string, id: string): Promise<Uint8Array> {
  let res: Response;
  try { res = await fetch(`/api/projects/${projectId}/files/${encodeURIComponent(id)}`, { credentials: "same-origin", cache: "no-store" }); }
  catch { throw new ApiError(0, "Can't reach the server."); }
  if (!res.ok) throw await failure(res);
  return gunzip(new Uint8Array(await res.arrayBuffer()));
}

// --- the draft's files across signing in ---------------------------------------------------------

export type DraftFiles = Record<string, { name: string; bytes: Uint8Array }>;
const DB = "terraslice", STORE = "draft-files", KEY = "current";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  }));
}

export async function putDraftFiles(files: DraftFiles): Promise<void> {
  try { await run("readwrite", (s) => s.put(files, KEY)); } catch { /* storage may be blocked */ }
}

/** The draft's files, removed from storage as they are read. */
export async function takeDraftFiles(): Promise<DraftFiles | null> {
  try {
    const files = await run<DraftFiles | undefined>("readonly", (s) => s.get(KEY) as IDBRequest<DraftFiles | undefined>);
    await run("readwrite", (s) => s.delete(KEY));
    return files ?? null;
  } catch { return null; }
}

// --- unsaved work kept in this browser (projects not saved to an account yet) ---------------------

const RECOVERY = "recovery", RECOVERY_FILES = "recovery-files";

export interface Recovery<T> { at: number; draft: T }

/** Keep the current unsaved work; `files` only when the set of files changed (they can be large). */
export async function putRecovery<T>(draft: T, files?: DraftFiles): Promise<void> {
  try {
    await run("readwrite", (s) => s.put({ at: Date.now(), draft } satisfies Recovery<T>, RECOVERY));
    if (files) await run("readwrite", (s) => s.put(files, RECOVERY_FILES));
  } catch { /* storage may be blocked or full */ }
}

export async function getRecovery<T>(): Promise<{ at: number; draft: T; files: DraftFiles } | null> {
  try {
    const r = await run<Recovery<T> | undefined>("readonly", (s) => s.get(RECOVERY) as IDBRequest<Recovery<T> | undefined>);
    if (!r) return null;
    const files = (await run<DraftFiles | undefined>("readonly", (s) => s.get(RECOVERY_FILES) as IDBRequest<DraftFiles | undefined>)) ?? {};
    return { at: r.at, draft: r.draft, files };
  } catch { return null; }
}

export async function clearRecovery(): Promise<void> {
  try { await run("readwrite", (s) => s.delete(RECOVERY)); await run("readwrite", (s) => s.delete(RECOVERY_FILES)); } catch { /* ignore */ }
}
