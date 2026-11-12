/* Move project files kept in the database (bytea) to object storage (R2) — copy and verify only.

   Usage (reads DATABASE_URL and R2_* from the environment, also from .env.local / .env):
     npx tsx scripts/files-to-r2.ts            plan: what would be copied (changes nothing)
     npx tsx scripts/files-to-r2.ts --copy     copy every database file to the bucket, check it, then
                                               point the row at the bucket (the database copy is KEPT)
     npx tsx scripts/files-to-r2.ts --verify   download every stored file from the bucket and compare
                                               count, size and SHA-256 with the database (and its copy)
     npx tsx scripts/files-to-r2.ts --rollback point rows that still have their database copy back at
                                               the database (objects stay in the bucket)

   Nothing is ever deleted: removing the old database copies is a separate, deliberate step that
   this script does not do. Every run writes a JSON report to ./.data/. */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { ObjectStore } from "../src/lib/storage/s3";

for (const f of [".env.local", ".env"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

type Row = { project_id: string; id: string; name: string; stored: number; storage: string; object_key: string | null; sha256: string | null; data: Uint8Array | null };
interface Sql { query<T>(text: string, params?: unknown[]): Promise<T[]>; close(): Promise<void> }

async function connect(url: string): Promise<Sql> {
  if (url.startsWith("pglite:")) {
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite(path.resolve(url.slice("pglite:".length).replace(/^\/\//, "") || "./.data/pglite"));
    return { query: async (t, p) => (await db.query(t, p as never[])).rows as never, close: () => db.close() };
  }
  const { default: postgres } = await import("postgres");
  const db = postgres(url, { max: 1, onnotice: () => {} });
  return { query: async (t, p) => (await db.unsafe(t, p as never[])) as never, close: () => db.end() };
}

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const bytes = (v: unknown): Uint8Array | null => (v == null ? null : v instanceof Uint8Array ? v : new Uint8Array(v as ArrayBufferLike));

async function main() {
  const mode = process.argv.includes("--copy") ? "copy" : process.argv.includes("--verify") ? "verify" : process.argv.includes("--rollback") ? "rollback" : "plan";
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const account = process.env.R2_ACCOUNT_ID, endpoint = process.env.R2_ENDPOINT || (account ? `https://${account}.r2.cloudflarestorage.com` : "");
  const cfg = { endpoint, bucket: process.env.R2_BUCKET ?? "", accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "", secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "" };
  const needStore = mode === "copy" || mode === "verify";
  if (needStore && (!cfg.endpoint || !cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey)) throw new Error("Set R2_ACCOUNT_ID (or R2_ENDPOINT), R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.");
  const store = needStore ? new ObjectStore(cfg) : null;
  if (store) await store.headBucket();
  const db = await connect(url);
  const report: Record<string, unknown> & { problems: string[] } = { mode, startedAt: new Date().toISOString(), problems: [] };
  try {
    const keys = await db.query<{ project_id: string; id: string; storage: string; stored: number; has_data: boolean }>(
      "select project_id, id, storage, stored, data is not null as has_data from project_files order by project_id, id");
    const inDb = keys.filter((k) => k.storage === "db" && k.has_data), inR2 = keys.filter((k) => k.storage === "r2");
    Object.assign(report, {
      files: keys.length, inDatabase: inDb.length, inBucket: inR2.length,
      inBucketWithDatabaseCopy: inR2.filter((k) => k.has_data).length,
      databaseBytes: inDb.reduce((s, k) => s + Number(k.stored), 0),
    });
    const load = async (k: { project_id: string; id: string }) =>
      (await db.query<Row>("select project_id, id, name, stored, storage, object_key, sha256, data from project_files where project_id = $1 and id = $2", [k.project_id, k.id]))[0];

    if (mode === "copy") {
      let copied = 0, copiedBytes = 0;
      for (const k of inDb) {
        const r = await load(k);
        const data = bytes(r?.data);
        if (!r || !data) continue;
        const hash = sha(data);
        if (data.byteLength !== Number(r.stored)) report.problems.push(`${r.project_id}/${r.id}: database size ${data.byteLength} differs from the recorded ${r.stored}`);
        const key = `projects/${r.project_id}/files/${r.id}/${randomUUID()}.gz`;
        await store!.put(key, data, { contentType: "application/gzip", meta: { sha256: hash } });
        const head = await store!.head(key);
        const back = await store!.get(key);
        if (!head || head.size !== data.byteLength || sha(back) !== hash) {
          report.problems.push(`${r.project_id}/${r.id}: the bucket copy did not match; the row was left on the database`);
          await store!.delete(key); // only the faulty copy just made
          continue;
        }
        // only rows still on the database are switched (the database bytes stay in place)
        await db.query("update project_files set storage = 'r2', object_key = $3, sha256 = $4 where project_id = $1 and id = $2 and storage = 'db'", [r.project_id, r.id, key, hash]);
        copied++; copiedBytes += data.byteLength;
        if (copied % 25 === 0) console.log(`  ${copied}/${inDb.length} copied`);
      }
      Object.assign(report, { copied, copiedBytes });
    }

    if (mode === "verify") {
      let ok = 0, checkedBytes = 0;
      const rows = (await db.query<{ project_id: string; id: string }>("select project_id, id from project_files where storage = 'r2' order by project_id, id"));
      for (const k of rows) {
        const r = await load(k);
        if (!r?.object_key) { report.problems.push(`${k.project_id}/${k.id}: no object key`); continue; }
        let obj: Uint8Array;
        try { obj = await store!.get(r.object_key); } catch (e) { report.problems.push(`${k.project_id}/${k.id}: ${e instanceof Error ? e.message : e}`); continue; }
        const hash = sha(obj), data = bytes(r.data);
        const bad: string[] = [];
        if (obj.byteLength !== Number(r.stored)) bad.push(`size ${obj.byteLength} ≠ ${r.stored}`);
        if (r.sha256 && hash !== r.sha256) bad.push("SHA-256 differs from the recorded one");
        if (data && sha(data) !== hash) bad.push("differs from the database copy");
        try { gunzipSync(obj); } catch { bad.push("does not decompress"); }
        if (bad.length) report.problems.push(`${k.project_id}/${k.id} (${r.name}): ${bad.join(", ")}`);
        else { ok++; checkedBytes += obj.byteLength; }
      }
      Object.assign(report, { verified: ok, verifiedBytes: checkedBytes, checked: rows.length });
    }

    if (mode === "rollback") {
      const r = await db.query<{ n: number }>("with u as (update project_files set storage = 'db' where storage = 'r2' and data is not null returning 1) select count(*)::int as n from u");
      Object.assign(report, { rolledBack: Number(r[0]?.n ?? 0) });
    }
  } finally {
    await db.close();
  }
  report.finishedAt = new Date().toISOString();
  mkdirSync(".data", { recursive: true });
  const file = path.join(".data", `files-to-r2-${mode}-${Date.now()}.json`);
  writeFileSync(file, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  console.log(`Report: ${file}`);
  if (report.problems.length) process.exitCode = 2;
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
