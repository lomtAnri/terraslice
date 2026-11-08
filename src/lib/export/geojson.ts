import type { Projector } from "../geo/projection";
import type { Scene } from "../geo/scene";
import type { XY } from "../geo/types";

type Geometry =
  | { type: "LineString"; coordinates: number[][] }
  | { type: "Polygon"; coordinates: number[][][] }
  | { type: "Point"; coordinates: number[] };

export interface GeoFeature { type: "Feature"; properties: Record<string, string | number | boolean | null>; geometry: Geometry }

const r7 = (v: number) => Math.round(v * 1e7) / 1e7;

/** Every scene layer as GeoJSON in WGS 84 (closed rings repeated per RFC 7946). */
export function sceneToGeoJson(scene: Scene, proj: Projector, title: string): { type: "FeatureCollection"; name: string; features: GeoFeature[] } {
  const ll = (p: XY) => { const [a, b] = proj.toLngLat(p[0], p[1]); return [r7(a), r7(b)]; };
  const ring = (r: XY[]) => { const c = r.map(ll); c.push(c[0]); return c; };
  const features: GeoFeature[] = [];
  const b = scene.bounds;
  features.push({
    type: "Feature",
    properties: { layer: "boundary", width_m: Math.round(b.maxX - b.minX), height_m: Math.round(b.maxY - b.minY) },
    geometry: { type: "Polygon", coordinates: [ring([[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]])] },
  });
  for (const c of scene.contours) {
    const coords = c.pts.map(ll);
    if (c.closed) coords.push(coords[0]);
    features.push({ type: "Feature", properties: { layer: c.index ? "contour_index" : "contour", elevation: c.elev }, geometry: { type: "LineString", coordinates: coords } });
  }
  const r2 = (v: number) => Math.round(v * 100) / 100;
  for (const bl of [...scene.buildings, ...scene.solids.filter((x) => x.part)])
    features.push({
      type: "Feature",
      properties: {
        layer: bl.part ? "building_part" : "building", id: bl.id, name: bl.name ?? null, type: bl.cls,
        ground_m: r2(bl.ground), min_height_m: r2(bl.minHeight), height_m: r2(bl.minHeight + bl.height), height_tagged: bl.tagged,
      },
      geometry: { type: "Polygon", coordinates: bl.rings.map(ring) },
    });
  for (const l of scene.lines)
    features.push({ type: "Feature", properties: { layer: l.kind, id: l.id, class: l.cls, name: l.name ?? null, bridge: !!l.bridge, tunnel: !!l.tunnel }, geometry: { type: "LineString", coordinates: l.pts.map(ll) } });
  for (const a of scene.areas)
    features.push({ type: "Feature", properties: { layer: a.kind, id: a.id, class: a.cls, name: a.name ?? null }, geometry: { type: "Polygon", coordinates: a.rings.map(ring) } });
  for (const t of scene.trees)
    features.push({ type: "Feature", properties: { layer: "tree", height_m: t.height, ground_m: Math.round(t.z * 100) / 100 }, geometry: { type: "Point", coordinates: ll([t.x, t.y]) } });
  return { type: "FeatureCollection", name: title, features };
}
