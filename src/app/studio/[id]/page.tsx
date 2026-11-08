import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Studio } from "@/components/studio/studio";
import { requireUser } from "@/lib/auth/session";
import { db, schema } from "@/lib/db";
import { projectDto } from "@/lib/server/projects";

export const metadata: Metadata = { title: "Studio", robots: { index: false } };

export default async function ProjectStudioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/studio/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const [p] = await db().select().from(schema.projects).where(and(eq(schema.projects.id, id), eq(schema.projects.userId, user.id))).limit(1);
  if (!p) notFound();
  return <Studio user={user} initial={projectDto(p)} />;
}
