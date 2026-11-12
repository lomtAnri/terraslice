# OpenStreetMap data: tiles, caching, retries, alternatives

## How map data is loaded now

The browser asks for the area **tile by tile** (`GET /api/osm/tile/{z}/{x}/{y}`, web-mercator tiles):

- **Tile size:** z15 (≈0.9 km across at Tbilisi's latitude). Areas that would need more than 64
  z15 tiles use z14 or z13, so even a 15 × 10 km area stays at ≤ 64 requests.
- **Dense tiles are split:** a tile whose answer would exceed 4 MB of JSON answers `413` with
  `split: true`, and the browser asks for its four children (down to z17). No response comes near
  Vercel's 4.5 MB function body limit, which caused the large-area failures before.
- **Parallel, but polite:** 3 tiles at a time (public Overpass servers allow a few parallel
  queries per client); the server still staggers its Overpass mirrors per request.
- **Retries:** 429, 500, 502, 503, 504 and network errors are retried 3 times per tile with
  back-off (1.5 s, 4 s); other errors are not retried.
- **Caching, three layers:** the browser (1 day), Vercel's CDN (`s-maxage` 7 days, shared by every
  visitor and project that touches the tile), and the `osm_cache` table (7 days). A tile loaded
  once is free for everyone afterwards, and a retry after a partial failure only costs the
  missing tiles.
- **No silent gaps:** if any tile still fails, the result is not used half-done. The studio shows
  the simplified vector tiles (OpenFreeMap, no Overpass involved) and tries the detailed data again
  in the background after 15 s; when it arrives the preview upgrades itself.
- Ways and relations crossing tile edges come back whole from Overpass (`out geom` without a
  bounding box returns full geometry) and are de-duplicated by OSM id.

`POST /api/osm` (one request for the whole area) is kept for compatibility but no longer used by
the studio.

## Sources that do not depend on public Overpass servers

| Source | What it gives | Access | Notes |
|---|---|---|---|
| **OpenFreeMap vector tiles** (in use, fallback) | buildings with height, roads, water, landuse; no building types | browser, direct | already the fallback when Overpass is slow or down |
| **Own Overpass instance** | the same detailed data as now | `OVERPASS_URLS=` | a VPS with a regional extract (e.g. Georgia + neighbours) is cheap; not needed until traffic or reliability demands it |
| **Overture Maps — buildings** | OSM buildings merged with Microsoft/Google/Esri footprints; heights and floors where known | GeoParquet on S3/Azure, monthly | licence ODbL (includes OSM). The public PMTiles are "for inspection, not production". Production path: build our own PMTiles for chosen regions and host them on R2 (range requests from the browser, no server load) |
| **Overture — transportation, base** | roads, water, land use | same | same approach |
| **Commercial OSM APIs** (e.g. hosted Overpass) | detailed OSM | paid | only with an explicit decision |

Recommendation: keep OSM/Overpass as the detailed source with the tile pipeline above; when
reliability or coverage outside OSM matters, add a self-built **Overture/OSM PMTiles extract on
R2** for the target regions as the second detailed source (needs R2, a monthly build job and an
attribution update). This is a separate piece of work and was not started without approval.
