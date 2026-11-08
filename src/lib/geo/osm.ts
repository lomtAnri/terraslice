import type { FeatureKind, LngLat, OsmFeature } from "./types";

export const OSM_LAYERS = ["buildings", "roads", "railways", "waterways", "water", "vegetation", "trees", "landuse"] as const;
export type OsmLayer = (typeof OSM_LAYERS)[number];

const ROAD = "motorway|motorway_link|trunk|trunk_link|primary|primary_link|secondary|secondary_link|tertiary|tertiary_link|unclassified|residential|living_street|service|pedestrian|road|busway|track|footway|path|cycleway|steps|bridleway";
const RAIL = "rail|light_rail|subway|tram|narrow_gauge|monorail|funicular|preserved";
const WATERWAY = "river|stream|canal|ditch|drain|brook";
const LANDUSE_AMENITY = "school|university|college|kindergarten|hospital|clinic|place_of_worship|marketplace|parking|townhall|library|community_centre|police|fire_station";
/** land cover kept as vegetation (drawn as woods, parks and grass); every other landuse is land use */
const VEG = new Set(["forest", "grass", "meadow", "orchard", "vineyard", "recreation_ground", "village_green", "wood", "scrub", "grassland", "heath", "park", "garden"]);

/** Overpass QL for a bbox [west, south, east, north] and the requested layers. */
export function overpassQuery(bbox: [number, number, number, number], layers: readonly OsmLayer[], timeout = 50): string {
  const [w, s, e, n] = bbox;
  const parts: string[] = [];
  if (layers.includes("buildings"))
    parts.push(
      'way["building"];', 'relation["building"]["type"="multipolygon"];',
      'way["building:part"];', 'relation["building:part"]["type"="multipolygon"];',
    );
  if (layers.includes("roads")) parts.push(`way["highway"~"^(${ROAD})$"];`);
  if (layers.includes("railways")) parts.push(`way["railway"~"^(${RAIL})$"];`);
  if (layers.includes("waterways")) parts.push(`way["waterway"~"^(${WATERWAY})$"];`);
  if (layers.includes("water"))
    parts.push(
      'way["natural"="water"];', 'relation["natural"="water"];', 'way["landuse"~"^(reservoir|basin)$"];',
      'way["waterway"="riverbank"];', 'relation["waterway"="riverbank"];',
    );
  if (layers.includes("vegetation"))
    parts.push(
      'way["landuse"~"^(forest|grass|meadow|orchard|vineyard|recreation_ground|village_green)$"];',
      'relation["landuse"~"^(forest|meadow)$"];', 'way["natural"~"^(wood|scrub|grassland|heath)$"];',
      'relation["natural"="wood"];', 'way["leisure"~"^(park|garden)$"];',
    );
  if (layers.includes("trees")) parts.push('node["natural"="tree"];', 'way["natural"="tree_row"];');
  if (layers.includes("landuse"))
    parts.push(
      'way["landuse"];', 'relation["landuse"]["type"="multipolygon"];',
      `way["amenity"~"^(${LANDUSE_AMENITY})$"];`, 'way["leisure"~"^(pitch|playground|sports_centre|stadium|track)$"];',
    );
  const f = (v: number) => v.toFixed(7);
  return `[out:json][timeout:${timeout}][maxsize:536870912][bbox:${f(s)},${f(w)},${f(n)},${f(e)}];(${parts.join("")});out geom qt;`;
}

interface OverpassGeomPoint { lat: number; lon: number }
interface OverpassMember { type: string; role: string; geometry?: OverpassGeomPoint[] }
export interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: (OverpassGeomPoint | null)[];
  members?: OverpassMember[];
}

