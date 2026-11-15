/**
 * TOPOLUMA — first Instagram carousel (6 slides, 1080 × 1350).
 *
 *   npx tsx scripts/brand/instagram-launch.ts
 *
 * Writes public/brand/social/instagram-launch/: slide-01…06 as SVG (editable, Geist) and PNG, plus
 * preview.png. Builds on the brand helpers in social-assets.ts (same mark, palette, type and
 * contour engine) and never touches the other assets. One contour field runs behind all six
 * slides, so the lines carry on from slide to slide as people swipe.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { placeLabels } from "../../src/lib/geo/contours";
import type { XY } from "../../src/lib/geo/types";
import {
  C, doc, drawField, field, formatGlyph, grid, illoExport, illoSection, illoTerrain3D, lines, lockup, mark, measure, n, panel, sunPath, text, urban, type Box,
} from "./social-assets";

const OUT = path.resolve(__dirname, "../../public/brand/social/instagram-launch");
const W = 1080, H = 1350, PAD = 80, COUNT = 6;

// one panorama of terrain behind the whole carousel
const PANO = field(601, W * COUNT, H, { levels: 46, peaks: 16 });
function background(i: number) {
  return `<g transform="translate(${-i * W} 0)">${drawField(PANO, { minor: "#1a1d1f", index: "#2a2723", minorW: 1.3, indexW: 2.1 })}</g>${grid(W, H, 120, "rgba(236,235,230,0.025)")}`;
}

function header(i: number) {
  return lockup(PAD, 70, 44, "dark").svg + text(W - PAD, 100, `${String(i + 1).padStart(2, "0")} / ${String(COUNT).padStart(2, "0")}`, { size: 22, fill: C.muted, weight: "mono", anchor: "end", tracking: 0.1 });
}

/** Six-segment progress bar, URL and a swipe cue (or "Link in bio" on the last slide). */
function footer(i: number) {
  const gap = 10, segW = (W - PAD * 2 - gap * (COUNT - 1)) / COUNT, y = H - 118;
  let s = "";
  for (let k = 0; k < COUNT; k++) s += `<rect x="${n(PAD + k * (segW + gap))}" y="${y}" width="${n(segW)}" height="4" rx="2" fill="${k === i ? C.greenL : k < i ? "#4b5a4f" : C.rule2}"/>`;
  s += text(PAD, H - 62, "topoluma.com", { size: 24, fill: C.fg, weight: "mono" });
  s += text(W - PAD, H - 62, i < COUNT - 1 ? "Swipe  →" : "Link in bio", { size: 24, fill: C.greenL, weight: "mono", anchor: "end" });
  return s;
}

/** Eyebrow, headline (auto-fitted to the column) and body copy; returns svg and the y below it. */
function copy(eyebrow: string, head: string[], body: string[], o: { y?: number; size?: number } = {}) {
  const y0 = o.y ?? 210, maxW = W - PAD * 2;
  let size = o.size ?? 78;
  const widest = Math.max(...head.map((l) => measure(l, size, "semibold", -0.03)));
  if (widest > maxW) size = Math.floor(size * (maxW / widest));
  const lh = size * 1.1;
  let s = text(PAD, y0, eyebrow.toUpperCase(), { size: 22, fill: C.greenL, weight: "mono", tracking: 0.14 });
  const hl = lines(PAD, y0 + 26 + size, head, { size, fill: C.fg, lh });
  s += hl.svg;
  let y = hl.bottom + 30;
  for (const l of body) { y += 44; s += text(PAD, y, l, { size: 32, fill: C.muted, weight: "regular" }); }
  return { svg: s, bottom: y };
}

/** Small mono caption tag in the corner of a panel. */
function tag(x: number, y: number, label: string, active = false) {
  const w = measure(label, 20, "mono", 0.06) + 30;
  return { svg: `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="42" rx="9" fill="${active ? C.greenL : "rgba(14,16,17,0.88)"}" stroke="${active ? C.greenL : C.rule2}" stroke-width="1.5"/>` + text(x + 15, y + 28, label, { size: 20, fill: active ? C.ink : C.fg, weight: "mono", tracking: 0.06 }), w };
}

function tags(x: number, y: number, labels: string[], activeIdx = -1, gap = 8) {
  let cx = x, s = "";
  labels.forEach((l, k) => { const t = tag(cx, y, l, k === activeIdx); s += t.svg; cx += t.w + gap; });
  return s;
}

