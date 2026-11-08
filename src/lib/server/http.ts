import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { MissingDatabaseError } from "../db";
import { log, requestId } from "./log";

export class HttpError extends Error {
  /** extra response headers, e.g. Retry-After */
  headers?: Record<string, string>;
  constructor(public status: number, message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

export function json<T>(data: T, init?: number | ResponseInit) {
  return NextResponse.json(data, typeof init === "number" ? { status: init } : init);
}

export function errorResponse(status: number, message: string, fields?: Record<string, string>, headers?: Record<string, string>) {
  return NextResponse.json({ error: { message, ...(fields ? { fields } : {}) } }, { status, headers });
}

/** First message per field from a zod error. */
export function zodFields(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) {
    const k = i.path.length ? i.path.join(".") : "_";
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

export async function readJson<S extends z.ZodType>(req: Request, schema: S, maxChars = 2_000_000): Promise<z.infer<S>> {
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > maxChars) throw new HttpError(413, "Request body is too large.");
    body = text ? JSON.parse(text) : {};
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, "The request body is not valid JSON.");
  }
  const r = schema.safeParse(body);
  if (!r.success) {
    const fields = zodFields(r.error);
    throw new HttpError(400, Object.values(fields)[0] ?? "Invalid input.", fields);
  }
  return r.data;
}

/** Reject cross-site state-changing requests (defence in depth on top of SameSite cookies). */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw new HttpError(403, "Cross-site request blocked.");
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(403, "Cross-site request blocked.");
  }
}

/**
 * Client address for rate limiting. Behind one reverse proxy (Vercel, nginx with
 * $proxy_add_x_forwarded_for, a load balancer) the last X-Forwarded-For entry is the
 * address the proxy saw, which the client cannot forge; earlier entries can be forged.
 * Without any proxy the header is client-controlled, so always deploy behind one.
 */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  const last = fwd?.split(",").map((s) => s.trim()).filter(Boolean).pop();
  return last || req.headers.get("x-real-ip")?.trim() || "local";
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/** Wrap a route handler: consistent JSON errors, origin checks for mutations, no stack traces to clients. */
export function route<C = unknown>(fn: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") assertSameOrigin(req);
      return await fn(req, ctx);
    } catch (e) {
      if (e instanceof HttpError) return errorResponse(e.status, e.message, e.fields, e.headers);
      if (e instanceof MissingDatabaseError) return errorResponse(503, "The database is not configured on this server.");
      const id = requestId();
      log.error("api.error", { id, method: req.method, path: new URL(req.url).pathname, error: e });
      return errorResponse(500, `Something went wrong on our side. Please try again. (Reference ${id})`, undefined, { "X-Request-Id": id });
    }
  };
}
