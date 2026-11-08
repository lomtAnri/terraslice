import type { SectionProfile } from "../geo/section";
import { sectionDatum, sectionY } from "../geo/section";
import { formatElevation } from "../geo/scene";
import type { XY } from "../geo/types";
import { DxfWriter, dxfText } from "./dxf";
import { newSheet } from "./pdf";
import { ATTRIBUTION, niceScaleAtLeast, PAPER_MM } from "./style";

/** Section geometry in drawing units: x = distance (m), y = elevation (m, exaggerated around the datum). */
export interface SectionDrawing {
  datum: number;
  top: number;
  ground: XY[];
  cuts: XY[][];
  behind: XY[][];
  trees: { x: number; y: number; h: number; r: number; behind: boolean }[];
  water: XY[][];
  vegetation: { x0: number; x1: number; y0: number; y1: number }[];
  crossings: { x: number; y: number; label: string }[];
  /** horizontal grid lines: real elevation and its drawing y */
  levels: { z: number; y: number }[];
  distances: number[];
}

const niceStep = (span: number, target: number) => {
  const raw = span / target;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
};

const KIND_LABEL: Record<string, string> = { road: "road", railway: "railway", waterway: "watercourse" };

export function drawSection(p: SectionProfile): SectionDrawing {
  const datum = sectionDatum(p);
  const Y = (z: number) => sectionY(p, datum, z);
  const ground: XY[] = p.samples.map((s) => [s.d, Y(s.z)]);
  const zAt = (d: number) => {
    const s = p.samples;
    const k = Math.max(0, Math.min(s.length - 2, Math.floor((d / p.length) * (s.length - 1))));
    const t = (d - s[k].d) / Math.max(1e-9, s[k + 1].d - s[k].d);
    return s[k].z + Math.max(0, Math.min(1, t)) * (s[k + 1].z - s[k].z);
  };
  const box = (x0: number, x1: number, z0: number, z1: number): XY[] => [[x0, Y(z0)], [x1, Y(z0)], [x1, Y(z1)], [x0, Y(z1)]];
  const cuts = p.cuts.map((c) => box(c.d0, c.d1, c.raised ? c.base : Math.min(c.base, zAt(c.d0), zAt(c.d1)), c.top));
  const behind = p.behind.map((c) => box(c.d0, c.d1, c.base, c.top));
  const trees = p.trees.map((t) => ({ x: t.d, y: Y(t.z), h: t.height * p.exaggeration, r: Math.max(1.5, t.height * 0.35), behind: t.depth > 3 }));
  const water = p.water.map((w) => {
    const pts: XY[] = [[w.d0, Y(w.z)], [w.d1, Y(w.z)]];
    for (let k = p.samples.length - 1; k >= 0; k--) { const s = p.samples[k]; if (s.d >= w.d0 && s.d <= w.d1) pts.push([s.d, Y(s.z)]); }
    return pts;
  });
  const vegetation = p.vegetation
    .filter((v) => v.cls === "forest" || v.cls === "wood" || v.cls === "orchard" || v.cls === "scrub")
    .map((v) => ({ x0: v.d0, x1: v.d1, y0: Y(zAt((v.d0 + v.d1) / 2)), y1: Y(zAt((v.d0 + v.d1) / 2) + (v.cls === "scrub" ? 3 : 15)) }));
  const crossings = p.crossings.map((c) => ({ x: c.d, y: Y(c.z ?? zAt(c.d)), label: c.name ? `${c.name}` : KIND_LABEL[c.kind] ?? c.kind }));
  let top = Math.max(...ground.map((g) => g[1]));
  for (const r of [...cuts, ...behind]) for (const q of r) top = Math.max(top, q[1]);
  for (const t of trees) top = Math.max(top, t.y + t.h);
  const realTop = datum + (top - datum) / p.exaggeration;
  const step = niceStep(Math.max(1, realTop - datum), 6);
  const levels: { z: number; y: number }[] = [];
  for (let z = Math.ceil(datum / step) * step; z <= realTop + 1e-9; z += step) levels.push({ z, y: Y(z) });
  const dStep = niceStep(p.length, 10);
  const distances: number[] = [];
  for (let x = 0; x <= p.length + 1e-9; x += dStep) distances.push(x);
  return { datum, top, ground, cuts, behind, trees, water, vegetation, crossings, levels, distances };
}