// ---------------------------------------------------------------- slides

/** 01 — the hook: big headline over a full-bleed, lit contour map. */
function slide1() {
  let s = background(0);
  // lit terrain in the lower part, fading in from the copy above
  const top = 560, hh = H - top - 150;
  const f = field(611, W, hh, { levels: 34, peaks: 7 });
  const fid = "fade1";
  s += `<defs><linearGradient id="${fid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.22" stop-color="#fff" stop-opacity="1"/><stop offset="0.9" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><mask id="m1" maskUnits="userSpaceOnUse" x="0" y="${top}" width="${W}" height="${hh}"><rect x="0" y="${top}" width="${W}" height="${hh}" fill="url(#${fid})"/></mask></defs>`;
  s += `<g mask="url(#m1)"><rect x="0" y="${top}" width="${W}" height="${hh}" fill="${C.ink}"/><g transform="translate(0 ${top})">${grid(W, hh, 135, "rgba(236,235,230,0.06)")}${drawField(f, { minor: "#4a4239", index: C.sand, summit: C.greenL, minorW: 1.5, indexW: 2.8 })}</g></g>`;
  // survey marks: peak crosshair and a section line
  const [px, py] = [f.peak[0], f.peak[1] + top];
  s += `<circle cx="${n(px)}" cy="${n(py)}" r="30" fill="none" stroke="${C.fg}" stroke-width="2"/><path d="M${n(px - 48)} ${n(py)}h28M${n(px + 20)} ${n(py)}h28M${n(px)} ${n(py - 48)}v28M${n(px)} ${n(py + 20)}v28" stroke="${C.fg}" stroke-width="2"/>`;
  s += copy("Terrain intelligence", ["Before you design,", "understand the land."], ["One site. Complete terrain intelligence."], { size: 84 }).svg;
  return s + header(0) + footer(0);
}

/** 02 — terrain in 3D. */
function slide2() {
  let s = background(1);
  const c = copy("Terrain", ["See the land in 3D."], ["Explore the terrain and its surroundings", "in 2D and 3D, right in your browser."]);
  s += c.svg;
  const b: Box = { x: PAD, y: c.bottom + 50, w: W - PAD * 2, h: H - 170 - (c.bottom + 50) };
  s += illoTerrain3D(b, 602, { context: true });
  s += tags(b.x + 22, b.y + 22, ["2D", "3D"], 1);
  s += tags(b.x + 22, b.y + b.h - 64, ["TERRAIN", "BUILDINGS", "ROADS"]);
  return s + header(1) + footer(1);
}

/** 03 — contours with interval control and labels on the index lines. */
function slide3() {
  let s = background(2);
  const c = copy("Topography", ["Every contour", "tells a story."], ["Set the contour interval from 0.25 m to 100 m,", "with index lines and labels."]);
  s += c.svg;
  const b: Box = { x: PAD, y: c.bottom + 50, w: W - PAD * 2, h: H - 170 - (c.bottom + 50) };
  const f = field(603, b.w, b.h, { levels: 30, peaks: 6 });
  let inner = `<g transform="translate(${n(b.x)} ${n(b.y)})">${grid(b.w, b.h, Math.round(b.w / 8), "rgba(236,235,230,0.05)")}${drawField(f, { minor: C.minorDark, index: C.sand, summit: C.greenL, minorW: 1.3, indexW: 2.3 })}`;
  // elevation labels along index lines (1 m interval, index every 5 m)
  const kMin = Math.min(...f.indexLines.map((l) => l.k));
  for (const line of f.indexLines) {
    for (const p of placeLabels(line.pts as XY[], 420, 260).slice(0, 2)) {
      if (p.x < 50 || p.x > b.w - 50 || p.y < 110 || p.y > b.h - 30) continue;
      const label = `${480 + (line.k - kMin) * 1}`;
      inner += `<g transform="translate(${n(p.x)} ${n(p.y)}) rotate(${n(-p.angle)})"><rect x="-30" y="-15" width="60" height="28" fill="${C.panel}"/><text x="0" y="7" font-family="'Geist Mono', monospace" font-size="20" fill="${C.sand}" text-anchor="middle">${label}</text></g>`;
    }
  }
  inner += "</g>";
  s += panel(b, inner);
  // the interval control as it appears in the studio's Contours panel
  const label = "INTERVAL", opts = ["0.5 m", "1 m", "2 m", "5 m"];
  const lw = measure(label, 18, "mono", 0.1), tw = opts.reduce((a, o) => a + measure(o, 20, "mono", 0.06) + 30 + 8, -8);
  s += `<rect x="${b.x + 18}" y="${b.y + 18}" width="${n(lw + tw + 62)}" height="62" rx="12" fill="rgba(14,16,17,0.92)" stroke="${C.rule2}" stroke-width="1.5"/>`;
  s += text(b.x + 38, b.y + 56, label, { size: 18, fill: C.muted, weight: "mono", tracking: 0.1 });
  s += tags(b.x + 38 + lw + 16, b.y + 28, opts, 1, 8);
  return s + header(2) + footer(2);
}

