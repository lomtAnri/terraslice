"""Extract the OpenStreetMap elements Terraslice uses from an .osm.pbf file, for one bounding box.

Writes one JSON object per line in the shape of an Overpass `out geom` answer (nodes with lat/lon,
ways with their node coordinates, multipolygon relations with their member ways' coordinates), so
the TypeScript build step can run the same normalisation as the live Overpass path.

    python3 scripts/geodata/extract.py georgia-latest.osm.pbf 44.765,41.675,44.835,41.725 out.jsonl

Needs pyosmium (`pip install osmium`). Ways and relations are kept whole when any of their nodes
lies inside the box, like an Overpass bbox query.
"""
import json
import sys

import osmium

# keys normalizeOverpass looks at; everything else is dropped here already
WAY_KEYS = ("building", "building:part", "highway", "railway", "waterway", "natural", "landuse", "leisure", "amenity")
REL_KEYS = ("building", "building:part", "landuse", "natural", "leisure", "waterway", "amenity")


def wanted(tags, keys):
    return any(k in tags for k in keys)


class Relations(osmium.SimpleHandler):
    """Pass 1: multipolygon relations and the ways they are made of."""

    def __init__(self):
        super().__init__()
        self.rels = []
        self.member_ways = set()

    def relation(self, r):
        tags = {t.k: t.v for t in r.tags}
        if tags.get("type") != "multipolygon" or not wanted(tags, REL_KEYS):
            return
        members = [(m.ref, m.role) for m in r.members if m.type == "w"]
        if not members:
            return
        self.rels.append((r.id, tags, members))
        self.member_ways.update(ref for ref, _ in members)


class Elements(osmium.SimpleHandler):
    """Pass 2 (with node locations): tagged trees, tagged ways, member way geometries."""

    def __init__(self, bbox, member_ways, out):
        super().__init__()
        self.w, self.s, self.e, self.n = bbox
        self.member_ways = member_ways
        self.member_geom = {}
        self.out = out
        self.count = {"node": 0, "way": 0, "relation": 0}

    def inside(self, lon, lat):
        return self.w <= lon <= self.e and self.s <= lat <= self.n

    def node(self, n):
        if n.tags.get("natural") != "tree" or not n.location.valid():
            return
        lon, lat = n.location.lon, n.location.lat
        if not self.inside(lon, lat):
            return
        self.write({"type": "node", "id": n.id, "lat": lat, "lon": lon, "tags": {t.k: t.v for t in n.tags}})
        self.count["node"] += 1

    def way(self, w):
        pts = [(nd.location.lon, nd.location.lat) for nd in w.nodes if nd.location.valid()]
        if w.id in self.member_ways:
            self.member_geom[w.id] = pts
        tags = {t.k: t.v for t in w.tags}
        if len(pts) < 2 or not wanted(tags, WAY_KEYS) or not any(self.inside(x, y) for x, y in pts):
            return
        self.write({"type": "way", "id": w.id, "tags": tags, "geometry": [{"lat": y, "lon": x} for x, y in pts]})
        self.count["way"] += 1

    def write(self, obj):
        self.out.write(json.dumps(obj, separators=(",", ":"), ensure_ascii=False) + "\n")


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    src, bbox_s, dst = sys.argv[1:]
    bbox = [float(v) for v in bbox_s.split(",")]
    rels = Relations()
    rels.apply_file(src)
    with open(dst, "w", encoding="utf-8") as out:
        h = Elements(bbox, rels.member_ways, out)
        h.apply_file(src, locations=True, idx="flex_mem")
        for rid, tags, members in rels.rels:
            ms = [{"type": "way", "role": role, "geometry": [{"lat": y, "lon": x} for x, y in h.member_geom.get(ref, [])]} for ref, role in members]
            if not any(h.inside(p["lon"], p["lat"]) for m in ms for p in m["geometry"]):
                continue
            h.write({"type": "relation", "id": rid, "tags": tags, "members": ms})
            h.count["relation"] += 1
    print(json.dumps({"elements": h.count, "relations_seen": len(rels.rels)}))


if __name__ == "__main__":
    main()
