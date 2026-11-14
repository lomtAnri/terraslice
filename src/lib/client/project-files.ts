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

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** PUT to a presigned storage URL, retried on network errors and server hiccups. */
async function putWithRetry(url: string, body: Uint8Array, headers: Record<string, string>, tries = 4): Promise<void> {
  let last = "";
  for (let i = 0; i < tries; i++) {
    if (i) await wait(800 * 2 ** (i - 1));
    try {
      const res = await fetch(url, { method: "PUT", body: body as BodyInit, headers, credentials: "omit" });
      if (res.ok) return;
      last = `storage answered ${res.status}`;
      // an expired or refused signature does not get better by retrying the same URL
      if (res.status === 403 || res.status === 400) break;
    } catch { last = "network error"; }
  }
  throw new ApiError(0, `The file could not be uploaded (${last}). Save again to retry.`);
}

async function apiJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", body: JSON.stringify(body), credentials: "same-origin", headers: { "Content-Type": "application/json" } });
  } catch { throw new ApiError(0, "Can't reach the server. Check your connection and try again."); }
  if (!res.ok) throw await failure(res);
  return (await res.json()) as T;
}

interface UploadStart {
  mode: "database" | "single" | "multipart";
  id?: string;
  url?: string;
  headers?: Record<string, string>;
  parts?: { n: number; url: string; start: number; end: number }[];
}

/** Parts in flight at once for a large file. */
const PART_CONCURRENCY = 3;

/**
 * Keep an imported file with the saved project. With object storage the compressed bytes go
 * straight from the browser to the bucket (in parts for large files; parts already sent are
 * skipped when a save is retried) and the server only checks and records them; without it they
 * are sent to the server as before.
 */
export async function uploadProjectFile(projectId: string, id: string, name: string, bytes: Uint8Array): Promise<void> {
  const body = await gzip(bytes);
  const base = `/api/projects/${projectId}/files/${encodeURIComponent(id)}`;
  const start = await apiJson<UploadStart>(`${base}/upload`, { name, size: bytes.byteLength, stored: body.byteLength, sha256: await sha256Hex(body) });
  if (start.mode === "database") return uploadToServer(base, name, bytes.byteLength, body);
  if (start.mode === "single") await putWithRetry(start.url!, body, start.headers ?? {});
  else {
    const queue = [...(start.parts ?? [])];
    const worker = async () => {
      for (let p = queue.shift(); p; p = queue.shift()) await putWithRetry(p.url, body.subarray(p.start, p.end), {});
    };
    await Promise.all(Array.from({ length: Math.min(PART_CONCURRENCY, queue.length) }, worker));
  }
  await apiJson(`${base}/upload/complete`, { id: start.id });
}

async function uploadToServer(base: string, name: string, size: number, body: Uint8Array): Promise<void> {
  let res: Response;
  try {
    res = await fetch(base, {
      method: "PUT", body: body as BodyInit, credentials: "same-origin",
      headers: { "Content-Type": "application/gzip", "X-File-Name": encodeURIComponent(name), "X-File-Size": String(size) },
    });
  } catch { throw new ApiError(0, "Can't reach the server. Check your connection and try again."); }
  if (!res.ok) throw await failure(res);
}

/**
 * A file kept with the project. Stored files arrive through a short-lived link straight from the
 * bucket and are checked against their SHA-256; if the bucket cannot be reached, the copy still
 * kept in the database (files from before object storage) is used instead.
 */
export async function downloadProjectFile(projectId: string, id: string): Promise<Uint8Array> {
  const base = `/api/projects/${projectId}/files/${encodeURIComponent(id)}`;
  let res: Response;
  try { res = await fetch(base, { credentials: "same-origin", cache: "no-store" }); }
  catch { throw new ApiError(0, "Can't reach the server."); }
  if (!res.ok) throw await failure(res);
  if (!(res.headers.get("content-type") ?? "").includes("application/json")) return gunzip(new Uint8Array(await res.arrayBuffer()));
  const link = (await res.json()) as { url: string; sha256: string | null };
  try {
    let got: Response | null = null;
    for (let i = 0; i < 3 && !got?.ok; i++) {
      if (i) await wait(600 * i);
      try { got = await fetch(link.url, { credentials: "omit", cache: "no-store" }); } catch { got = null; }
    }
    if (!got?.ok) throw new Error("storage unreachable");
    const data = new Uint8Array(await got.arrayBuffer());
    if (link.sha256 && (await sha256Hex(data)) !== link.sha256) throw new Error("checksum mismatch");
    return gunzip(data);
  } catch (e) {
    // files moved from the database keep their old copy there until it is removed on purpose
    let back: Response;
    try { back = await fetch(`${base}?source=database`, { credentials: "same-origin", cache: "no-store" }); }
    catch { throw new ApiError(0, "Can't reach the file storage."); }
    if (back.ok && !(back.headers.get("content-type") ?? "").includes("application/json")) return gunzip(new Uint8Array(await back.arrayBuffer()));
    throw new ApiError(0, e instanceof Error && e.message === "checksum mismatch" ? "The file arrived damaged. Try opening the project again." : "Can't reach the file storage. Try again in a minute.");
  }
}

// --- the draft's files across signing in ---------------------------------------------------------

export type DraftFiles = Record<string, { name: string; bytes: Uint8Array }>;
// IndexedDB name kept from before the rename so stored draft files are not lost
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
