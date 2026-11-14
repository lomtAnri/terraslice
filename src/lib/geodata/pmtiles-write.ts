/**
 * A minimal PMTiles v3 writer (https://github.com/protomaps/PMTiles/blob/main/spec/v3/spec.md):
 * one root directory (with leaf directories when it would not fit), tiles clustered in tile-id
 * order, identical tiles stored once. Read back with the `pmtiles` package.
 */
import { gzipSync } from "fflate";
import { zxyToTileId } from "pmtiles";

export interface PmTile { z: number; x: number; y: number; data: Uint8Array }

export interface PmtilesOptions {
  /** 1 = MVT */
  tileType?: number;
  /** compression of the tile data: 1 none, 2 gzip */
  tileCompression?: number;
  bounds: [number, number, number, number];
  center?: [number, number, number];
  metadata: Record<string, unknown>;
}

interface Entry { tileId: number; offset: number; length: number; runLength: number }

function writeVarint(out: number[], n: number): void {
  // tile ids and offsets stay below 2^53: use arithmetic instead of 32-bit operators
  while (n >= 0x80) { out.push((n % 0x80) | 0x80); n = Math.floor(n / 0x80); }
  out.push(n);
}

function serializeDirectory(entries: Entry[]): Uint8Array {
  const out: number[] = [];
  writeVarint(out, entries.length);
  let last = 0;
  for (const e of entries) { writeVarint(out, e.tileId - last); last = e.tileId; }
  for (const e of entries) writeVarint(out, e.runLength);
  for (const e of entries) writeVarint(out, e.length);
  entries.forEach((e, i) => {
    const prev = entries[i - 1];
    writeVarint(out, i > 0 && e.offset === prev.offset + prev.length ? 0 : e.offset + 1);
  });
  return gzipSync(new Uint8Array(out), { level: 9, mtime: 0 });
}

/** Root directory, plus leaf directories when the root alone would be too large. */
function buildDirectories(entries: Entry[]): { root: Uint8Array; leaves: Uint8Array } {
  const root = serializeDirectory(entries);
  if (root.length <= 16384 - 127) return { root, leaves: new Uint8Array(0) };
  for (let leafSize = 4096; ; leafSize *= 2) {
    const rootEntries: Entry[] = [], leafParts: Uint8Array[] = [];
    let offset = 0;
    for (let i = 0; i < entries.length; i += leafSize) {
      const leaf = serializeDirectory(entries.slice(i, i + leafSize));
      rootEntries.push({ tileId: entries[i].tileId, offset, length: leaf.length, runLength: 0 });
      leafParts.push(leaf);
      offset += leaf.length;
    }
    const r = serializeDirectory(rootEntries);
    if (r.length <= 16384 - 127) return { root: r, leaves: concat(leafParts) };
  }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

function u64(view: DataView, at: number, v: number) {
  view.setUint32(at, v % 2 ** 32, true);
  view.setUint32(at + 4, Math.floor(v / 2 ** 32), true);
}

export function writePmtiles(tiles: PmTile[], opts: PmtilesOptions): Uint8Array {
  const sorted = tiles.map((t) => ({ ...t, tileId: zxyToTileId(t.z, t.x, t.y) })).sort((a, b) => a.tileId - b.tileId);
  const entries: Entry[] = [];
  const blobs: Uint8Array[] = [];
  const seen = new Map<string, { offset: number; length: number; data: Uint8Array }>();
  let offset = 0;
  for (const t of sorted) {
    // identical tiles (e.g. empty sea) are stored once; consecutive repeats become one run
    const key = `${t.data.length}:${hash(t.data)}`;
    let at = seen.get(key);
    if (at && !same(at.data, t.data)) at = undefined;
    if (!at) { at = { offset, length: t.data.length, data: t.data }; seen.set(key, at); blobs.push(t.data); offset += t.data.length; }
    const prev = entries[entries.length - 1];
    if (prev && prev.offset === at.offset && prev.tileId + prev.runLength === t.tileId) prev.runLength++;
    else entries.push({ tileId: t.tileId, offset: at.offset, length: at.length, runLength: 1 });
  }
  const tileData = concat(blobs);
  const { root, leaves } = buildDirectories(entries);
  const metadata = gzipSync(new TextEncoder().encode(JSON.stringify(opts.metadata)), { level: 9, mtime: 0 });
  const zooms = sorted.map((t) => t.z);
  const header = new Uint8Array(127);
  const v = new DataView(header.buffer);
  header.set(new TextEncoder().encode("PMTiles"), 0);
  header[7] = 3;
  const rootOff = 127, metaOff = rootOff + root.length, leafOff = metaOff + metadata.length, dataOff = leafOff + leaves.length;
  u64(v, 8, rootOff); u64(v, 16, root.length);
  u64(v, 24, metaOff); u64(v, 32, metadata.length);
  u64(v, 40, leafOff); u64(v, 48, leaves.length);
  u64(v, 56, dataOff); u64(v, 64, tileData.length);
  u64(v, 72, sorted.length); u64(v, 80, entries.length); u64(v, 88, blobs.length);
  header[96] = 1; // clustered
  header[97] = 2; // internal compression: gzip
  header[98] = opts.tileCompression ?? 2;
  header[99] = opts.tileType ?? 1;
  header[100] = zooms.length ? Math.min(...zooms) : 0;
  header[101] = zooms.length ? Math.max(...zooms) : 0;
  const e7 = (d: number) => Math.round(d * 1e7);
  const [w, s, e, n] = opts.bounds;
  v.setInt32(102, e7(w), true); v.setInt32(106, e7(s), true); v.setInt32(110, e7(e), true); v.setInt32(114, e7(n), true);
  const c = opts.center ?? [(w + e) / 2, (s + n) / 2, header[101]];
  header[118] = c[2];
  v.setInt32(119, e7(c[0]), true); v.setInt32(123, e7(c[1]), true);
  return concat([header, root, metadata, leaves, tileData]);
}

function same(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** FNV-1a over the bytes (to find identical tiles; the length is compared too). */
function hash(b: Uint8Array): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) { h ^= b[i]; h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}
