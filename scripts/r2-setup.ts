/* Check the R2 bucket and set the CORS rules the browser needs for direct uploads and downloads.

   Usage: npx tsx scripts/r2-setup.ts [--check]
   Reads R2_ACCOUNT_ID (or R2_ENDPOINT), R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and the
   allowed origins from NEXT_PUBLIC_SITE_URL plus R2_CORS_ORIGINS (comma-separated), also from
   .env.local / .env. --check only tests access (a tiny object is written, read and removed).
   The same CORS rules can be pasted in the Cloudflare dashboard instead (docs/R2_SETUP.md). */
import { existsSync, readFileSync } from "node:fs";
import { ObjectStore } from "../src/lib/storage/s3";

for (const f of [".env.local", ".env"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

async function main() {
  const account = process.env.R2_ACCOUNT_ID, endpoint = process.env.R2_ENDPOINT || (account ? `https://${account}.r2.cloudflarestorage.com` : "");
  const cfg = { endpoint, bucket: process.env.R2_BUCKET ?? "", accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "", secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "" };
  if (!cfg.endpoint || !cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey) throw new Error("Set R2_ACCOUNT_ID (or R2_ENDPOINT), R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.");
  const store = new ObjectStore(cfg);
  await store.headBucket();
  console.log(`Bucket "${cfg.bucket}" answers.`);
  const key = `_healthcheck/${Date.now()}.txt`, body = new TextEncoder().encode("terraslice");
  await store.put(key, body, { contentType: "text/plain" });
  const back = new TextDecoder().decode(await store.get(key));
  await store.delete(key);
  if (back !== "terraslice") throw new Error("Read back a different object than written.");
  console.log("Write, read and delete work.");
  if (process.argv.includes("--check")) return;
  const origins = [process.env.NEXT_PUBLIC_SITE_URL, ...(process.env.R2_CORS_ORIGINS ?? "").split(",")]
    .map((o) => o?.trim().replace(/\/+$/, "")).filter((o): o is string => !!o);
  if (!origins.length) throw new Error("Set NEXT_PUBLIC_SITE_URL or R2_CORS_ORIGINS to the site address(es).");
  await store.putCors([...new Set(origins)]);
  console.log(`CORS set for: ${[...new Set(origins)].join(", ")}`);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
