import { emptyGrid, pixelWindow, type DemGrid } from "@/lib/geo/dem";
import { pxToLng, pyToLat, pickDemZoom } from "@/lib/geo/mercator";
import { Projector } from "@/lib/geo/projection";
import type { Area, LngLat, OsmFeature } from "@/lib/geo/types";

export const AREA: Area = { center: [44.8, 41.7], width: 800, height: 600 };

/** A smooth hill (peak 80 m above a 500 m plain tilted 2 % to the east), sampled like a Terrarium mosaic. */
export function hillHeight(x: number, y: number): number {
  const r2 = (x - 50) ** 2 + (y + 20) ** 2;
  return 500 + 80 * Math.exp(-r2 / (2 * 180 ** 2)) + 0.02 * x;
}

export function syntheticGrid(area: Area = AREA, z?: number, f: (x: number, y: number) => number = hillHeight): DemGrid {
  const proj = new Projector(area);
  const zoom = z ?? pickDemZoom(area.center[1], Math.max(area.width, area.height));
  const g = emptyGrid(zoom, pixelWindow(proj.cornersLngLat(), zoom, 12));
  for (let j = 0; j < g.height; j++) for (let i = 0; i < g.width; i++) {
    const [x, y] = proj.toLocal(pxToLng(g.x0 + i + 0.5, zoom), pyToLat(g.y0 + j + 0.5, zoom));
    g.data[j * g.width + i] = f(x, y);
  }
  return g;
}

/** Lon/lat of a local offset (metres) from the area centre. */
export function at(dx: number, dy: number, area: Area = AREA): LngLat {
  return new Projector(area).toLngLat(dx, dy);
}

const rect = (x0: number, y0: number, x1: number, y1: number): LngLat[] => [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)];

export function syntheticFeatures(): OsmFeature[] {
  return [
    { id: "w1", kind: "building", cls: "house", name: "Test house", height: 12, geom: { type: "Polygon", coordinates: [rect(-10, -15, 10, 15)] } },
    { id: "w2", kind: "building", cls: "yes", levels: 4, geom: { type: "Polygon", coordinates: [rect(100, 100, 160, 140), rect(120, 110, 140, 130)] } },
    { id: "w3", kind: "building", cls: "yes", geom: { type: "Polygon", coordinates: [rect(-200, 120, -170, 150)] } },
    { id: "w9", kind: "building", cls: "yes", geom: { type: "Polygon", coordinates: [rect(900, 900, 920, 920)] } },
    { id: "w4", kind: "road", cls: "primary", name: "Main Street", geom: { type: "LineString", coordinates: [at(-600, 40), at(0, 30), at(600, 20)] } },
    { id: "w5", kind: "road", cls: "footway", geom: { type: "LineString", coordinates: [at(-100, -250), at(-100, 250)] } },
    { id: "w6", kind: "railway", cls: "rail", geom: { type: "LineString", coordinates: [at(-500, -200), at(500, -180)] } },
    { id: "w7", kind: "waterway", cls: "river", name: "Mtkvari", geom: { type: "LineString", coordinates: [at(250, -400), at(260, 0), at(240, 400)] } },
    { id: "w8", kind: "water", cls: "pond", geom: { type: "Polygon", coordinates: [rect(300, -100, 360, -60)] } },
    { id: "r1", kind: "vegetation", cls: "forest", geom: { type: "MultiPolygon", coordinates: [[rect(-390, -290, -250, -150)], [rect(-390, 200, -300, 400)]] } },
    { id: "n1", kind: "tree", cls: "tree", height: 10, geom: { type: "Point", coordinates: at(30, 5) } },
    { id: "n2", kind: "tree", cls: "tree", geom: { type: "Point", coordinates: at(-60, 60) } },
  ];
}
