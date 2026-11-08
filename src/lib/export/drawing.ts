import type { Scene } from "../geo/scene";
import type { XY } from "../geo/types";
import { niceScaleAtLeast, PAPER_MM, roadStyle, type StyleKey } from "./style";

export interface SheetOptions {
  paper: keyof typeof PAPER_MM | string;
  orientation: "auto" | "portrait" | "landscape";
  /** 1:scale; null fits the area to the sheet */
  scale: number | null;
  /** reserve space for the title block */
  titleBlock: boolean;
}

export interface SheetLayout {
  paperW: number;
  paperH: number;
  frame: { x: number; y: number; w: number; h: number };
  map: { x: number; y: number; w: number; h: number };
  title: { x: number; y: number; w: number; h: number } | null;
  scale: number;
}

export class LayoutError extends Error {}

const MARGIN = 10;
const TITLE_H = 32;

export function layoutSheet(widthM: number, heightM: number, o: SheetOptions): SheetLayout {
  const [pw, ph] = PAPER_MM[o.paper] ?? PAPER_MM.A3;
  const landscape = o.orientation === "landscape" || (o.orientation === "auto" && widthM >= heightM);
  const paperW = landscape ? ph : pw, paperH = landscape ? pw : ph;
  const frame = { x: MARGIN, y: MARGIN, w: paperW - 2 * MARGIN, h: paperH - 2 * MARGIN };
  const titleH = o.titleBlock ? TITLE_H : 0;
  const availW = frame.w - 8, availH = frame.h - titleH - 8;
  const fitScale = Math.max((widthM * 1000) / availW, (heightM * 1000) / availH);
  const scale = o.scale ?? niceScaleAtLeast(fitScale);
  const mapW = (widthM * 1000) / scale, mapH = (heightM * 1000) / scale;
  if (mapW > availW + 0.01 || mapH > availH + 0.01) {
    throw new LayoutError(
      `At 1:${scale} the area is ${Math.round(mapW)} × ${Math.round(mapH)} mm, which does not fit on ${o.paper} (${Math.round(availW)} × ${Math.round(availH)} mm available). Pick a larger sheet or a smaller scale such as 1:${niceScaleAtLeast(fitScale)}.`,
    );
  }
  const map = { x: frame.x + (frame.w - mapW) / 2, y: frame.y + 4 + (availH - mapH) / 2, w: mapW, h: mapH };
  const title = o.titleBlock ? { x: frame.x, y: frame.y + frame.h - titleH, w: frame.w, h: titleH } : null;
  return { paperW, paperH, frame, map, title, scale };
}

export interface DrawPath { style: StyleKey; d: string; fill: boolean }
export interface DrawText { x: number; y: number; angle: number; text: string; size: number; style: StyleKey }
export interface DrawCircle { x: number; y: number; r: number; style: StyleKey }

export interface Drawing {
  paths: DrawPath[];
  texts: DrawText[];
  circles: DrawCircle[];
}

const f2 = (v: number) => (Math.round(v * 100) / 100).toString();

/** Turn the scene into paper-space primitives (mm, y down) inside `map`. */
export function drawScene(scene: Scene, layout: SheetLayout, opts: { boundary: boolean }): Drawing {
  const b = scene.bounds;
  const k = 1000 / layout.scale;
  const ox = layout.map.x, oy = layout.map.y;
  const P = (x: number, y: number) => `${f2(ox + (x - b.minX) * k)} ${f2(oy + (b.maxY - y) * k)}`;
  const line = (pts: XY[], closed: boolean) => "M" + pts.map(([x, y]) => P(x, y)).join("L") + (closed ? "Z" : "");
  const buckets = new Map<StyleKey, { d: string[]; fill: boolean }>();
  const add = (style: StyleKey, d: string, fill = false) => {
    const key = style;
    let bk = buckets.get(key);
    if (!bk) { bk = { d: [], fill }; buckets.set(key, bk); }
    bk.d.push(d);
  };

  for (const a of scene.areas) add(a.kind === "water" ? "water" : "vegetation", a.rings.map((r) => line(r, true)).join(""), true);
  for (const c of scene.contours) add(c.index ? "contourIndex" : "contourMinor", line(c.pts, c.closed));
  const order: StyleKey[] = ["waterways", "paths", "roadMinor", "roadMajor", "railways"];
  for (const l of scene.lines) {
    const st: StyleKey = l.kind === "road" ? roadStyle(l.cls) : l.kind === "railway" ? "railways" : "waterways";
    add(st, line(l.pts, false));
  }
  for (const bl of scene.buildings) add("buildings", bl.rings.map((r) => line(r, true)).join(""), true);
  if (opts.boundary) add("boundary", line([[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]], true));

  const paintOrder: StyleKey[] = ["vegetation", "water", "contourMinor", "contourIndex", ...order, "buildings", "boundary"];
  const paths: DrawPath[] = [];
  for (const st of paintOrder) { const bk = buckets.get(st); if (bk) paths.push({ style: st, d: bk.d.join(""), fill: bk.fill }); }

  const circles: DrawCircle[] = scene.trees.map((t) => ({
    x: ox + (t.x - b.minX) * k, y: oy + (b.maxY - t.y) * k, r: Math.max(0.5, Math.min(4, t.height * 0.35) * k), style: "trees" as StyleKey,
  }));
  const texts: DrawText[] = scene.labels.map((l) => ({
    x: ox + (l.x - b.minX) * k, y: oy + (b.maxY - l.y) * k, angle: l.angle, text: l.text, size: 1.6, style: "contourLabel" as StyleKey,
  }));
  return { paths, texts, circles };
}

/** A pleasant scale-bar length (metres) for a map of the given scale and width. */
export function scaleBarMetres(scale: number, maxMm: number): number {
  const maxM = (maxMm * scale) / 1000;
  const nice = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];
  let best = nice[0];
  for (const v of nice) if (v <= maxM) best = v;
  return best;
}
