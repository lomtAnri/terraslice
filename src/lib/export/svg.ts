import type { Scene } from "../geo/scene";
import { drawScene, layoutSheet, type SheetOptions } from "./drawing";
import { STYLE, type StyleKey } from "./style";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** SVG plan at scale (mm), one Illustrator/Inkscape layer per drawing layer. */
export function sceneToSvg(scene: Scene, o: SheetOptions & { boundary: boolean; title: string; crs: string }): { svg: string; scale: number } {
  const w = scene.bounds.maxX - scene.bounds.minX, h = scene.bounds.maxY - scene.bounds.minY;
  const sheet = layoutSheet(w, h, { ...o, titleBlock: false });
  const layout = { ...sheet, map: { x: 0, y: 0, w: sheet.map.w, h: sheet.map.h } };
  const d = drawScene(scene, layout, { boundary: o.boundary });
  const W = layout.map.w, H = layout.map.h;
  const out: string[] = [];
  out.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${W.toFixed(2)}mm" height="${H.toFixed(2)}mm" viewBox="0 0 ${W.toFixed(2)} ${H.toFixed(2)}">`,
  );
  out.push(`<title>${esc(o.title)} — 1:${layout.scale}</title>`);
  out.push(`<desc>${esc(`Scale 1:${layout.scale} when printed at 100%. ${o.crs}`)}</desc>`);
  const group = (key: StyleKey, body: string) => {
    const s = STYLE[key];
    out.push(`<g id="${s.dxf}" inkscape:groupmode="layer" inkscape:label="${esc(s.label)}">${body}</g>`);
  };
  for (const p of d.paths) {
    const s = STYLE[p.style];
    const fill = p.fill && "fill" in s ? s.fill : "none";
    const dash = "dash" in s && s.dash ? ` stroke-dasharray="${s.dash.join(" ")}"` : "";
    group(p.style, `<path d="${p.d}" fill="${fill}" fill-rule="evenodd" stroke="${s.stroke}" stroke-width="${s.width}" stroke-linejoin="round" stroke-linecap="round"${dash}/>`);
  }
  if (d.circles.length) {
    const s = STYLE.trees;
    const body = d.circles.map((c) => `<circle cx="${c.x.toFixed(2)}" cy="${c.y.toFixed(2)}" r="${c.r.toFixed(2)}"/>`).join("");
    group("trees", `<g fill="${s.fill}" stroke="${s.stroke}" stroke-width="${s.width}">${body}</g>`);
  }
  if (d.texts.length) {
    const s = STYLE.contourLabel;
    const body = d.texts
      .map((t) => `<text x="${t.x.toFixed(2)}" y="${t.y.toFixed(2)}" transform="rotate(${(-t.angle).toFixed(1)} ${t.x.toFixed(2)} ${t.y.toFixed(2)})">${esc(t.text)}</text>`)
      .join("");
    group(
      "contourLabel",
      `<g font-family="Helvetica, Arial, sans-serif" font-size="1.6" fill="${s.stroke}" text-anchor="middle" dominant-baseline="central" stroke="#ffffff" stroke-width="0.45" paint-order="stroke">${body}</g>`,
    );
  }
  out.push(`</svg>`);
  return { svg: out.join("\n"), scale: layout.scale };
}
