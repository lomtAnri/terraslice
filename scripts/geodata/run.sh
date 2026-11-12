#!/usr/bin/env bash
# Build and publish Terraslice's own map data (used by .github/workflows/geodata.yml; runs locally too).
#
#   REGIONS="ge-tbilisi-test" scripts/geodata/run.sh          # default: geodata/regions.json "build" list
#
# Needs: python3 with osmium, node, aws CLI; R2_ACCOUNT_ID, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
# (an R2 token for the geodata bucket only), GEODATA_BUCKET, GEODATA_PUBLIC_URL.
# DRY_RUN=1 builds and checks everything but uploads nothing.
set -euo pipefail

: "${GEODATA_BUCKET:=terraslice-geodata}"
WORK="${WORK:-.geodata-work}"
mkdir -p "$WORK/out" "$WORK/src"
VERSION="$(date -u +%Y-%m-%d)"
REGIONS="${REGIONS:-$(node -e 'console.log(require("./geodata/regions.json").build.join(","))')}"
ENDPOINT="https://${R2_ACCOUNT_ID:-none}.r2.cloudflarestorage.com"
# R2 does not need the newer default request checksums of the AWS CLI
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required AWS_DEFAULT_REGION=auto
s3() { aws s3 "$@" --endpoint-url "$ENDPOINT" --only-show-errors; }

if [ -z "${DRY_RUN:-}" ]; then
  : "${GEODATA_PUBLIC_URL:?set GEODATA_PUBLIC_URL (public URL of the geodata bucket)}"
  s3 cp "s3://$GEODATA_BUCKET/manifest.json" "$WORK/current.json" || echo '{"version":1,"updated":"","datasets":[]}' > "$WORK/current.json"
else
  echo '{"version":1,"updated":"","datasets":[]}' > "$WORK/current.json"
fi

entries=()
for id in ${REGIONS//,/ }; do
  url="$(node -e "const r=require('./geodata/regions.json').regions.find(r=>r.id==='$id'); if(!r) process.exit(1); console.log(r.extract)")" || { echo "unknown region $id"; exit 1; }
  bbox="$(node -e "console.log(require('./geodata/regions.json').regions.find(r=>r.id==='$id').bbox.join(','))")"
  pbf="$WORK/src/$(basename "$url")"
  [ -f "$pbf" ] || curl -fsSL --retry 3 -o "$pbf" "$url"
  stamp="$(python3 -c "import osmium,sys; print(osmium.io.Reader(sys.argv[1], osmium.osm.osm_entity_bits.NOTHING).header().get('osmosis_replication_timestamp',''))" "$pbf")"
  echo "== $id ($bbox) from $(basename "$pbf"), data as of ${stamp:-unknown}"
  python3 scripts/geodata/extract.py "$pbf" "$bbox" "$WORK/$id.jsonl"
  npx tsx scripts/geodata/build.ts "$WORK/$id.jsonl" "$id" "$WORK/out" --version "$VERSION" ${stamp:+--data-timestamp "$stamp"} > "$WORK/$id.log"
  # guard: never publish a build that lost a large part of the previous one
  node -e "
    const p=require('path'), prev=require(p.resolve('$WORK/current.json')).datasets.find(d=>d.id==='$id'), now=require(p.resolve('$WORK/out/$id.json'));
    console.log('features', now.features, 'tiles', now.tiles, 'bytes', now.bytes, prev ? '(previous ' + prev.features + ')' : '');
    if (now.features < 10) { console.error('almost no features: not publishing'); process.exit(2); }
    if (prev && now.features < prev.features * 0.7) { console.error('more than 30% fewer features than the previous build: not publishing'); process.exit(2); }"
  if [ -z "${DRY_RUN:-}" ]; then
    s3 cp "$WORK/out/$id.pmtiles" "s3://$GEODATA_BUCKET/osm/$id/$VERSION.pmtiles" \
      --content-type application/vnd.pmtiles --cache-control "public, max-age=31536000, immutable"
  fi
  entries+=("$WORK/out/$id.json")
done

npx tsx scripts/geodata/manifest.ts "$WORK/current.json" "${GEODATA_PUBLIC_URL:-https://example.invalid}" "$WORK/manifest.json" "${entries[@]}"
if [ -z "${DRY_RUN:-}" ]; then
  # the previous manifest is kept next to it, to roll back by copying it over manifest.json
  s3 cp "$WORK/current.json" "s3://$GEODATA_BUCKET/manifests/before-$VERSION.json" --content-type application/json || true
  s3 cp "$WORK/manifest.json" "s3://$GEODATA_BUCKET/manifest.json" --content-type application/json --cache-control "public, max-age=300"
fi
cat "$WORK/manifest.json"
