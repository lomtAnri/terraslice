import { simplify } from "../geo/contours";
import type { Projector } from "../geo/projection";
import type { Scene } from "../geo/scene";
import type { LngLat, XY } from "../geo/types";
import type { ExportVolume } from "../massing/geo";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const r7 = (v: number) => Math.round(v * 1e7) / 1e7;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Most features of each kind written (Google Earth stays responsive well past these). */
const MAX_BUILDINGS = 25_000;
const MAX_CONTOUR_POINTS = 150_000;

export interface KmlOptions {
  title: string;
  description: string;
  buildings: boolean;
  contours: boolean;
  boundary: boolean;
  contourInterval: number;
}

function ring(pts: LngLat[], alt?: number): string {
  const closed = pts.length && (pts[0][0] !== pts[pts.length - 1][0] || pts[0][1] !== pts[pts.length - 1][1]) ? [...pts, pts[0]] : pts;
  return closed.map(([lng, lat]) => (alt === undefined ? `${r7(lng)},${r7(lat)}` : `${r7(lng)},${r7(lat)},${r1(alt)}`)).join(" ");
}

function polygon(rings: LngLat[][], alt: number, extrude: boolean): string {
  const [outer, ...holes] = rings;
  return `<Polygon>${extrude ? "<extrude>1</extrude>" : ""}<altitudeMode>relativeToGround</altitudeMode>`
    + `<outerBoundaryIs><LinearRing><coordinates>${ring(outer, alt)}</coordinates></LinearRing></outerBoundaryIs>`
    + holes.map((h) => `<innerBoundaryIs><LinearRing><coordinates>${ring(h, alt)}</coordinates></LinearRing></innerBoundaryIs>`).join("")
    + `</Polygon>`;
}

/**
 * KML 2.2 for Google Earth: the area outline, contours draped on the ground, existing buildings
 * and the proposed massing as extruded blocks standing on Google Earth's own terrain.
 */
export function sceneToKml(scene: Scene, proj: Projector, proposed: ExportVolume[], o: KmlOptions): string {
  const ll = (p: XY): LngLat => proj.toLngLat(p[0], p[1]);
  const c = proj.area.center;
  const range = Math.max(proj.area.width, proj.area.height) * 1.6;
  const out: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<kml xmlns="http://www.opengis.net/kml/2.2">`,
    `<Document><name>${esc(o.title)}</name><description>${esc(o.description)}</description><open>1</open>`,
    `<LookAt><longitude>${r7(c[0])}</longitude><latitude>${r7(c[1])}</latitude><altitude>0</altitude><heading>0</heading><tilt>50</tilt><range>${Math.round(range)}</range><altitudeMode>relativeToGround</altitudeMode></LookAt>`,
    `<Style id="boundary"><LineStyle><color>ff2a53e5</color><width>3</width></LineStyle><PolyStyle><fill>0</fill></PolyStyle></Style>`,
    `<Style id="contour"><LineStyle><color>b3375a8a</color><width>1</width></LineStyle></Style>`,
    `<Style id="contour-index"><LineStyle><color>e6234266</color><width>2</width></LineStyle></Style>`,
    `<Style id="building"><LineStyle><color>ff8c8c8c</color><width>1</width></LineStyle><PolyStyle><color>e6f0f0ee</color></PolyStyle></Style>`,
    `<Style id="proposed"><LineStyle><color>ff1f5fe0</color><width>2</width></LineStyle><PolyStyle><color>d9337fee</color></PolyStyle></Style>`,
  ];
  if (o.boundary) {
    out.push(`<Placemark><name>Area boundary</name><styleUrl>#boundary</styleUrl><LineString><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><coordinates>${ring(proj.cornersLngLat())}</coordinates></LineString></Placemark>`);
  }
  if (o.contours && scene.contours.length) {
    out.push(`<Folder><name>Contours (${o.contourInterval} m)</name><open>0</open>`);
    const total = scene.contours.reduce((n, l) => n + l.pts.length, 0);
    let tol = 0.5;
    const simplified = () => scene.contours.map((l) => ({ l, pts: simplify(l.pts, tol) }));
    let lines = simplified();
    while (lines.reduce((n, x) => n + x.pts.length, 0) > MAX_CONTOUR_POINTS && total > MAX_CONTOUR_POINTS && tol < 50) { tol *= 2; lines = simplified(); }
    for (const { l, pts } of lines) {
      if (pts.length < 2) continue;
      const coords = (l.closed ? [...pts, pts[0]] : pts).map((p) => { const [lng, lat] = ll(p); return `${r7(lng)},${r7(lat)}`; }).join(" ");
      out.push(`<Placemark><name>${r1(l.elev)} m</name><styleUrl>#${l.index ? "contour-index" : "contour"}</styleUrl><LineString><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><coordinates>${coords}</coordinates></LineString></Placemark>`);
    }
    out.push(`</Folder>`);
  }
  if (o.buildings && scene.solids.length) {
    out.push(`<Folder><name>Buildings</name><open>0</open>`);
    for (const b of scene.solids.slice(0, MAX_BUILDINGS)) {
      if (!b.rings.length || b.rings[0].length < 3) continue;
      // KML extrudes down to the ground, so a piece's top is given as its height above ground
      const top = b.base - b.ground + b.height;
      const name = b.name ? esc(b.name) : "Building";
      out.push(`<Placemark><name>${name}</name><description>${r1(b.height)} m tall</description><styleUrl>#building</styleUrl>${polygon(b.rings.map((r) => r.map(ll)), top, true)}</Placemark>`);
    }
    out.push(`</Folder>`);
  }
  if (proposed.length) {
    out.push(`<Folder><name>Proposed massing</name><open>1</open>`);
    for (const v of proposed) {
      out.push(`<Placemark><name>${esc(v.name)}</name><description>${v.floors} floor${v.floors === 1 ? "" : "s"}, ${r1(v.height)} m</description><styleUrl>#proposed</styleUrl>${polygon([v.ll], v.base + v.height, true)}</Placemark>`);
    }
    out.push(`</Folder>`);
  }
  out.push(`</Document>`, `</kml>`);
  return out.join("\n") + "\n";
}
