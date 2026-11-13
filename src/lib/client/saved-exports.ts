"use client";

import { ApiError } from "./api";
import type { SavedExportDto, SavedExportKind } from "../saved-exports";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Error from the save API; `quotaFull` when the user's 1 GB of saved files is used up. */
export class SaveError extends ApiError {
  constructor(status: number, message: string, readonly quotaFull = false) { super(status, message); }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", body: JSON.stringify(body), credentials: "same-origin", headers: { "Content-Type": "application/json" } });
  } catch { throw new SaveError(0, "Can't reach the server. Check your connection and try again."); }
  if (!res.ok) {
    let message = `Request failed (${res.status}).`, quota = false;
    try {
      const b = (await res.json()) as { error?: { message?: string; fields?: Record<string, string> } };
      message = b.error?.message ?? message; quota = b.error?.fields?.quota === "full";
    } catch { /* not JSON */ }
    throw new SaveError(res.status, message, quota);
  }
  return (await res.json()) as T;
}

async function put(url: string, body: Uint8Array, headers: Record<string, string>): Promise<void> {
  let last = "";
  for (let i = 0; i < 4; i++) {
    if (i) await wait(800 * 2 ** (i - 1));
    try {
      const res = await fetch(url, { method: "PUT", body: body as BodyInit, headers, credentials: "omit" });
      if (res.ok) return;
      last = `storage answered ${res.status}`;
      if (res.status === 403 || res.status === 400) break;
    } catch { last = "network error"; }
  }
  throw new SaveError(0, `The file could not be uploaded (${last}). Nothing was saved; try again.`);
}

interface Start { id: string; mode: "single" | "multipart"; url?: string; headers?: Record<string, string>; parts?: { n: number; url: string; start: number; end: number }[] }

export interface SaveInput { name: string; data: BlobPart | Uint8Array; kind: SavedExportKind; formats: string[]; projectId?: string | null; note?: string }

/**
 * Keep a generated export in the user's saved files: the bytes go straight to object storage
 * (in parts for large files), and the server checks size and SHA-256 before it lists the file.
 */
export async function saveExport(f: SaveInput): Promise<SavedExportDto> {
  const bytes = f.data instanceof Uint8Array ? f.data : new Uint8Array(await new Blob([f.data]).arrayBuffer());
  const start = await post<Start>("/api/saved-exports/upload", {
    fileName: f.name, kind: f.kind, formats: f.formats, size: bytes.byteLength, sha256: await sha256Hex(bytes),
    projectId: f.projectId ?? null, ...(f.note ? { note: f.note.slice(0, 300) } : {}),
  });
  if (start.mode === "single") await put(start.url!, bytes, start.headers ?? {});
  else {
    const queue = [...(start.parts ?? [])];
    const worker = async () => { for (let p = queue.shift(); p; p = queue.shift()) await put(p.url, bytes.subarray(p.start, p.end), {}); };
    await Promise.all(Array.from({ length: Math.min(3, queue.length) }, worker));
  }
  return (await post<{ file: SavedExportDto }>("/api/saved-exports/upload/complete", { id: start.id })).file;
}
