/* Apply SQL migrations from ./drizzle. Usage: npm run db:migrate (reads DATABASE_URL, also from .env.local / .env).
   DATABASE_URL=pglite:./.data/pglite uses the embedded PostgreSQL stored in that folder. */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

for (const f of [".env.local", ".env"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set.");
    process.exit(1);
  }
  const migrationsFolder = "./drizzle";
  if (url.startsWith("pglite:")) {
    const dir = path.resolve(url.slice("pglite:".length).replace(/^\/\//, "") || "./.data/pglite");
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    mkdirSync(path.dirname(dir), { recursive: true });
    const client = new PGlite(dir);
    await migrate(drizzle(client), { migrationsFolder });
    await client.close();
    console.log(`Database is up to date (embedded, ${dir}).`);
    return;
  }
  const { default: postgres } = await import("postgres");
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  const client = postgres(url, { max: 1, onnotice: () => {} });
  await migrate(drizzle(client), { migrationsFolder });
  await client.end();
  console.log("Database is up to date.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
