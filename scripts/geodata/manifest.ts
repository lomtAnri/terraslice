/* Update the geodata manifest with freshly built regions.

   npx tsx scripts/geodata/manifest.ts <current-manifest.json | -> <public-base-url> <out-manifest.json> <entry.json>...

   Each region's archive is published at <public-base-url>/osm/<id>/<version>.pmtiles; earlier
   versions stay in storage (the manifest points at the newest), so a bad build can be rolled back
   by restoring the previous manifest. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { datasetSchema, EMPTY_MANIFEST, manifestSchema, type Manifest } from "../../src/lib/geodata/manifest";

const [current, base, out, ...entries] = process.argv.slice(2);
if (!current || !base || !out || !entries.length) throw new Error("usage: manifest.ts <current|-> <base-url> <out> <entry.json>...");
const m: Manifest = current !== "-" && existsSync(current) ? manifestSchema.parse(JSON.parse(readFileSync(current, "utf8"))) : structuredClone(EMPTY_MANIFEST);
for (const file of entries) {
  const e = JSON.parse(readFileSync(file, "utf8"));
  const ds = datasetSchema.parse({ ...e, url: `${base.replace(/\/+$/, "")}/osm/${e.id}/${e.version}.pmtiles` });
  m.datasets = [...m.datasets.filter((d) => d.id !== ds.id), ds].sort((a, b) => a.id.localeCompare(b.id));
}
m.updated = new Date().toISOString();
writeFileSync(out, JSON.stringify(manifestSchema.parse(m), null, 2));
console.log(`manifest: ${m.datasets.map((d) => `${d.id}@${d.version}`).join(", ")}`);
