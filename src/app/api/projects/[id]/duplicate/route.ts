import { count, eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, route } from "@/lib/server/http";
import { limitMessage, projectLimit } from "@/lib/server/billing";
import { copyProjectFiles } from "@/lib/server/project-files";
import { MAX_PROJECTS_PER_USER, ownedProject, projectDto } from "@/lib/server/projects";

export const POST = route<{ params: Promise<{ id: string }> }>(async (_req, ctx) => {
  const { user } = await requireApiUser();
  const p = await ownedProject(user.id, (await ctx.params).id);
  const [{ n }] = await db().select({ n: count() }).from(schema.projects).where(eq(schema.projects.userId, user.id));
  const limit = await projectLimit(user.id, MAX_PROJECTS_PER_USER);
  if (n >= limit.max) throw new HttpError(403, limitMessage(limit));
  const name = `${p.name} (copy)`.slice(0, 100);
  const [c] = await db().insert(schema.projects).values({
    userId: user.id, name, description: p.description, area: p.area, areaKm2: p.areaKm2,
    settings: p.settings, sections: p.sections, placeName: p.placeName,
  }).returning();
  // the copy keeps its own copies of the imported files
  try { await copyProjectFiles(p.id, c.id); }
  catch (e) { await db().delete(schema.projects).where(eq(schema.projects.id, c.id)); throw e; }
  return json({ project: projectDto(c) }, 201);
});
