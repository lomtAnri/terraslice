import type { XY } from "../geo/types";
import { UNIT_METRES, type ParsedFile, type Units } from "../import/types";
import { MAX_ELEMENT_POINTS, MAX_PLAN_ELEMENTS, MAX_PLAN_POINTS, newId, roundPt, type Box, type Plan, type PlanElement, type PlanLayer } from "./model";

/**
 * A CAD drawing (DXF read by lib/import) placed in the plan as editable elements: the drawing's
 * units turned into metres, its layers kept as plan layers, and the whole drawing moved to the view
 * centre (or kept at its coordinates) and turned. Nothing in the file itself is changed.
 */

export interface DrawingPlacement {
  units: Units;
  /** centre the drawing at `center`, use its own x, y as plan metres, or place it by its real coordinates (`geo`) */
  place: "center" | "coordinates" | "geo";
  /** file coordinates (in file units) → plan metres, for place "geo" (through longitude and latitude) */
  geo?: (p: XY) => XY;
  center: XY;
  /** degrees anticlockwise, about the drawing's centre */
  rotation: number;
  /** the file layers to bring in (all when null) */
  layers: string[] | null;
  /** used to name the plan layers: "file · layer" */
  baseName: string;
}

export interface DrawingResult {
  layers: PlanLayer[];
  elements: PlanElement[];
  /** the plan's size limits were reached and part of the drawing was left out */
  cut: boolean;
  /** where the drawing ended up, plan metres */
  box: Box | null;
  /** the drawing's size before placing, metres */
  size: [number, number];
  /** identical shapes drawn twice in the file, left out */
  duplicates: number;
}

const WHITE = /^#f{6}$/i;

