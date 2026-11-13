/**
 * A small S3-compatible object store client (Cloudflare R2), built on aws4fetch's SigV4 signer.
 * Pure: no environment access, so the Next.js server, scripts and tests can all use it.
 * Uploads and downloads of file contents go straight between the browser and the bucket through
 * presigned URLs; the server only signs, checks and records them.
 */
import { AwsV4Signer } from "aws4fetch";

export interface S3Config {
  /** e.g. https://<account>.r2.cloudflarestorage.com (path-style requests: endpoint/bucket/key) */
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** "auto" for R2 */
  region?: string;
}

export interface ObjectHead { size: number; etag: string; contentType: string | null; meta: Record<string, string> }
export interface PartInfo { partNumber: number; etag: string; size: number }

export class StorageError extends Error {
  constructor(message: string, readonly status = 0, readonly code = "") { super(message); }
}

/** Object keys use a safe alphabet only, so they never need escaping beyond `/`. */
const KEY = /^[A-Za-z0-9!_.*'()/-]{1,900}$/;

export function assertKey(key: string): void {
  if (!KEY.test(key) || key.startsWith("/") || key.includes("//") || key.split("/").some((s) => s === "." || s === "..")) {
    throw new StorageError(`Invalid object key: ${key}`);
  }
}

function xmlText(xml: string, tag: string): string | null {
  const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml);
  return m ? decodeXml(m[1]) : null;
}

function xmlAll(xml: string, tag: string): string[] {
  return [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "g"))].map((m) => m[1]);
}