/** 04 — section, sun path and walking distance. */
function slide4() {
  let s = background(3);
  const c = copy("Site analysis", ["Turn location data", "into design decisions."], ["Sections, sun paths and site diagrams,", "drawn from the data of your site."]);
  s += c.svg;
  const top = c.bottom + 50, bottom = H - 170, gap = 20;
  const secH = Math.round((bottom - top - gap) * 0.56);
  const sec: Box = { x: PAD, y: top, w: W - PAD * 2, h: secH };
  { const t = tag(0, 0, "SECTION A–A′"); s += illoSection(sec, 604) + tag(sec.x + sec.w - t.w - 20, sec.y + 18, "SECTION A–A′").svg; }
  const rowY = top + secH + gap, rowH = bottom - rowY, cw = (W - PAD * 2 - gap) / 2;
  const sun: Box = { x: PAD, y: rowY, w: cw, h: rowH };
  s += panel(sun, sunPath(sun.x + sun.w / 2, sun.y + sun.h / 2 + 14, Math.min(sun.w, sun.h) * 0.3)) + tag(sun.x + 18, sun.y + 18, "SUN PATH").svg;
  const walk: Box = { x: PAD + cw + gap, y: rowY, w: cw, h: rowH };
  const cx = walk.x + walk.w / 2, cy = walk.y + walk.h / 2 + 16;
  let wi = `<rect x="${n(walk.x)}" y="${n(walk.y)}" width="${n(walk.w)}" height="${n(walk.h)}" fill="${C.panel2}"/>` + urban(walk, 614, { block: walk.w / 3, opacity: 0.55 });
  for (const k of [0.18, 0.32, 0.46]) wi += `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(walk.h * k)}" fill="none" stroke="${C.greenL}" stroke-width="2.5" stroke-dasharray="10 7"/>`;
  wi += `<circle cx="${n(cx)}" cy="${n(cy)}" r="9" fill="${C.greenL}"/>`;
  s += panel(walk, wi) + tag(walk.x + 18, walk.y + 18, "WALKING DISTANCE").svg;
  return s + header(3) + footer(3);
}

/** 05 — DXF layers plus the other formats. */
function slide5() {
  let s = background(4);
  const c = copy("CAD export", ["From the map", "to your workflow."], ["DXF on named layers for AutoCAD, Revit,", "ArchiCAD, Rhino and more."]);
  s += c.svg;
  const top = c.bottom + 50, bottom = H - 170, gap = 20;
  const left: Box = { x: PAD, y: top, w: 500, h: bottom - top };
  s += illoExport(left);
  const items: [string, string, string][] = [["DXF 2D · 3D", "CAD", "CAD"], ["PDF · SVG", "Sheets", "Sheet"], ["IFC", "BIM", "BIM"], ["OBJ · STL", "3D · print", "3D"], ["GeoJSON", "GIS", "GIS"]];
  const rx = PAD + 500 + gap, rw = W - PAD - rx, ih = (bottom - top - gap * (items.length - 1)) / items.length;
  items.forEach(([f, k, g], i) => {
    const y = top + i * (ih + gap);
    s += `<rect x="${n(rx)}" y="${n(y)}" width="${n(rw)}" height="${n(ih)}" rx="14" fill="${C.panel}" stroke="${i === 0 ? C.greenL : C.rule2}" stroke-width="1.5"/>`;
    s += formatGlyph(g, rx + 22, y + ih / 2 - 14, 28);
    s += text(rx + 72, y + ih / 2 - 2, f, { size: 26, fill: C.fg });
    s += text(rx + 72, y + ih / 2 + 26, k.toUpperCase(), { size: 15, fill: i === 0 ? C.greenL : C.subtle, weight: "mono", tracking: 0.12 });
  });
  return s + header(4) + footer(4);
}