export function drawingToPlan(parsed: ParsedFile, plan: Plan, o: DrawingPlacement): DrawingResult {
  const k = UNIT_METRES[o.units];
  const keep = o.layers ? new Set(o.layers) : null;
  const feats = parsed.features.filter((f) => !keep || keep.has(f.layer));
  // the drawing's extent in its own units
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = ([x, y]: XY) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  for (const f of feats) {
    const g = f.geometry;
    if (g.type === "Point") grow(g.coordinates); else if (g.type === "LineString") g.coordinates.forEach(grow); else g.coordinates.forEach((r) => r.forEach(grow));
  }
  const empty = !Number.isFinite(x0);
  const cx = empty ? 0 : (x0 + x1) / 2, cy = empty ? 0 : (y0 + y1) / 2;
  const a = (o.rotation * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
  const geo = o.place === "geo" ? o.geo : undefined;
  const T = ([x, y]: XY): XY => {
    if (geo) return roundPt(geo([x, y]));
    const u = (x - cx) * k, v = (y - cy) * k;
    const rx = u * co - v * si, ry = u * si + v * co;
    return roundPt(o.place === "center" ? [o.center[0] + rx, o.center[1] + ry] : [cx * k + rx, cy * k + ry]);
  };

  const layerColor = new Map(parsed.layers.map((l) => [l.name, l.color]));
  const layers = new Map<string, PlanLayer>();
  const used = new Set(plan.layers.map((l) => l.name));
  const layerFor = (name: string, color: string) => {
    let l = layers.get(name);
    if (!l) {
      let label = `${o.baseName} · ${name}`.slice(0, 80);
      for (let i = 2; used.has(label); i++) label = `${o.baseName} · ${name} (${i})`.slice(0, 80);
      used.add(label);
      l = { id: newId("l"), name: label, visible: true, locked: false, opacity: 1, color };
      layers.set(name, l);
    }
    return l;
  };

  const elements: PlanElement[] = [];
  let points = plan.elements.reduce((s, e) => s + e.pts.length, 0), cut = false;
  const room = (n: number) => {
    if (plan.elements.length + elements.length >= MAX_PLAN_ELEMENTS || points + n > MAX_PLAN_POINTS) { cut = true; return false; }
    points += n; return true;
  };
  const style = (c: string) => ({ stroke: c, width: 0.25, dash: "solid" as const, fill: null, fillOpacity: 0.35, opacity: 1 });

  // the direction of the file's east in the plan: map grids are turned against true north (UTM convergence)
  const turn = (p: XY): number => {
    if (!geo) return o.rotation;
    const a = geo(p), b = geo([p[0] + 1 / k, p[1]]);
    return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  };
  const scaleAt = (p: XY): number => {
    if (!geo) return k;
    const a = geo(p), b = geo([p[0] + 1, p[1]]);
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  };
  // shapes drawn twice on top of each other (common in exported cadastral files) are kept once
  const seen = new Set<string>();
  let duplicates = 0;
  const keyOf = (f: (typeof feats)[number]) => {
    const g = f.geometry;
    const pts: XY[] = g.type === "Point" ? [g.coordinates] : g.type === "LineString" ? g.coordinates : g.coordinates.flat();
    return `${f.layer}|${g.type}|${f.text ?? ""}|${pts.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join(";")}`;
  };

  for (const f of feats) {
    const key = keyOf(f);
    if (seen.has(key)) { duplicates++; continue; }
    seen.add(key);
    const own = f.color ?? layerColor.get(f.layer) ?? "#1f2328";
    const c = WHITE.test(own) ? "#1f2328" : own.toLowerCase();
    const layer = layerFor(f.layer, c);
    const g = f.geometry;
    if (g.type === "Point") {
      if (!room(1)) break;
      if (f.text !== undefined) {
        const size = Math.max(0.01, Math.min(1000, f.textHeight ? f.textHeight * scaleAt(g.coordinates) : 1));
        elements.push({ id: newId(), layer: layer.id, kind: "text", pts: [T(g.coordinates)], text: f.text.slice(0, 500) || "·", size, angle: ((((f.rotation ?? 0) + turn(g.coordinates)) % 360) + 540) % 360 - 180, ...style(c), stroke: null, width: 0, fill: c, fillOpacity: 1 });
      } else elements.push({ id: newId(), layer: layer.id, kind: "circle", pts: [T(g.coordinates)], r: 0.05, ...style(c) });
    } else if (g.type === "LineString") {
      const pts = g.coordinates.map(T);
      const isClosed = pts.length > 3 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
      if (isClosed && pts.length - 1 <= MAX_ELEMENT_POINTS) {
        if (!room(pts.length - 1)) break;
        elements.push({ id: newId(), layer: layer.id, kind: "polygon", pts: pts.slice(0, -1), ...style(c) });
        continue;
      }
      for (let i = 0; i < pts.length - 1; i += MAX_ELEMENT_POINTS - 1) {
        const part = pts.slice(i, i + MAX_ELEMENT_POINTS);
        if (part.length < 2 || !room(part.length)) break;
        elements.push({ id: newId(), layer: layer.id, kind: part.length === 2 ? "line" : "polyline", pts: part, ...style(c) });
      }
    } else {
      for (const r of g.coordinates) {
        // rings may or may not repeat their first point at the end
        const open = r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r.slice(0, -1) : r;
        const pts = open.map(T).slice(0, MAX_ELEMENT_POINTS);
        if (pts.length < 3 || !room(pts.length)) break;
        elements.push({ id: newId(), layer: layer.id, kind: "polygon", pts, ...style(c) });
      }
    }
    if (cut) break;
  }
  const usedLayers = new Set(elements.map((e) => e.layer));
  const newLayers = [...layers.values()].filter((l) => usedLayers.has(l.id)).slice(0, Math.max(0, 200 - plan.layers.length));
  const ok = new Set(newLayers.map((l) => l.id));
  const kept = elements.filter((e) => ok.has(e.layer));
  if (kept.length < elements.length) cut = true;
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (const e of kept) for (const [x, y] of e.pts) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
  return {
    layers: newLayers, elements: kept, cut,
    box: Number.isFinite(bx0) ? [bx0, by0, bx1, by1] : null,
    size: empty ? [0, 0] : [(x1 - x0) * k, (y1 - y0) * k],
    duplicates,
  };
}

/** Counts per file layer, for the import dialog. */
export function layerCounts(parsed: ParsedFile): { name: string; count: number; color?: string; off?: boolean }[] {
  const n = new Map<string, number>();
  for (const f of parsed.features) n.set(f.layer, (n.get(f.layer) ?? 0) + 1);
  const meta = new Map(parsed.layers.map((l) => [l.name, l]));
  return [...n.entries()].map(([name, count]) => ({ name, count, color: meta.get(name)?.color, off: meta.get(name)?.off })).sort((a, b) => a.name.localeCompare(b.name));
}

/** A guess at a DXF's units from its size when the header does not say (an architect's mm drawing is huge in "metres"). */
export function guessUnits(parsed: ParsedFile): { units: Units; stated: boolean } {
  if (parsed.units) return { units: parsed.units, stated: true };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const f of parsed.features) {
    const g = f.geometry;
    const pts: XY[] = g.type === "Point" ? [g.coordinates] : g.type === "LineString" ? g.coordinates : g.coordinates.flat();
    for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  const span = Math.max(x1 - x0, y1 - y0);
  // a site is rarely more than 5 km across: bigger spans are millimetres
  return { units: Number.isFinite(span) && span > 5000 ? "mm" : "m", stated: false };
}
