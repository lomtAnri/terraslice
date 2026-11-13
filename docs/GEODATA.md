# Terraslice's own map data (OpenStreetMap → PMTiles → R2)

The studio's map layers (buildings, roads, water, vegetation, trees, land use) come, where a region
is available, from Terraslice's own archive instead of public Overpass servers:

```
Geofabrik extract (.osm.pbf, daily)
  → scripts/geodata/extract.py     elements of the region's box, in Overpass `out geom` shape (pyosmium)
  → scripts/geodata/build.ts       normalizeOverpass (the same code as the live path) → whole features
                                   per z14 tile (very large ones per z11 tile) → MVT → PMTiles v3
  → R2 bucket terraslice-geodata   osm/<region>/<version>.pmtiles (immutable) + manifest.json
  → /api/geodata/manifest          the region list (cached), from GEODATA_URL
  → browser (pmtiles)              HTTP range requests straight to R2: header, directory, tiles
```

Order of sources in the studio: own region covering the whole area → Overpass tiles (retries,
cache) → OpenFreeMap vector tiles. A region that cannot be read falls back automatically.

## Regions and countries

`geodata/regions.json` lists regions (`id`, `country`, `bbox`, Geofabrik `extract`); its `build`
list is what the monthly job builds. A new country = one more entry (e.g. Armenia, from Geofabrik's Asia list:
`https://download.geofabrik.de/asia/armenia-latest.osm.pbf`). The manifest holds any number of
regions; the studio picks the smallest one that contains the area.

## Monthly update

`.github/workflows/geodata.yml` runs on the 3rd of every month (and by hand: Actions → Geodata →
Run workflow, optionally only some regions, or a dry run). It refuses to publish a build with
fewer than 70 % of the previous build's features, uploads the new version next to the old ones,
saves the previous manifest under `manifests/before-<date>.json` (to roll back, copy it over
`manifest.json`), and keeps a build report as a workflow artifact.

Repository secrets: `R2_ACCOUNT_ID`, `R2_GEODATA_ACCESS_KEY_ID`, `R2_GEODATA_SECRET_ACCESS_KEY`
(token `terraslice-geodata-actions`: Object Read & Write on `terraslice-geodata` only).
Repository variable: `GEODATA_PUBLIC_URL` (the bucket's public URL). Vercel: `GEODATA_URL` (same).

## Format

- One layer `osm`; attributes = `OsmFeature` without geometry (`id`, `kind`, `cls`, `name`, `height`,
  `levels`, `use`, `year`, `bridge`, `layer`, …).
- Features are **not clipped**: a feature is stored whole in each tile it touches, so readers get
  complete geometry and drop duplicates by `id` (same as joining Overpass tiles).
- Extent 16384 at z14 (≈ 0.1 m at Tbilisi). Tiles gzip-compressed, identical tiles stored once.
- The test (`tests/unit/geodata.test.ts`) checks that features read back from an archive equal the
  Overpass path's features, attributes exactly and coordinates within 0.2 m.

## Licence

OpenStreetMap data, © OpenStreetMap contributors, ODbL 1.0. The archive's metadata carries the
attribution; the studio and exports already credit OpenStreetMap. Overture Maps is not used yet
(see docs/OSM_DATA.md for what has to be checked before adding it).

## Public URL

The bucket is public through its r2.dev URL for now: free, but rate-limited and without
Cloudflare's cache. For production, connect a custom domain to the bucket (needs the product
domain on Cloudflare) and change `GEODATA_PUBLIC_URL` / `GEODATA_URL`.