/** 06 — call to action. */
function slide6() {
  let s = background(5);
  const c = copy("Get started", ["Your next site", "starts here."], [], { size: 92 });
  s += c.svg;
  // the four verbs as a step row
  const verbs = ["Explore.", "Analyse.", "Design.", "Export."];
  const rowY = c.bottom + 70, cw = (W - PAD * 2) / 4;
  s += `<path d="M${PAD + 22} ${rowY + 22}H${n(PAD + cw * 3 + 22)}" stroke="${C.rule2}" stroke-width="2" stroke-dasharray="6 7"/>`;
  verbs.forEach((v, i) => {
    const x = PAD + i * cw;
    s += `<circle cx="${x + 22}" cy="${rowY + 22}" r="22" fill="${i === 3 ? C.greenL : C.panel2}" stroke="${i === 3 ? C.greenL : C.rule2}" stroke-width="1.5"/>` + text(x + 22, rowY + 29, `${i + 1}`, { size: 19, fill: i === 3 ? C.ink : C.fg, weight: "mono", anchor: "middle" });
    s += text(x, rowY + 92, v, { size: 34, fill: C.fg });
  });
  // lit terrain card with the mark on the summit
  const card: Box = { x: PAD, y: rowY + 140, w: W - PAD * 2, h: 330 };
  const f = field(606, card.w, card.h, { levels: 26, peaks: 5 });
  const [px, py] = f.peak;
  const mx = Math.min(Math.max(px - 60, 40), card.w - 160), my = Math.min(Math.max(py - 60, 30), card.h - 150);
  s += panel(card, `<g transform="translate(${card.x} ${card.y})">${grid(card.w, card.h, Math.round(card.w / 8), "rgba(236,235,230,0.05)")}${drawField(f, { minor: "#3f3931", index: C.sand, minorW: 1.4, indexW: 2.6 })}</g>${mark(card.x + mx, card.y + my, 120, { tile: C.fg, line: C.ink, summit: C.green })}`);
  // URL and the CTA button
  const urlY = card.y + card.h + 92;
  s += text(PAD, urlY, "TOPOLUMA.COM", { size: 64, fill: C.fg, tracking: 0.06 });
  const cta = "Try TOPOLUMA — Free during beta  →";
  const bw = measure(cta, 26, "semibold") + 64, by = urlY + 34;
  s += `<rect x="${PAD}" y="${by}" width="${n(bw)}" height="68" rx="34" fill="${C.greenL}"/>` + text(PAD + 32, by + 44, cta, { size: 26, fill: C.ink });
  return s + header(5) + footer(5);
}

// ---------------------------------------------------------------- output

const TITLES = [
  "TOPOLUMA — Before you design, understand the land.",
  "TOPOLUMA — See the land in 3D.",
  "TOPOLUMA — Every contour tells a story.",
  "TOPOLUMA — Turn location data into design decisions.",
  "TOPOLUMA — From the map to your workflow.",
  "TOPOLUMA — Your next site starts here.",
];

async function main() {
  mkdirSync(OUT, { recursive: true });
  const slides = [slide1, slide2, slide3, slide4, slide5, slide6];
  const pngs: string[] = [];
  for (let i = 0; i < slides.length; i++) {
    const name = `topoluma-launch-slide-${String(i + 1).padStart(2, "0")}-1080x1350`;
    const svg = doc(W, H, slides[i](), C.ink, TITLES[i]);
    writeFileSync(path.join(OUT, `${name}.svg`), svg);
    await sharp(Buffer.from(svg), { density: 72 }).resize(W, H).png({ compressionLevel: 9 }).toFile(path.join(OUT, `${name}.png`));
    pngs.push(`${name}.png`);
  }
  // preview: all six in a row as they follow each other in the carousel, plus a 3 × 2 grid
  execFileSync("montage", [...pngs, "-background", "#2a2d2f", "-geometry", "540x675+12+12", "-tile", "6x1", "topoluma-launch-preview-strip.png"], { cwd: OUT });
  execFileSync("montage", [...pngs, "-background", "#2a2d2f", "-geometry", "540x675+14+14", "-tile", "3x2", "topoluma-launch-preview.png"], { cwd: OUT });
  console.log(pngs.join("\n"));
}

main().catch((e) => { console.error(e); process.exit(1); });
