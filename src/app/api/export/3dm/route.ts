import { gunzipSync, gzipSync } from "node:zlib";
import { clientIp, HttpError, route } from "@/lib/server/http";
import { throttle } from "@/lib/server/throttle";
import { decodePayload, PayloadError } from "@/lib/export/rhino-payload";
import { writeSite3dm } from "@/lib/export/rhino-write";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The site model as a Rhino .3dm file, written with McNeel's rhino3dm (MIT). Its WebAssembly
 * build needs eval, which the site's Content Security Policy forbids in the browser, so the
 * studio sends the geometry here (gzipped, see lib/export/rhino-payload.ts) and gets the file
 * back gzipped. Nothing is stored.
 */

/** Serverless platforms cap request and response bodies at about 4.5 MB. */
const MAX_BODY = 4_400_000;
const MAX_RESPONSE = 4_300_000;
const MAX_UNZIPPED = 40_000_000;

let rhino: Promise<unknown> | null = null;
async function module3dm(): Promise<unknown> {
  rhino ??= import("rhino3dm").then((m) => m.default()).catch((e) => { rhino = null; throw e; });
  return rhino;
}

export const POST = route(async (req) => {
  throttle("rhino", clientIp(req));
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > MAX_BODY) throw new HttpError(413, "The model is too detailed to send in one piece.");
  const body = new Uint8Array(await req.arrayBuffer());
  if (body.length > MAX_BODY) throw new HttpError(413, "The model is too detailed to send in one piece.");
  let raw: Uint8Array;
  try {
    raw = gunzipSync(body, { maxOutputLength: MAX_UNZIPPED });
  } catch {
    throw new HttpError(400, "The model data could not be read.");
  }
  let file: Uint8Array;
  try {
    file = writeSite3dm(await module3dm(), decodePayload(raw));
  } catch (e) {
    if (e instanceof PayloadError) throw new HttpError(e.message.includes("too detailed") ? 413 : 400, e.message);
    throw new HttpError(500, "The Rhino file could not be written.");
  }
  const gz = gzipSync(file, { level: 6 });
  if (gz.length > MAX_RESPONSE) throw new HttpError(413, "The Rhino file would be too large to send back in one piece.");
  return new Response(new Uint8Array(gz) as BodyInit, {
    headers: { "Content-Type": "application/gzip", "Cache-Control": "no-store", "X-Uncompressed-Length": String(file.length) },
  });
});
