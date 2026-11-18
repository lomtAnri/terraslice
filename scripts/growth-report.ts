/* Owner growth report: read-only, aggregate counts from the database (no names, no email addresses).
   Usage: npx tsx scripts/growth-report.ts [--days=7] [--json]
   Reads DATABASE_URL (also from .env.local / .env). EXCLUDE_EMAILS=a@x.com,b@y.com leaves out your own
   test accounts. The queries run in a READ ONLY transaction, so the script cannot change anything. */
import { existsSync, readFileSync } from "node:fs";
import { formatGrowthReport, growthReport, type Query } from "../src/lib/server/growth-report";

for (const f of [".env.local", ".env"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) { console.error("DATABASE_URL is not set."); process.exit(1); }
  const days = Number(/^--days=(\d+)$/.exec(process.argv.find((a) => a.startsWith("--days=")) ?? "")?.[1] ?? 7);
  const asJson = process.argv.includes("--json");
  const excludeEmails = (process.env.EXCLUDE_EMAILS ?? "").split(",");

  if (url.startsWith("pglite:")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const client = new PGlite(url.slice("pglite:".length).replace(/^\/\//, "") || "./.data/pglite");
    await client.query("begin read only");
    const q: Query = async (text, params) => (await client.query<Record<string, unknown>>(text, params)).rows;
    try { print(await growthReport(q, { days, excludeEmails }), asJson); } finally { await client.query("rollback"); await client.close(); }
    return;
  }
  const { default: postgres } = await import("postgres");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql.begin("read only", async (tx) => {
      const q: Query = async (text, params) => (await tx.unsafe(text, params as never[])) as unknown as Record<string, unknown>[];
      print(await growthReport(q, { days, excludeEmails }), asJson);
    });
  } finally { await sql.end(); }
}

function print(r: Awaited<ReturnType<typeof growthReport>>, asJson: boolean) {
  console.log(asJson ? JSON.stringify(r, null, 2) : formatGrowthReport(r));
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