/** DXF of the section in metres (x = distance along the line, y = elevation). */
export function sectionToDxf(p: SectionProfile, comment: string): string {
  const d = drawSection(p);
  const w = new DxfWriter();
  const L = {
    ground: w.layer("SECTION_GROUND", 33), cut: w.layer("SECTION_BUILDINGS_CUT", 7), elev: w.layer("SECTION_BUILDINGS_ELEV", 8),
    trees: w.layer("SECTION_TREES", 94), water: w.layer("SECTION_WATER", 5), veg: w.layer("SECTION_VEGETATION", 3),
    grid: w.layer("SECTION_GRID", 9), text: w.layer("SECTION_TEXT", 7),
  };
  const th = Math.max(0.5, Math.min(5, p.length / 120));
  w.polyline(L.ground, d.ground, false);
  for (const r of d.behind) w.polyline(L.elev, r, true);
  for (const r of d.cuts) w.polyline(L.cut, r, true);
  for (const r of d.water) w.polyline(L.water, r, true);
  for (const v of d.vegetation) w.polyline(L.veg, [[v.x0, v.y0], [v.x1, v.y0], [v.x1, v.y1], [v.x0, v.y1]], true);
  for (const t of d.trees) { w.line(L.trees, [t.x, t.y], [t.x, t.y + t.h * 0.6]); w.circle(L.trees, [t.x, t.y + t.h - t.r], t.r); }
  w.line(L.grid, [0, d.datum], [p.length, d.datum]);
  for (const lv of d.levels) {
    w.line(L.grid, [-th * 1.5, lv.y], [0, lv.y]);
    w.text(L.text, [-th * 2, lv.y], th * 0.8, formatElevation(Math.round(lv.z * 100) / 100), 0, "right");
  }
  for (const x of d.distances) {
    w.line(L.grid, [x, d.datum], [x, d.datum - th]);
    w.text(L.text, [x, d.datum - th * 2.2], th * 0.8, `${Math.round(x)}`, 0, "center");
  }
  for (const c of d.crossings) { w.line(L.grid, [c.x, c.y], [c.x, c.y + th * 3]); w.text(L.text, [c.x, c.y + th * 3.8], th * 0.7, dxfText(c.label), 90, "left"); }
  w.text(L.text, [0, d.top + th * 3], th * 1.6, dxfText(`Section ${p.name}-${p.name}'`), 0, "left", false);
  w.text(L.text, [0, d.top + th * 1.2], th * 0.8, `Length ${p.length.toFixed(1)} m  ·  vertical exaggeration ${p.exaggeration}x  ·  datum ${formatElevation(d.datum)} m`, 0, "left", false);
  return w.toString(comment);
}

