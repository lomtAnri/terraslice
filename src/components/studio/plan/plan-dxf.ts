import { Projector } from "@/lib/geo/projection";
import type { LngLat, XY } from "@/lib/geo/types";
import { DxfWriter, dxfText } from "@/lib/export/dxf";
import type { Plan } from "@/lib/plan/model";
import { sheetContent, sheetGeometry, type SheetGeometry } from "@/lib/plan/sheet";
import type { UnderlayGroup, UnderText } from "./render";
import { drawingLayers, type VLayer } from "./vector";

/**
 * The site plan as a DXF drawing in real-world metres: every line, outline, hatch and text of the
 * drawing view on one CAD layer per plan layer (and per surroundings category). Coordinates are
 * UTM eastings and northings when the plan is placed on the map, else the plan's own metres.
 * Fills become closed outlines (R12 DXF has no solid fills); placed pictures are left out.
 */

/** The drawing at 1 mm per metre around the plan origin, so paper millimetres are ground metres (y flipped). */
function groundGeometry(plan: Plan): SheetGeometry {
  const g = sheetGeometry(plan.sheet, sheetContent(plan, null));
  return { ...g, scale: 1000, frame: { x: -1e7, y: -1e7, w: 2e7, h: 2e7 }, center: [0, 0], fits: true };
}

/** Points of an SVG path made of M, L, C and Z (Béziers flattened), one list per subpath. */
export function pathPolylines(d: string): { pts: XY[]; closed: boolean }[] {
  const out: { pts: XY[]; closed: boolean }[] = [];
  const tok = d.match(/[MLCZ]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? [];
  let cur: { pts: XY[]; closed: boolean } | null = null, cmd = "", i = 0;
  const num = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/^[MLCZ]$/i.test(tok[i])) cmd = tok[i++].toUpperCase();
    if (cmd === "Z") { if (cur) cur.closed = true; cur = null; continue; }
    if (cmd === "M") { cur = { pts: [[num(), num()]], closed: false }; out.push(cur); cmd = "L"; continue; }
    if (!cur) { cur = { pts: [[0, 0]], closed: false }; out.push(cur); }
    if (cmd === "L") cur.pts.push([num(), num()]);
    else if (cmd === "C") {
      const p0 = cur.pts[cur.pts.length - 1], p1: XY = [num(), num()], p2: XY = [num(), num()], p3: XY = [num(), num()];
      for (let k = 1; k <= 8; k++) {
        const t = k / 8, u = 1 - t;
        cur.pts.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
      }
    } else i++;
  }
  return out.filter((p) => p.pts.length >= 2);
}

const ACI: [number, number, number, number][] = [
  [1, 255, 0, 0], [2, 255, 255, 0], [3, 0, 255, 0], [4, 0, 255, 255], [5, 0, 0, 255], [6, 255, 0, 255],
  [7, 0, 0, 0], [8, 128, 128, 128], [9, 192, 192, 192], [30, 255, 127, 0],
];

/** The nearest AutoCAD colour index to a #rrggbb colour (7 = black on white paper). */
export function aciOf(hex: string | null | undefined): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return 7;
  const v = parseInt(m[1], 16), r = v >> 16, g = (v >> 8) & 255, b = v & 255;
  // very light colours would vanish on white paper: draw them grey
  if (r > 225 && g > 225 && b > 225) return 9;
  let best = 7, bd = Infinity;
  for (const [n, R, G, B] of ACI) { const d = (r - R) ** 2 * 0.3 + (g - G) ** 2 * 0.59 + (b - B) ** 2 * 0.11; if (d < bd) { bd = d; best = n; } }
  return best;
}

export interface PlanDxf { data: Uint8Array; crs: string; entities: number }

export function planToDxf(plan: Plan, groups: UnderlayGroup[], texts: UnderText[], origin: LngLat | null, title: string): PlanDxf {
  const layers: VLayer[] = drawingLayers(groundGeometry(plan), plan, groups, texts);
  let out: (x: number, y: number) => XY = (x, y) => [x, y];
  let crs = "Plan metres (no map position)";
  if (origin) {
    const p = new Projector({ center: origin, width: 1000, height: 1000 });
    out = p.output("utm");
    crs = p.describe("utm");
  }
  // grid convergence: text turns with the output frame
  const a = out(0, 0), b = out(100, 0);
  const turn = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  const P = ([x, y]: XY): XY => out(x, -y);
  const w = new DxfWriter();
  let entities = 0;
  for (const L of layers) {
    const first = L.items.find((it) => it.t === "path" && (it.s.stroke || it.s.fill));
    const colour = first?.t === "path" ? (first.s.stroke ?? first.s.fill) : null;
    const name = w.layer(L.name, aciOf(colour));
    for (const it of L.items) {
      if (it.t === "path") {
        for (const sp of pathPolylines(it.d)) { w.polyline(name, sp.pts.map(P), sp.closed); entities++; }
      } else if (it.t === "text" && it.text.trim()) {
        w.text(name, P([it.x, it.y]), it.size * 0.7, dxfText(it.text), (it.angle ?? 0) + turn, it.align ?? "left", false);
        entities++;
      }
    }
  }
  const data = new TextEncoder().encode(w.toString(`${title} - site plan. Coordinates: ${crs}. Made with Terraslice.`));
  return { data, crs, entities };
}
