import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { requireApiUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { ownedProject } from "@/lib/server/projects";

export const dynamic = "force-dynamic";

const FORMAT = z.enum(["dxf2d", "dxf3d", "svg", "pdf", "stl", "obj", "ifc", "geojson", "rhino", "revit", "dae", "glb", "landxml", "kml", "dem", "xyz", "section-dxf", "section-svg", "section-pdf", "section-csv", "insolation-pdf", "insolation-png", "insolation-jpg", "insolation-svg", "analysis-pdf", "analysis-png", "analysis-jpg", "analysis-svg", "plan-png", "plan-jpg", "plan-pdf", "plan-svg", "plan-dxf", "massing-xlsx", "massing-pdf", "massing-3dm", "massing-geojson", "massing-png"]);

export const GET = route(async (req) => {
  const { user } = await requireApiUser();
  const url = new URL(req.url);
  const format = FORMAT.safeParse(url.searchParams.get("format"));
  const E = schema.exportsLog, P = schema.projects;
  const where = [eq(E.userId, user.id)];
  if (format.success) where.push(sql`${format.data} = ANY(${E.formats})`);
  const rows = await db()
    .select({ id: E.id, formats: E.formats, fileName: E.fileName, sizeBytes: E.sizeBytes, createdAt: E.createdAt, projectId: E.projectId, projectName: P.name })
    .from(E).leftJoin(P, eq(P.id, E.projectId)).where(and(...where)).orderBy(desc(E.createdAt)).limit(50);
  return json({ exports: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) }, { headers: { "Cache-Control": "no-store" } });
});

const logSchema = z.object({
  projectId: z.uuid().nullable().optional(),
  formats: z.array(FORMAT).min(1).max(24),
  fileName: z.string().trim().min(1).max(200),
  sizeBytes: z.number().int().min(0).max(2_000_000_000),
});

export const POST = route(async (req) => {
  const { user } = await requireApiUser();
  const body = await readJson(req, logSchema);
  let projectId: string | null = null;
  if (body.projectId) {
    const p = await ownedProject(user.id, body.projectId);
    projectId = p.id;
    await db().update(schema.projects).set({ lastExportAt: new Date() }).where(eq(schema.projects.id, p.id));
  }
  const [row] = await db().insert(schema.exportsLog).values({ userId: user.id, projectId, formats: body.formats, fileName: body.fileName, sizeBytes: body.sizeBytes }).returning();
  return json({ export: { ...row, createdAt: row.createdAt.toISOString() } }, 201);
});
