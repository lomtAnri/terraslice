import { and, eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { db, schema } from "@/lib/db";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, route } from "@/lib/server/http";
import { assertRoom, cleanFileName, FILE_ID, readFile } from "@/lib/server/project-files";
import { ownedProject } from "@/lib/server/projects";
import { deleteObjects } from "@/lib/server/storage";
import { MAX_STORED_FILE_BYTES } from "@/lib/settings";

type Ctx = { params: Promise<{ id: string; fileId: string }> };

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function target(ctx: Ctx) {
  const { user } = await requireApiUser();
  const { id, fileId } = await ctx.params;
  const p = await ownedProject(user.id, id);
  if (!FILE_ID.test(fileId)) throw new HttpError(404, "File not found.");
  return { user, p, fileId };
}

/**
 * An imported file of the project, gzip-compressed as it was uploaded. Files in object storage
 * answer with a short-lived download link (JSON) so their bytes never pass through this server;
 * files kept in the database answer with the bytes. `?source=database` asks for the database copy
 * of a file that was moved to object storage (a fallback while that copy is kept).
 */
export const GET = route<Ctx>(async (req, ctx) => {
  const { p, fileId } = await target(ctx);
  const preferDatabase = new URL(req.url).searchParams.get("source") === "database";
  const f = await readFile(p.id, fileId, { preferDatabase });
  if (f.kind === "link") {
    return json({ url: f.url, sha256: f.sha256, stored: f.stored, name: f.name }, { headers: { "Cache-Control": "private, no-store" } });
  }
  return new Response(f.data as BodyInit, {
    headers: {
      "Content-Type": "application/gzip", "Content-Length": String(f.data.byteLength), "Cache-Control": "private, no-store",
      "X-File-Name": encodeURIComponent(f.name), ...(f.sha256 ? { "X-File-Sha256": f.sha256 } : {}),
    },
  });
});

/**
 * Store (or replace) an imported file in the database: the body is the file gzip-compressed;
 * X-File-Name and X-File-Size describe it. Used when object storage is not configured (with it,
 * files go straight to the bucket through ./upload).
 */
export const PUT = route<Ctx>(async (req, ctx) => {
  const { p, fileId } = await target(ctx);
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_STORED_FILE_BYTES) throw new HttpError(413, "This file is too large to keep with the project.");
  const data = new Uint8Array(await req.arrayBuffer());
  if (data.byteLength > MAX_STORED_FILE_BYTES) throw new HttpError(413, "This file is too large to keep with the project.");
  if (data.byteLength < 18 || data[0] !== 0x1f || data[1] !== 0x8b) throw new HttpError(400, "Send the file gzip-compressed.");
  let name = "file";
  try { name = cleanFileName(decodeURIComponent(req.headers.get("x-file-name") ?? "")); } catch { /* keep the default */ }
  const size = Math.max(0, Math.min(2 ** 31 - 1, Math.round(Number(req.headers.get("x-file-size")) || 0)));
  await assertRoom(p.id, fileId, data.byteLength);
  const F = schema.projectFiles;
  const [old] = await db().select({ objectKey: F.objectKey }).from(F).where(and(eq(F.projectId, p.id), eq(F.id, fileId))).limit(1);
  const sha256 = createHash("sha256").update(data).digest("hex");
  const row = { name, size, stored: data.byteLength, data, storage: "db" as const, objectKey: null, sha256, createdAt: new Date() };
  await db().insert(F).values({ projectId: p.id, id: fileId, ...row })
    .onConflictDoUpdate({ target: [F.projectId, F.id], set: row });
  if (old?.objectKey) await deleteObjects([old.objectKey]);
  return json({ ok: true, stored: data.byteLength }, 201);
});