/** "12", "12 m", "12.5m", "40'" → metres. */
export function parseLength(v: string | undefined): number | undefined {
  if (!v) return undefined;
  const s = v.split(";")[0].trim().replace(",", ".");
  const ft = /^(\d+(?:\.\d+)?)\s*(?:ft|')$/i.exec(s);
  if (ft) return +ft[1] * 0.3048;
  const m = /^(-?\d+(?:\.\d+)?)\s*(?:m|meters?|metres?)?$/i.exec(s);
  if (!m) return undefined;
  const n = +m[1];
  return Number.isFinite(n) ? n : undefined;
}

function parseNum(v: string | undefined): number | undefined {
  if (!v) return undefined;
  const n = parseFloat(v.split(";")[0].replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
}

function classify(tags: Record<string, string>): { kind: FeatureKind; cls: string; part?: boolean } | null {
  const part = tags["building:part"];
  if (part && part !== "no" && (!tags.building || tags.building === "no")) return { kind: "building", cls: part === "yes" ? "part" : part, part: true };
  if (tags.building && tags.building !== "no") return { kind: "building", cls: tags.building };
  if (tags.natural === "tree" || tags.natural === "tree_row") return { kind: "tree", cls: tags.natural === "tree_row" ? "row" : "tree" };
  if (tags.highway) return { kind: "road", cls: tags.highway };
  if (tags.railway) return { kind: "railway", cls: tags.railway };
  if (tags.natural === "water" || tags.landuse === "reservoir" || tags.landuse === "basin" || tags.waterway === "riverbank")
    return { kind: "water", cls: tags.water || tags.natural || tags.landuse || "water" };
  if (tags.waterway) return { kind: "waterway", cls: tags.waterway };
  const veg = [tags.landuse, tags.natural, tags.leisure].find((v) => v && VEG.has(v));
  if (veg) return { kind: "vegetation", cls: veg === "wood" ? "forest" : veg };
  if (tags.landuse) return { kind: "landuse", cls: tags.landuse };
  if (tags.amenity && new RegExp(`^(${LANDUSE_AMENITY})$`).test(tags.amenity)) return { kind: "landuse", cls: tags.amenity };
  if (tags.leisure && /^(pitch|playground|sports_centre|stadium|track)$/.test(tags.leisure)) return { kind: "landuse", cls: tags.leisure };
  if (tags.natural && /^(wood|scrub|grassland|heath)$/.test(tags.natural)) return { kind: "vegetation", cls: tags.natural === "wood" ? "forest" : tags.natural };
  return null;
}

const AREA_KINDS: FeatureKind[] = ["building", "water", "vegetation", "landuse"];

const pt = (g: OverpassGeomPoint): LngLat => [g.lon, g.lat];
const same = (a: LngLat, b: LngLat) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;

/** Join member way geometries into closed rings (open leftovers are dropped). */
export function assembleRings(parts: LngLat[][]): LngLat[][] {
  const pool = parts.filter((p) => p.length >= 2).map((p) => [...p]);
  const rings: LngLat[][] = [];
  while (pool.length) {
    let ring = pool.shift()!;
    let grew = true;
    while (!same(ring[0], ring[ring.length - 1]) && grew) {
      grew = false;
      for (let k = 0; k < pool.length; k++) {
        const p = pool[k];
        const end = ring[ring.length - 1];
        if (same(end, p[0])) ring = ring.concat(p.slice(1));
        else if (same(end, p[p.length - 1])) ring = ring.concat([...p].reverse().slice(1));
        else if (same(ring[0], p[p.length - 1])) ring = p.slice(0, -1).concat(ring);
        else if (same(ring[0], p[0])) ring = [...p].reverse().slice(0, -1).concat(ring);
        else continue;
        pool.splice(k, 1);
        grew = true;
        break;
      }
    }
    if (ring.length >= 4 && same(ring[0], ring[ring.length - 1])) rings.push(ring.slice(0, -1));
  }
  return rings;
}

function ringContains(r: LngLat[], p: LngLat): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Convert raw Overpass elements to normalised features. */
export function normalizeOverpass(elements: OverpassElement[]): OsmFeature[] {
  const out: OsmFeature[] = [];
  for (const el of elements) {
    const tags = el.tags || {};
    const c = classify(tags);
    if (!c) continue;
    const base: Omit<OsmFeature, "geom"> = { id: el.type[0] + el.id, kind: c.kind, cls: c.cls };
    if (tags.name) base.name = tags.name;
    if (c.kind === "building") {
      const h = parseLength(tags.height) ?? parseLength(tags["building:height"]);
      const mh = parseLength(tags.min_height) ?? parseLength(tags["building:min_height"]);
      const lv = parseNum(tags["building:levels"]);
      const ml = parseNum(tags["building:min_level"]);
      if (h !== undefined && h > 0 && h < 1000) base.height = h;
      if (mh !== undefined && mh > 0 && mh < 1000) base.minHeight = mh;
      if (lv !== undefined && lv > 0 && lv < 300) base.levels = lv;
      if (ml !== undefined && ml > 0 && ml < 300) base.minLevel = ml;
      if (c.part) base.part = true;
      const use = tags["building:use"] || tags.amenity || (tags.shop ? "retail" : undefined) || (tags.office ? "office" : undefined) || (tags.tourism && /hotel|hostel|guest_house|motel/.test(tags.tourism) ? "hotel" : undefined);
      if (use) base.use = use;
      const y = /\b(1[0-9]{3}|20[0-9]{2})\b/.exec(tags.start_date || tags["building:start_date"] || tags.year_of_construction || "");
      if (y) base.year = Number(y[1]);
    }
    if (c.kind === "road" || c.kind === "railway") {
      // boardwalks and low-water crossings stay on the ground; covered roads open at the side are not tunnels
      if (tags.bridge && !["no", "boardwalk", "low_water_crossing"].includes(tags.bridge)) base.bridge = true;
      else if (tags.tunnel && !["no", "avalanche_protector"].includes(tags.tunnel)) base.tunnel = true;
      const ly = parseNum(tags.layer);
      if (ly !== undefined && Math.round(ly) !== 0 && Math.abs(ly) <= 10) base.layer = Math.round(ly);
      const wd = parseLength(tags.width);
      if (wd !== undefined && wd >= 1.5 && wd <= 80) base.width = wd;
      const ln = parseNum(tags.lanes);
      if (ln !== undefined && ln >= 1 && ln <= 16) base.lanes = Math.round(ln);
      if (tags.oneway === "yes" || tags.oneway === "-1" || tags.oneway === "true" || tags.oneway === "1") base.oneway = true;
      if (base.bridge && tags["bridge:structure"]) base.structure = tags["bridge:structure"];
    }
    if (c.kind === "tree") {
      const h = parseLength(tags.height);
      if (h !== undefined && h > 0 && h < 150) base.height = h;
    }
    if (el.type === "node") {
      if (el.lat === undefined || el.lon === undefined) continue;
      out.push({ ...base, geom: { type: "Point", coordinates: [el.lon, el.lat] } });
    } else if (el.type === "way") {
      const g = (el.geometry || []).filter((p): p is OverpassGeomPoint => !!p).map(pt);
      if (g.length < 2) continue;
      const closed = g.length >= 4 && same(g[0], g[g.length - 1]);
      if (AREA_KINDS.includes(c.kind)) {
        if (!closed) continue;
        out.push({ ...base, geom: { type: "Polygon", coordinates: [g.slice(0, -1)] } });
      } else {
        out.push({ ...base, geom: { type: "LineString", coordinates: g } });
      }
    } else if (el.type === "relation") {
      const outers: LngLat[][] = [], inners: LngLat[][] = [];
      for (const m of el.members || []) {
        if (m.type !== "way" || !m.geometry) continue;
        const g = m.geometry.filter((p): p is OverpassGeomPoint => !!p).map(pt);
        (m.role === "inner" ? inners : outers).push(g);
      }
      const outerRings = assembleRings(outers);
      const innerRings = assembleRings(inners);
      if (!outerRings.length) continue;
      const polys: LngLat[][][] = outerRings.map((r) => [r]);
      for (const h of innerRings) {
        const owner = polys.find((p) => ringContains(p[0], h[0]));
        if (owner) owner.push(h);
      }
      out.push({ ...base, geom: polys.length === 1 ? { type: "Polygon", coordinates: polys[0] } : { type: "MultiPolygon", coordinates: polys } });
    }
  }
  return out;
}

/** Height of a building (top above ground) in metres, from tags or the given defaults. */
export function buildingHeight(f: Pick<OsmFeature, "height" | "levels" | "minLevel">, levelHeight: number, defaultHeight: number): number {
  if (f.height) return f.height;
  // building:levels counts the levels of this part above its own bottom
  if (f.levels) return Math.max(2.5, ((f.minLevel ?? 0) + f.levels) * levelHeight);
  return Math.max(defaultHeight, (f.minLevel ?? 0) * levelHeight + 2.5);
}

/** Height of the underside of a building part above ground (0 for ordinary buildings). */
export function buildingMinHeight(f: Pick<OsmFeature, "minHeight" | "minLevel">, levelHeight: number): number {
  if (f.minHeight) return f.minHeight;
  if (f.minLevel) return f.minLevel * levelHeight;
  return 0;
}
