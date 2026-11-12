import { EMPTY_MANIFEST, manifestSchema } from "@/lib/geodata/manifest";
import { log } from "@/lib/server/log";

export const dynamic = "force-dynamic";

/**
 * The list of Terraslice's own map data regions (PMTiles in public object storage, GEODATA_URL).
 * Without GEODATA_URL, or when the manifest cannot be read, the list is empty and the studio uses
 * Overpass and vector tiles as before. The browser reads the tiles themselves straight from storage.
 */
export async function GET() {
  const base = process.env.GEODATA_URL?.trim().replace(/\/+$/, "");
  const headers = { "Cache-Control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600" };
  if (!base) return Response.json(EMPTY_MANIFEST, { headers });
  try {
    // GEODATA_CACHE_SECONDS=0 (tests) reads the manifest afresh every time
    const ttl = Number(process.env.GEODATA_CACHE_SECONDS ?? 600);
    const res = await fetch(`${base}/manifest.json`, ttl > 0 ? { next: { revalidate: ttl } } : { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const parsed = manifestSchema.safeParse(await res.json());
    if (!parsed.success) throw new Error(`invalid manifest: ${parsed.error.issues[0]?.message}`);
    return Response.json(parsed.data, { headers });
  } catch (e) {
    log.warn("geodata.manifest_failed", { error: e instanceof Error ? e.message : String(e) });
    return Response.json(EMPTY_MANIFEST, { headers: { "Cache-Control": "no-store" } });
  }
}
