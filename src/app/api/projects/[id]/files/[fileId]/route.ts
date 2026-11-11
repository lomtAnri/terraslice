import { and, eq, ne, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, route } from "@/lib/server/http";
import { ownedProject } from "@/lib/server/projects";
import { MAX_PROJECT_FILE_BYTES, MAX_PROJECT_FILES, MAX_STORED_FILE_BYTES } from "@/lib/settings";

type Ctx = { params: Promise<{ id: string; fileId: string }> };

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const FILE_ID = /^[A-Za-z0-9_-]{1,40}$/;

async function target(ctx: Ctx) {
  const { user } = await requireApiUser();
  const { id, fileId } = await ctx.params;
  const p = await ownedProject(user.id, id);
  if (!FILE_ID.test(fileId)) throw new HttpError(404, "File not found.");
  return { p, fileId };
}

/** An imported file of the project, gzip-compressed as it was uploaded. */
export const GET = route<Ctx>(async (_req, ctx) => {
  const { p, fileId } = await target(ctx);
  const F = schema.projectFiles;
  const [f] = await db().select().from(F).where(and(eq(F.projectId, p.id), eq(F.id, fileId))).limit(1);
  if (!f) throw new HttpError(404, "File not found.");
  return new Response(f.data as BodyInit, {
    headers: { "Content-Type": "application/gzip", "Content-Length": String(f.data.byteLength), "Cache-Control": "private, no-store", "X-File-Name": encodeURIComponent(f.name) },
  });
});

/** Store (or replace) an imported file: the body is the file gzip-compressed; X-File-Name and X-File-Size describe it. */
export const PUT = route<Ctx>(async (req, ctx) => {
  const { p, fileId } = await target(ctx);
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_STORED_FILE_BYTES) throw new HttpError(413, "This file is too large to keep with the project.");
  const data = new Uint8Array(await req.arrayBuffer());
  if (data.byteLength > MAX_STORED_FILE_BYTES) throw new HttpError(413, "This file is too large to keep with the project.");
  if (data.byteLength < 18 || data[0] !== 0x1f || data[1] !== 0x8b) throw new HttpError(400, "Send the file gzip-compressed.");
  let name = "file";
  try { name = decodeURIComponent(req.headers.get("x-file-name") ?? "").trim().slice(0, 255) || "file"; } catch { /* keep the default */ }
  const size = Math.max(0, Math.min(2 ** 31 - 1, Math.round(Number(req.headers.get("x-file-size")) || 0)));
  const F = schema.projectFiles;
  const [{ n, total }] = await db()
    .select({ n: sql<number>`count(*)::int`, total: sql<number>`coalesce(sum(${F.stored}), 0)::bigint` })
    .from(F).where(and(eq(F.projectId, p.id), ne(F.id, fileId)));
  if (Number(n) >= MAX_PROJECT_FILES) throw new HttpError(403, `A project can keep up to ${MAX_PROJECT_FILES} files.`);
  if (Number(total) + data.byteLength > MAX_PROJECT_FILE_BYTES) throw new HttpError(403, `A project can keep up to ${MAX_PROJECT_FILE_BYTES / 1024 / 1024} MB of files (compressed).`);
  await db().insert(F).values({ projectId: p.id, id: fileId, name, size, stored: data.byteLength, data })
    .onConflictDoUpdate({ target: [F.projectId, F.id], set: { name, size, stored: data.byteLength, data, createdAt: new Date() } });
  return json({ ok: true, stored: data.byteLength }, 201);
});