function decodeXml(s: string): string {
  return s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export class ObjectStore {
  private readonly region: string;
  constructor(readonly config: S3Config) {
    this.region = config.region || "auto";
  }

  /** Path-style URL of an object (or of the bucket when key is empty). */
  url(key = "", query: Record<string, string> = {}): URL {
    if (key) assertKey(key);
    const u = new URL(`${this.config.endpoint.replace(/\/+$/, "")}/${this.config.bucket}${key ? `/${key}` : ""}`);
    for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
    return u;
  }

  private signer(method: string, url: URL, headers: Record<string, string>, signQuery: boolean, datetime?: string) {
    return new AwsV4Signer({
      method, url: url.toString(), headers, service: "s3", region: this.region,
      accessKeyId: this.config.accessKeyId, secretAccessKey: this.config.secretAccessKey,
      signQuery, allHeaders: signQuery, datetime,
    });
  }

  /**
   * A presigned URL. Every header passed here is signed, so the browser must send exactly these
   * values; content-length is sent by the browser itself and pins the upload to that size.
   */
  async presign(method: "GET" | "PUT" | "HEAD", key: string, opts: { expiresIn?: number; headers?: Record<string, string>; query?: Record<string, string>; datetime?: string } = {}): Promise<string> {
    const expires = Math.max(1, Math.min(7 * 86_400, Math.round(opts.expiresIn ?? 900)));
    const url = this.url(key, { ...opts.query, "X-Amz-Expires": String(expires) });
    const signed = await this.signer(method, url, opts.headers ?? {}, true, opts.datetime).sign();
    return signed.url.toString();
  }

  /** A signed server-to-bucket request. */
  private async request(method: string, key: string, init: { query?: Record<string, string>; headers?: Record<string, string>; body?: Uint8Array | string; ok?: number[] } = {}): Promise<Response> {
    const url = this.url(key, init.query);
    const headers: Record<string, string> = { ...init.headers };
    const body = init.body;
    if (body !== undefined) headers["x-amz-content-sha256"] = await sha256Hex(typeof body === "string" ? new TextEncoder().encode(body) : body);
    const signed = await this.signer(method, url, headers, false).sign();
    let res: Response;
    try {
      res = await fetch(signed.url, { method, headers: signed.headers, body: body as BodyInit | undefined, cache: "no-store" });
    } catch (e) {
      throw new StorageError(`Storage unreachable: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (!(init.ok ?? [200, 204, 206]).includes(res.status) && !res.ok) {
      const text = await res.text().catch(() => "");
      throw new StorageError(`Storage ${method} failed (${res.status}) ${xmlText(text, "Code") ?? ""}`.trim(), res.status, xmlText(text, "Code") ?? "");
    }
    return res;
  }

  async headBucket(): Promise<void> {
    const res = await this.request("HEAD", "", { ok: [200] });
    await res.body?.cancel();
  }

  async head(key: string): Promise<ObjectHead | null> {
    const url = this.url(key);
    const signed = await this.signer("HEAD", url, {}, false).sign();
    let res: Response;
    try { res = await fetch(signed.url, { method: "HEAD", headers: signed.headers, cache: "no-store" }); }
    catch (e) { throw new StorageError(`Storage unreachable: ${e instanceof Error ? e.message : String(e)}`); }
    if (res.status === 404) return null;
    if (!res.ok) throw new StorageError(`Storage HEAD failed (${res.status})`, res.status);
    const meta: Record<string, string> = {};
    res.headers.forEach((v, k) => { if (k.startsWith("x-amz-meta-")) meta[k.slice(11)] = v; });
    return { size: Number(res.headers.get("content-length") ?? -1), etag: (res.headers.get("etag") ?? "").replace(/"/g, ""), contentType: res.headers.get("content-type"), meta };
  }

  async get(key: string, range?: [number, number]): Promise<Uint8Array> {
    const res = await this.request("GET", key, { headers: range ? { range: `bytes=${range[0]}-${range[1]}` } : {} });
    return new Uint8Array(await res.arrayBuffer());
  }

  /** The object's bytes as a stream (to hash large objects without holding them in memory). */
  async stream(key: string): Promise<ReadableStream<Uint8Array>> {
    const res = await this.request("GET", key);
    if (!res.body) throw new StorageError("Storage returned no body");
    return res.body;
  }

  async put(key: string, body: Uint8Array, opts: { contentType?: string; meta?: Record<string, string> } = {}): Promise<void> {
    const headers: Record<string, string> = { "content-type": opts.contentType ?? "application/octet-stream" };
    for (const [k, v] of Object.entries(opts.meta ?? {})) headers[`x-amz-meta-${k}`] = v;
    const res = await this.request("PUT", key, { headers, body });
    await res.body?.cancel();
  }

  /** Server-side copy inside the bucket (no bytes pass through the server). */
  async copy(from: string, to: string): Promise<void> {
    assertKey(from);
    const res = await this.request("PUT", to, { headers: { "x-amz-copy-source": `/${this.config.bucket}/${from}` } });
    const text = await res.text();
    if (/<Error>/.test(text)) throw new StorageError(`Storage copy failed: ${xmlText(text, "Code") ?? "unknown"}`);
  }

  async delete(key: string): Promise<void> {
    const res = await this.request("DELETE", key, { ok: [200, 204, 404] });
    await res.body?.cancel();
  }

  async createMultipart(key: string, opts: { contentType?: string; meta?: Record<string, string> } = {}): Promise<string> {
    const headers: Record<string, string> = { "content-type": opts.contentType ?? "application/octet-stream" };
    for (const [k, v] of Object.entries(opts.meta ?? {})) headers[`x-amz-meta-${k}`] = v;
    const res = await this.request("POST", key, { query: { uploads: "" }, headers });
    const id = xmlText(await res.text(), "UploadId");
    if (!id) throw new StorageError("Storage did not start the multipart upload");
    return id;
  }

  async presignPart(key: string, uploadId: string, partNumber: number, size: number, expiresIn = 3600): Promise<string> {
    return this.presign("PUT", key, { expiresIn, headers: { "content-length": String(size) }, query: { partNumber: String(partNumber), uploadId } });
  }

  async listParts(key: string, uploadId: string): Promise<PartInfo[]> {
    const parts: PartInfo[] = [];
    let marker = "";
    for (let guard = 0; guard < 20; guard++) {
      const query: Record<string, string> = { uploadId, "max-parts": "1000" };
      if (marker) query["part-number-marker"] = marker;
      const xml = await (await this.request("GET", key, { query })).text();
      for (const p of xmlAll(xml, "Part")) {
        parts.push({ partNumber: Number(xmlText(p, "PartNumber")), etag: (xmlText(p, "ETag") ?? "").replace(/"/g, ""), size: Number(xmlText(p, "Size")) });
      }
      if (xmlText(xml, "IsTruncated") !== "true") break;
      marker = xmlText(xml, "NextPartNumberMarker") ?? "";
      if (!marker) break;
    }
    return parts.sort((a, b) => a.partNumber - b.partNumber);
  }

  async completeMultipart(key: string, uploadId: string, parts: PartInfo[]): Promise<void> {
    const body = `<CompleteMultipartUpload>${parts.map((p) => `<Part><PartNumber>${p.partNumber}</PartNumber><ETag>"${escapeXml(p.etag)}"</ETag></Part>`).join("")}</CompleteMultipartUpload>`;
    const res = await this.request("POST", key, { query: { uploadId }, headers: { "content-type": "application/xml" }, body });
    const text = await res.text();
    if (/<Error>/.test(text)) throw new StorageError(`Storage could not join the parts: ${xmlText(text, "Code") ?? "unknown"}`);
  }

  async abortMultipart(key: string, uploadId: string): Promise<void> {
    const res = await this.request("DELETE", key, { query: { uploadId }, ok: [200, 204, 404] });
    await res.body?.cancel();
  }

  /** Bucket CORS rules (S3 PutBucketCors), needed for browser uploads and downloads. */
  async putCors(origins: string[], maxAgeSeconds = 3600): Promise<void> {
    const rule = `<CORSRule>${origins.map((o) => `<AllowedOrigin>${escapeXml(o)}</AllowedOrigin>`).join("")}<AllowedMethod>GET</AllowedMethod><AllowedMethod>PUT</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedHeader>content-type</AllowedHeader><AllowedHeader>x-amz-meta-sha256</AllowedHeader><ExposeHeader>ETag</ExposeHeader><MaxAgeSeconds>${maxAgeSeconds}</MaxAgeSeconds></CORSRule>`;
    const body = `<CORSConfiguration>${rule}</CORSConfiguration>`;
    const { createHash } = await import("node:crypto");
    const md5 = createHash("md5").update(body).digest("base64");
    const res = await this.request("PUT", "", { query: { cors: "" }, headers: { "content-type": "application/xml", "content-md5": md5 }, body });
    await res.body?.cancel();
  }
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
