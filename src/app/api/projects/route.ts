import { and, asc, count, desc, eq, gt, ilike, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/lib/db";
import { requireApiUser } from "@/lib/server/auth";
import { HttpError, json, readJson, route, zodFields } from "@/lib/server/http";
import { limitMessage, projectLimit } from "@/lib/server/billing";
import { MAX_PROJECTS_PER_USER, projectDto } from "@/lib/server/projects";
import { projectInputSchema } from "@/lib/settings";

export const dynamic = "force-dynamic";

const listQuery = z.object({
  q: z.string().trim().max(100).optional().default(""),
  sort: z.enum(["updated", "created", "name", "area"]).optional().default("updated"),
  dir: z.enum(["asc", "desc"]).optional(),
  filter: z.enum(["all", "sections", "exported", "not-exported"]).optional().default("all"),
  page: z.coerce.number().int().min(1).max(1000).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(24),
});

export const GET = route(async (req) => {
  const { user } = await requireApiUser();
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const r = listQuery.safeParse(params);
  if (!r.success) throw new HttpError(400, "Invalid list parameters.", zodFields(r.error));
  const { q, sort, filter, page, limit } = r.data;
  const dir = r.data.dir ?? (sort === "name" ? "asc" : "desc");
  const P = schema.projects;
  const where: SQL[] = [eq(P.userId, user.id)];
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    where.push(or(ilike(P.name, like), ilike(P.description, like), ilike(P.placeName, like))!);
  }
  if (filter === "sections") where.push(gt(sql`jsonb_array_length(${P.sections})`, 0));
  if (filter === "exported") where.push(isNotNull(P.lastExportAt));
  if (filter === "not-exported") where.push(isNull(P.lastExportAt));
  const col = sort === "name" ? sql`lower(${P.name})` : sort === "area" ? P.areaKm2 : sort === "created" ? P.createdAt : P.updatedAt;
  const order = dir === "asc" ? asc(col) : desc(col);
  const cond = and(...where);
  const [rows, [{ n }]] = await Promise.all([
    db().select().from(P).where(cond).orderBy(order, desc(P.id)).limit(limit).offset((page - 1) * limit),
    db().select({ n: count() }).from(P).where(cond),
  ]);
  return json({ projects: rows.map(projectDto), total: n, page, limit }, { headers: { "Cache-Control": "no-store" } });
});

const createSchema = projectInputSchema.extend({ placeName: z.string().trim().max(200).optional() });

export const POST = route(async (req) => {
  const { user } = await requireApiUser();
  // a drawn site plan can make a project large
  const body = await readJson(req, createSchema, 16_000_000);
  const P = schema.projects;
  const [{ n }] = await db().select({ n: count() }).from(P).where(eq(P.userId, user.id));
  const limit = await projectLimit(user.id, MAX_PROJECTS_PER_USER);
  if (n >= limit.max) throw new HttpError(403, limitMessage(limit));
  // a double-click or retried request within a few seconds returns the project that was just created
  const recent = await db().select().from(P)
    .where(and(eq(P.userId, user.id), eq(P.name, body.name), gt(P.createdAt, new Date(Date.now() - 10_000))))
    .orderBy(desc(P.createdAt)).limit(1);
  if (recent[0] && JSON.stringify(recent[0].area) === JSON.stringify(body.area)) return json({ project: projectDto(recent[0]) }, 200);
  const [p] = await db().insert(P).values({
    userId: user.id, name: body.name, description: body.description ?? "", area: body.area,
    areaKm2: (body.area.width * body.area.height) / 1e6, settings: body.settings, sections: body.sections, placeName: body.placeName ?? null,
  }).returning();
  return json({ project: projectDto(p) }, 201);
});
