import "server-only";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../db";
import type { Project } from "../db/schema";
import { normalizeSettings } from "../settings";
import { HttpError } from "./http";
import type { ProjectDto } from "../project-types";

export type { ProjectDto };


export function projectDto(p: Project): ProjectDto {
  return {
    id: p.id, name: p.name, description: p.description, area: p.area, areaKm2: p.areaKm2, placeName: p.placeName,
    settings: normalizeSettings(p.settings), sections: p.sections ?? [],
    createdAt: p.createdAt.toISOString(), updatedAt: p.updatedAt.toISOString(), lastExportAt: p.lastExportAt?.toISOString() ?? null,
  };
}

export const uuidSchema = z.uuid("Unknown project");

/** Load a project that belongs to the user; 404 otherwise (never reveals other users' projects). */
export async function ownedProject(userId: string, id: string): Promise<Project> {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new HttpError(404, "Project not found.");
  const [p] = await db().select().from(schema.projects).where(and(eq(schema.projects.id, parsed.data), eq(schema.projects.userId, userId))).limit(1);
  if (!p) throw new HttpError(404, "Project not found.");
  return p;
}

export const MAX_PROJECTS_PER_USER = 500;