/** Paper layout for a section at scale (horizontal); vertical scale = horizontal × exaggeration. */
function sectionLayout(p: SectionProfile, d: SectionDrawing, paper: string, scale: number | null) {
  const [a, b] = PAPER_MM[paper] ?? PAPER_MM.A3;
  const W = Math.max(a, b), H = Math.min(a, b);
  const availW = W - 2 * 10 - 30, availH = H - 2 * 10 - 46;
  const spanY = Math.max(1, d.top - d.datum);
  const fit = Math.max((p.length * 1000) / availW, (spanY * 1000) / availH);
  const s = scale && scale >= fit ? scale : niceScaleAtLeast(fit);
  return { W, H, scale: s, k: 1000 / s, ox: 10 + 26, oy: H - 10 - 22 };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** SVG of the section on a landscape sheet. */
export function sectionToSvg(p: SectionProfile, o: { paper: string; scale: number | null; title: string }): string {
  const d = drawSection(p);
  const lay = sectionLayout(p, d, o.paper, o.scale);
  const X = (x: number) => (lay.ox + x * lay.k).toFixed(2);
  const Yp = (y: number) => (lay.oy - (y - d.datum) * lay.k).toFixed(2);
  const path = (pts: XY[], close: boolean) => "M" + pts.map(([x, y]) => `${X(x)} ${Yp(y)}`).join("L") + (close ? "Z" : "");
  const parts: string[] = [];
  const groundFill = [...d.ground, [p.length, d.datum] as XY, [0, d.datum] as XY];
  parts.push(`<g id="SECTION_GRIDLINES">${d.levels.map((lv) => `<line x1="${X(0)}" y1="${Yp(lv.y)}" x2="${X(p.length)}" y2="${Yp(lv.y)}" stroke="#d5d8dc" stroke-width="0.1"/>`).join("")}</g>`);
  // things behind the cut first, so the cut ground hides what is below it
  if (d.behind.length) parts.push(`<g id="SECTION_BUILDINGS_ELEV">${d.behind.map((r) => `<path d="${path(r, true)}" fill="#f4f5f6" stroke="#9aa0a8" stroke-width="0.18"/>`).join("")}</g>`);
  const farTrees = d.trees.filter((t) => t.behind), nearTrees = d.trees.filter((t) => !t.behind);
  const treeSvg = (ts: typeof d.trees) => ts
    .map((t) => `<line x1="${X(t.x)}" y1="${Yp(t.y)}" x2="${X(t.x)}" y2="${Yp(t.y + t.h * 0.6)}" stroke="#6b5a3e" stroke-width="0.25"/><circle cx="${X(t.x)}" cy="${Yp(t.y + t.h - t.r)}" r="${(t.r * lay.k).toFixed(2)}" fill="${t.behind ? "#e6efe0" : "#cfe3c3"}" stroke="#4f8a3a" stroke-width="0.15"/>`)
    .join("");
  if (farTrees.length) parts.push(`<g id="SECTION_TREES_ELEV">${treeSvg(farTrees)}</g>`);
  parts.push(`<g id="SECTION_GROUND"><path d="${path(groundFill, true)}" fill="#efe4d6" stroke="none"/><path d="${path(d.ground, false)}" fill="none" stroke="#5b3a1d" stroke-width="0.5" stroke-linejoin="round"/></g>`);
  if (d.vegetation.length) parts.push(`<g id="SECTION_VEGETATION">${d.vegetation.map((v) => `<path d="${path([[v.x0, v.y0], [v.x1, v.y0], [v.x1, v.y1], [v.x0, v.y1]], true)}" fill="#e3eedb" stroke="#8fb27a" stroke-width="0.15"/>`).join("")}</g>`);
  if (d.water.length) parts.push(`<g id="SECTION_WATER">${d.water.map((r) => `<path d="${path(r, true)}" fill="#cfe3f6" stroke="#3c7fc0" stroke-width="0.25"/>`).join("")}</g>`);
  if (nearTrees.length) parts.push(`<g id="SECTION_TREES">${treeSvg(nearTrees)}</g>`);
  if (d.cuts.length) parts.push(`<g id="SECTION_BUILDINGS_CUT">${d.cuts.map((r) => `<path d="${path(r, true)}" fill="#30343a" stroke="#1d1f23" stroke-width="0.35"/>`).join("")}</g>`);
  const axis: string[] = [`<line x1="${X(0)}" y1="${Yp(d.datum)}" x2="${X(p.length)}" y2="${Yp(d.datum)}" stroke="#1d1f23" stroke-width="0.25"/>`];
  for (const lv of d.levels) {
    axis.push(`<line x1="${X(0)}" y1="${Yp(lv.y)}" x2="${(+X(0) - 2).toFixed(2)}" y2="${Yp(lv.y)}" stroke="#1d1f23" stroke-width="0.2"/>`);
    axis.push(`<text x="${(+X(0) - 3).toFixed(2)}" y="${Yp(lv.y)}" text-anchor="end" dominant-baseline="central">${esc(formatElevation(Math.round(lv.z * 100) / 100))}</text>`);
  }
  for (const x of d.distances) {
    axis.push(`<line x1="${X(x)}" y1="${Yp(d.datum)}" x2="${X(x)}" y2="${(+Yp(d.datum) + 1.5).toFixed(2)}" stroke="#1d1f23" stroke-width="0.2"/>`);
    axis.push(`<text x="${X(x)}" y="${(+Yp(d.datum) + 4.5).toFixed(2)}" text-anchor="middle">${Math.round(x)}</text>`);
  }
  for (const c of d.crossings) {
    axis.push(`<line x1="${X(c.x)}" y1="${Yp(c.y)}" x2="${X(c.x)}" y2="${(+Yp(c.y) - 6).toFixed(2)}" stroke="#6d7178" stroke-width="0.15"/>`);
    axis.push(`<text transform="translate(${X(c.x)} ${(+Yp(c.y) - 7).toFixed(2)}) rotate(-90)" font-size="1.8" fill="#4a4f57">${esc(c.label)}</text>`);
  }
  parts.push(`<g id="SECTION_GRID" font-family="Helvetica, Arial, sans-serif" font-size="2.2" fill="#30343a">${axis.join("")}</g>`);
  const title = `Section ${p.name}–${p.name}′`;
  const sub = `${esc(o.title)} · length ${p.length.toFixed(1)} m · scale 1:${lay.scale} (horizontal), vertical exaggeration ${p.exaggeration}× · datum ${formatElevation(d.datum)} m`;
  parts.push(
    `<g id="SECTION_TEXT" font-family="Helvetica, Arial, sans-serif"><text x="10" y="16" font-size="5" font-weight="700" fill="#1d1f23">${esc(title)}</text><text x="10" y="22" font-size="2.4" fill="#4a4f57">${sub}</text><text x="10" y="${(lay.H - 5).toFixed(1)}" font-size="1.8" fill="#6b7079">${esc(ATTRIBUTION)}</text></g>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${lay.W}mm" height="${lay.H}mm" viewBox="0 0 ${lay.W} ${lay.H}">\n${parts.join("\n")}\n</svg>\n`;
}

export async function sectionToPdf(p: SectionProfile, o: { paper: string; scale: number | null; title: string }): Promise<Uint8Array> {
  const d = drawSection(p);
  const lay = sectionLayout(p, d, o.paper, o.scale);
  const { doc, sheet } = await newSheet({ paperW: lay.W, paperH: lay.H, frame: { x: 0, y: 0, w: lay.W, h: lay.H }, map: { x: 0, y: 0, w: 0, h: 0 }, title: null, scale: lay.scale });
  const X = (x: number) => lay.ox + x * lay.k;
  const Yp = (y: number) => lay.oy - (y - d.datum) * lay.k;
  const path = (pts: XY[], close: boolean) => "M" + pts.map(([x, y]) => `${X(x).toFixed(2)} ${Yp(y).toFixed(2)}`).join("L") + (close ? "Z" : "");
  sheet.rect(10, 10, lay.W - 20, lay.H - 20, { stroke: "#1d1f23", width: 0.35 });
  for (const lv of d.levels) sheet.line(X(0), Yp(lv.y), X(p.length), Yp(lv.y), 0.1, "#d5d8dc");
  const tree = (t: SectionDrawing["trees"][number]) => {
    sheet.line(X(t.x), Yp(t.y), X(t.x), Yp(t.y + t.h * 0.6), 0.25, "#6b5a3e");
    sheet.path(circlePath(X(t.x), Yp(t.y + t.h - t.r), t.r * lay.k), { fill: t.behind ? "#e6efe0" : "#cfe3c3", stroke: "#4f8a3a", width: 0.15 });
  };
  for (const r of d.behind) sheet.path(path(r, true), { fill: "#f4f5f6", stroke: "#9aa0a8", width: 0.18 });
  for (const t of d.trees) if (t.behind) tree(t);
  sheet.path(path([...d.ground, [p.length, d.datum], [0, d.datum]], true), { fill: "#efe4d6" });
  for (const v of d.vegetation) sheet.path(path([[v.x0, v.y0], [v.x1, v.y0], [v.x1, v.y1], [v.x0, v.y1]], true), { fill: "#e3eedb", stroke: "#8fb27a", width: 0.15 });
  for (const r of d.water) sheet.path(path(r, true), { fill: "#cfe3f6", stroke: "#3c7fc0", width: 0.25 });
  for (const t of d.trees) if (!t.behind) tree(t);
  sheet.path(path(d.ground, false), { stroke: "#5b3a1d", width: 0.5 });
  for (const r of d.cuts) sheet.path(path(r, true), { fill: "#30343a", stroke: "#1d1f23", width: 0.35 });
  sheet.line(X(0), Yp(d.datum), X(p.length), Yp(d.datum), 0.25);
  for (const lv of d.levels) {
    sheet.line(X(0) - 2, Yp(lv.y), X(0), Yp(lv.y), 0.2);
    sheet.text(formatElevation(Math.round(lv.z * 100) / 100), X(0) - 3, Yp(lv.y), { size: 2.2, align: "right", middle: true });
  }
  for (const x of d.distances) {
    sheet.line(X(x), Yp(d.datum), X(x), Yp(d.datum) + 1.5, 0.2);
    sheet.text(`${Math.round(x)}`, X(x), Yp(d.datum) + 4.5, { size: 2.2, align: "center" });
  }
  for (const c of d.crossings) {
    sheet.line(X(c.x), Yp(c.y), X(c.x), Yp(c.y) - 6, 0.15, "#6d7178");
    sheet.text(c.label, X(c.x) + 0.6, Yp(c.y) - 7, { size: 1.8, angle: 90, color: "#4a4f57" });
  }
  sheet.text(`Section ${p.name}-${p.name}'`, 14, 18, { size: 5, bold: true });
  sheet.text(`${o.title} · length ${p.length.toFixed(1)} m · scale 1:${lay.scale} (horizontal), vertical exaggeration ${p.exaggeration}x · datum ${formatElevation(d.datum)} m`, 14, 23.5, { size: 2.4, color: "#4a4f57" });
  sheet.text(ATTRIBUTION, 14, lay.H - 13, { size: 1.7, color: "#6b7079" });
  return doc.save();
}

function circlePath(cx: number, cy: number, r: number): string {
  const k = 0.5523 * r;
  return `M${cx + r} ${cy}C${cx + r} ${cy + k} ${cx + k} ${cy + r} ${cx} ${cy + r}C${cx - k} ${cy + r} ${cx - r} ${cy + k} ${cx - r} ${cy}C${cx - r} ${cy - k} ${cx - k} ${cy - r} ${cx} ${cy - r}C${cx + k} ${cy - r} ${cx + r} ${cy - k} ${cx + r} ${cy}Z`;
}
