import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { mailDriver } from "@/lib/server/mail";
import { storageHealth } from "@/lib/server/storage";

export const dynamic = "force-dynamic";

/** For uptime monitors: 200 when the database answers, 503 otherwise. No secrets, no user data. */
export async function GET() {
  let database = "ok";
  let latencyMs: number | null = null;
  let migrations: number | null = null;
  try {
    const t = performance.now();
    await db().execute(sql`select 1`);
    latencyMs = Math.round(performance.now() - t);
    try {
      const r = (await db().execute(sql`select count(*)::int as n from drizzle.__drizzle_migrations`)) as unknown as { rows?: { n: number }[] } & { n: number }[];
      migrations = Number((r.rows ?? r)[0]?.n ?? 0);
    } catch { migrations = null; }
  } catch (e) {
    database = e instanceof Error && e.message.startsWith("DATABASE_URL") ? "not configured" : "unreachable";
  }
  const storage = await storageHealth();
  // a configured bucket that does not answer degrades the service (files cannot be opened)
  const ok = database === "ok" && storage.status !== "unreachable";
  return Response.json(
    { status: ok ? "ok" : "degraded", database, latencyMs, migrations, mail: mailDriver(), storage, time: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
