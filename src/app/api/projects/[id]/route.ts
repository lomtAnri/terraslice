import { and, eq, notInArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { requireApiUser } from "@/lib/server/auth";
import { json, readJson, route } from "@/lib/server/http";
import { projectObjectKeys } from "@/lib/server/project-files";
import { ownedProject, projectDto } from "@/lib/server/projects";
import { deleteObjects } from "@/lib/server/storage";
import { projectPatchSchema } from "@/lib/settings";

type Ctx = { params: Promise<{ id: string }> };

export const dynamic = "force-dynamic";

export const GET = route<Ctx>(async (_req, ctx) => {
  const { user } = await requireApiUser();
  const p = await ownedProject(user.id, (await ctx.params).id);
  return json({ project: projectDto(p) }, { headers: { "Cache-Control": "no-store" } });
});

const patchSchema = projectPatchSchema.and(z.object({ placeName: z.string().trim().max(200).optional() }));

export const PATCH = route<Ctx>(async (req, ctx) => {
  const { user } = await requireApiUser();
  const p = await ownedProject(user.id, (await ctx.params).id);
  const body = await readJson(req, patchSchema, 16_000_000);
  const set: Partial<typeof schema.projects.$inferInsert> = { updatedAt: new Date() };
  if (body.name !== undefined) set.name = body.name;
  if (body.description !== undefined) set.description = body.description;
  if (body.area !== undefined) { set.area = body.area; set.areaKm2 = (body.area.width * body.area.height) / 1e6; }
  if (body.settings !== undefined) set.settings = body.settings;
  if (body.sections !== undefined) set.sections = body.sections;
  if (body.placeName !== undefined) set.placeName = body.placeName || null;
  const [u] = await db().update(schema.projects).set(set).where(eq(schema.projects.id, p.id)).returning();
  // files the project no longer lists are dropped
  if (body.settings !== undefined) {
    const F = schema.projectFiles, keep = [...body.settings.imports.map((m) => m.id), ...body.settings.plan.assets.map((a) => a.id)];
    const dropped = await db().delete(F).where(keep.length ? and(eq(F.projectId, p.id), notInArray(F.id, keep)) : eq(F.projectId, p.id))
      .returning({ key: F.objectKey });
    await deleteObjects(dropped.map((d) => d.key));
  }
  return json({ project: projectDto(u) });
});

export const DELETE = route<Ctx>(async (_req, ctx) => {
  const { user } = await requireApiUser();
  const p = await ownedProject(user.id, (await ctx.params).id);
  // the bucket's objects are not covered by the database cascade: note them before the rows go
  const keys = await projectObjectKeys(p.id, "all");
  await db().delete(schema.projects).where(eq(schema.projects.id, p.id));
  await deleteObjects(keys);
  return json({ ok: true });
});
