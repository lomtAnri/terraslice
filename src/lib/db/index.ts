import "server-only";
import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

const g = globalThis as unknown as { __tsDb?: DB };

export class MissingDatabaseError extends Error {
  constructor() {
    super("DATABASE_URL is not set. Copy .env.example to .env.local and point it at PostgreSQL, or use DATABASE_URL=pglite:./.data/pglite for a local file database.");
  }
}

/** `pglite:./some/dir` selects the embedded PostgreSQL (PGlite) stored in that folder (relative to the working directory). */
export function pgliteDir(url: string): string | null {
  if (!url.startsWith("pglite:")) return null;
  return url.slice("pglite:".length).replace(/^\/\//, "") || "./.data/pglite";
}

/** Lazily created, process-wide database handle (reused across hot reloads in development). */
export function db(): DB {
  if (g.__tsDb) return g.__tsDb;
  const url = process.env.DATABASE_URL;
  if (!url) throw new MissingDatabaseError();
  const dir = pgliteDir(url);
  if (dir) {
    // single-process embedded database for local use; one server process per folder
    mkdirSync(/* turbopackIgnore: true */ dir, { recursive: true });
    g.__tsDb = drizzlePglite(new PGlite(dir), { schema }) as unknown as DB;
  } else {
    // prepare: false keeps it compatible with transaction-mode poolers (Neon, Supabase, PgBouncer)
    const client = postgres(url, { max: Number(process.env.DATABASE_POOL_MAX || 5), prepare: false, idle_timeout: 20, connect_timeout: 10 });
    g.__tsDb = drizzle(client, { schema }) as unknown as DB;
  }
  return g.__tsDb;
}

export { schema };
