/* Build a region's PMTiles archive from the elements written by extract.py.

   npx tsx scripts/geodata/build.ts <elements.jsonl> <region-id> <out-dir> [--version 2026-11-13] [--data-timestamp ISO]

   Runs the same normalisation as the live Overpass path (normalizeOverpass), stores every feature
   whole in each z14 tile it touches (very large ones in z11 tiles), and writes
   <out-dir>/<region-id>.pmtiles plus <out-dir>/<region-id>.json (the manifest entry without its URL). */
import { createReadStream, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { gzipSync } from "fflate";
import { normalizeOverpass, type OverpassElement } from "../../src/lib/geo/osm";
import type { OsmFeature } from "../../src/lib/geo/types";
import { encodeTile, GEODATA_EXTENT, GEODATA_LAYER } from "../../src/lib/geodata/mvt";
import { writePmtiles, type PmTile } from "../../src/lib/geodata/pmtiles-write";
import { assignTiles, GEODATA_LARGE_ZOOM, GEODATA_ZOOM } from "../../src/lib/geodata/tiling";

interface Region { id: string; name: string; country: string; bbox: [number, number, number, number]; source: string }

async function main() {
  const [input, regionId, outDir] = process.argv.slice(2);
  const opt = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  if (!input || !regionId || !outDir) throw new Error("usage: build.ts <elements.jsonl> <region-id> <out-dir> [--version V] [--data-timestamp T]");
  const regions = JSON.parse(readFileSync(path.join("geodata", "regions.json"), "utf8")).regions as Region[];
  const region = regions.find((r) => r.id === regionId);
  if (!region) throw new Error(`Unknown region ${regionId} (geodata/regions.json)`);
  const version = opt("--version") ?? new Date().toISOString().slice(0, 10);

  const features: OsmFeature[] = [];
  let batch: OverpassElement[] = [];
  const flush = () => { features.push(...normalizeOverpass(batch)); batch = []; };
  const rl = createInterface({ input: createReadStream(input, "utf8"), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line.trim()) continue;
    batch.push(JSON.parse(line) as OverpassElement);
    if (batch.length >= 5000) flush();
  }
  flush();

  const byTile = assignTiles(features);
  const tiles: PmTile[] = [];
  let raw = 0;
  for (const [key, list] of byTile) {
    const [z, x, y] = key.split("/").map(Number);
    const mvt = encodeTile(list, z, x, y);
    raw += mvt.length;
    // mtime 0: no time in the gzip header, so identical tiles are identical bytes (stored once) and builds are reproducible
    tiles.push({ z, x, y, data: gzipSync(mvt, { level: 9, mtime: 0 }) });
  }
  const kinds: Record<string, number> = {};
  for (const f of features) kinds[f.kind] = (kinds[f.kind] ?? 0) + 1;
  const built = new Date().toISOString();
  const attribution = "© OpenStreetMap contributors";
  const archive = writePmtiles(tiles, {
    bounds: region.bbox,
    metadata: {
      name: `TOPOLUMA ${region.name}`, version, built, schema: 1, attribution, license: "ODbL-1.0", source: region.source,
      dataTimestamp: opt("--data-timestamp") ?? null, zooms: [GEODATA_LARGE_ZOOM, GEODATA_ZOOM], extent: GEODATA_EXTENT, kinds,
      vector_layers: [{ id: GEODATA_LAYER, minzoom: GEODATA_LARGE_ZOOM, maxzoom: GEODATA_ZOOM, fields: { id: "String", kind: "String", cls: "String" } }],
    },
  });
  mkdirSync(outDir, { recursive: true });
  writeFileSync(path.join(outDir, `${region.id}.pmtiles`), archive);
  const entry = {
    id: region.id, name: region.name, country: region.country, bbox: region.bbox, version, built,
    ...(opt("--data-timestamp") ? { dataTimestamp: opt("--data-timestamp") } : {}),
    bytes: archive.length, features: features.length, tiles: tiles.length, schema: 1,
    source: region.source, license: "ODbL-1.0", attribution,
  };
  writeFileSync(path.join(outDir, `${region.id}.json`), JSON.stringify(entry, null, 2));
  console.log(JSON.stringify({ ...entry, kinds, rawTileBytes: raw }, null, 2));
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
