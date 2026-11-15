/**
 * TOPOLUMA 3D terrain reel — graphics rendered here (the terrain footage itself is recorded from
 * the live studio, see topoluma-reel-production-notes.md).
 *
 *   npx tsx scripts/brand/reel/frames.ts <outDir> [coverBackground.png]
 *
 * Writes:
 *   brand/frame_0001.png …  6 s brand reveal at 30 fps (contours spread from a summit, mark, line, CTA)
 *   ov-*.png                transparent 1080×1920 title overlays for the footage scenes
 *   cover.png               (when a background frame is given) the reel cover
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { C, doc, drawField, field, lockup, mark, measure, n, text, type Land } from "../social-assets";

const W = 1080, H = 1920, FPS = 30;
const out = process.argv[2] ?? "/home/claude/reel";
const coverBg = process.argv[3];

const png = (svg: string, file: string) => sharp(Buffer.from(svg), { density: 72 }).resize(W, H).png({ compressionLevel: 6 }).toFile(file);
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
const easeInOut = (t: number) => { const x = clamp(t); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

/** Titles: Geist SemiBold capitals, warm white, with a soft scrim for legibility over footage. */
function title(lines: string[], o: { y?: number; size?: number; eyebrow?: string; scrim?: "top" | "none" } = {}) {
  const size = o.size ?? 76, y = o.y ?? 360, x = 80;
  const maxW = W - 160 - 120; // keep clear of the Reels action column on the right
  const fit = Math.min(size, ...lines.map((l) => size * (maxW / measure(l, size, "semibold", 0.01))));
  let s = "";
  if (o.scrim !== "none") s += `<defs><linearGradient id="sc" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.ink}" stop-opacity="0.82"/><stop offset="0.55" stop-color="${C.ink}" stop-opacity="0.45"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0"/></linearGradient></defs><rect width="${W}" height="${n(y + lines.length * fit * 1.1 + 260)}" fill="url(#sc)"/>`;
  if (o.eyebrow) s += text(x, y - fit - 18, o.eyebrow, { size: 24, fill: C.greenL, weight: "mono", tracking: 0.14 });
  lines.forEach((l, i) => { s += text(x, y + i * fit * 1.08, l, { size: fit, fill: C.fg, tracking: 0.005 }); });
  return doc(W, H, s, undefined, lines.join(" "));
}

/** Small credit line near the bottom, above the Reels caption area. */
function credit(lines: string[], y0 = H - 470) {
  let s = `<defs><linearGradient id="cb" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.ink}" stop-opacity="0"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0.6"/></linearGradient></defs><rect y="${H - 560}" width="${W}" height="560" fill="url(#cb)"/>`;
  lines.forEach((l, i) => { s += text(80, y0 + i * 28, l, { size: 19, fill: "#c9c8c2", weight: "mono" }); });
  return doc(W, H, s, undefined, "credits");
}

/** Corner label with the TOPOLUMA lockup, shown over the footage like a lower third. */
function badge(label: string) {
  const l = lockup(80, 150, 40, "dark");
  const lw = measure(label, 22, "mono", 0.08) + 34;
  let s = l.svg;
  s += `<rect x="80" y="214" width="${n(lw)}" height="44" rx="10" fill="rgba(14,16,17,0.78)" stroke="${C.rule2}" stroke-width="1.5"/>` + text(97, 243, label, { size: 22, fill: C.fg, weight: "mono", tracking: 0.08 });
  return doc(W, H, s, undefined, "badge");
}

async function overlays() {
  await png(title(["WHAT IF YOU COULD", "SEE THE TERRAIN?"], { y: 470 }), path.join(out, "ov-1-hook.png"));
  await png(title(["TURN ANY LOCATION", "INTO 3D TERRAIN."], { y: 470 }), path.join(out, "ov-2-terrain.png"));
  await png(badge("MATTERHORN · 4,478 M"), path.join(out, "ov-3-badge.png"));
  // the four verbs appear one by one: four layers stacked on the same lines
  const verbs = ["EXPLORE.", "ANALYSE.", "DESIGN.", "EXPORT."];
  for (let k = 1; k <= 4; k++) {
    const shown = verbs.slice(0, k);
    const lines = [shown.slice(0, 2).join(" "), shown.slice(2).join(" ")].filter(Boolean);
    await png(title(lines.length ? lines : [""], { y: 470, size: 84 }), path.join(out, `ov-4-verbs-${k}.png`));
  }
  await png(credit(["Imagery: Sentinel-2 cloudless 2016 by EOX (CC BY 4.0)", "Elevation: Mapterhorn (Copernicus GLO-30 and national models)", "Rendered in the TOPOLUMA studio"]), path.join(out, "ov-credit-imagery.png"));
  await png(credit(["Elevation: Mapterhorn · Map: © OpenMapTiles © OpenStreetMap contributors", "Contours and analysis rendered in the TOPOLUMA studio"]), path.join(out, "ov-credit-map.png"));
  await png(credit(["Elevation: Mapterhorn · Map: © OpenMapTiles © OpenStreetMap contributors", "Real screenshots of the TOPOLUMA studio"], 1560), path.join(out, "ov-credit-map-low.png"));
}

/** 6 s brand reveal: contours spread out from a summit behind the mark, then line, URL and CTA. */
async function brandReveal() {
  const dir = path.join(out, "brand");
  mkdirSync(dir, { recursive: true });
  const cx = W / 2, cy = 700;
  const land: Land = (u, v) => {
    const x = u * H, y = v * H;
    const g = (px: number, py: number, s: number, h: number) => h * Math.exp(-((x - px) ** 2 + (y - py) ** 2) / (2 * s * s));
    return g(cx, cy, 300, 70) + g(cx + 330, cy + 560, 260, 34) + g(cx - 380, cy + 900, 300, 28) + g(cx - 300, cy - 420, 220, 22) + 3 * Math.sin(x / 120) * Math.cos(y / 150) + y * 0.004;
  };
  const f = field(0, W, H, { levels: 44, land });
  const frames = 6 * FPS;
  for (let i = 0; i < frames; i++) {
    const t = i / FPS;
    const r = 40 + easeOut(t / 2.4) * 1500; // reveal radius
    const zoom = 1 + 0.035 * (t / 6);
    let s = `<defs><radialGradient id="rv" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${n(r)}"><stop offset="0" stop-color="#fff"/><stop offset="0.82" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><mask id="mk" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#rv)"/></mask>`;
    s += `<radialGradient id="vg" cx="0.5" cy="0.42" r="0.75"><stop offset="0.55" stop-color="${C.ink}" stop-opacity="0"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0.85"/></radialGradient></defs>`;
    s += `<g mask="url(#mk)" transform="translate(${n(cx)} ${n(cy)}) scale(${n(zoom)}) translate(${n(-cx)} ${n(-cy)})">${drawField(f, { minor: "#2b2925", index: "#6d5a40", minorW: 1.4, indexW: 2.4 })}</g>`;
    s += `<rect width="${W}" height="${H}" fill="url(#vg)"/>`;
    // mark
    const mA = easeOut((t - 0.5) / 0.9), ms = 220 * (0.9 + 0.1 * mA);
    if (mA > 0) s += `<g opacity="${n(mA)}">${mark(cx - ms / 2, cy - ms / 2, ms, { tile: C.fg, line: C.ink, summit: C.green })}</g>`;
    // wordmark
    const wA = easeOut((t - 1.3) / 0.8);
    if (wA > 0) s += `<g opacity="${n(wA)}">${text(cx, cy + 210, "TOPOLUMA", { size: 54, fill: C.fg, anchor: "middle", tracking: 0.18 + 0.1 * (1 - wA) })}</g>`;
    // headline
    const hA = easeInOut((t - 2.2) / 0.8), dy = 30 * (1 - hA);
    if (hA > 0) s += `<g opacity="${n(hA)}" transform="translate(0 ${n(dy)})">${text(cx, 1180, "UNDERSTAND", { size: 96, fill: C.fg, anchor: "middle", tracking: 0.01 })}${text(cx, 1290, "EVERY SITE.", { size: 96, fill: C.fg, anchor: "middle", tracking: 0.01 })}</g>`;
    // CTA + URL
    const cA = easeInOut((t - 3.1) / 0.7);
    if (cA > 0) {
      const label = "Explore TOPOLUMA  →", bw = measure(label, 34) + 90;
      s += `<g opacity="${n(cA)}" transform="translate(0 ${n(20 * (1 - cA))})"><rect x="${n(cx - bw / 2)}" y="1380" width="${n(bw)}" height="88" rx="44" fill="${C.greenL}"/>${text(cx, 1437, label, { size: 34, fill: C.ink, anchor: "middle" })}</g>`;
    }
    const uA = easeInOut((t - 3.6) / 0.7);
    if (uA > 0) s += `<g opacity="${n(uA)}">${text(cx, 1540, "TOPOLUMA.COM", { size: 40, fill: C.fg, anchor: "middle", weight: "mono", tracking: 0.12 })}</g>`;
    await png(doc(W, H, s, C.ink, "TOPOLUMA brand reveal"), path.join(dir, `frame_${String(i + 1).padStart(4, "0")}.png`));
  }
}

/** Cover: a real terrain frame from the recording, darkened at the top, with the title and logo. */
async function cover(bg: string) {
  const over = `<defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${C.ink}" stop-opacity="0.9"/><stop offset="0.42" stop-color="${C.ink}" stop-opacity="0.35"/><stop offset="0.7" stop-color="${C.ink}" stop-opacity="0"/><stop offset="1" stop-color="${C.ink}" stop-opacity="0.75"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g)"/>`
    + lockup(80, 170, 54, "dark").svg
    + text(80, 470, "FROM FLAT MAPS", { size: 92, fill: C.fg, tracking: 0.005 })
    + text(80, 570, "TO 3D TERRAIN.", { size: 92, fill: C.fg, tracking: 0.005 })
    + text(80, 650, "REAL ELEVATION · RENDERED IN TOPOLUMA", { size: 24, fill: C.greenL, weight: "mono", tracking: 0.12 })
    + text(80, H - 300, "topoluma.com", { size: 34, fill: C.fg, weight: "mono" });
  const overPng = await sharp(Buffer.from(doc(W, H, over))).png().toBuffer();
  await sharp(bg).resize(W, H, { fit: "cover" }).composite([{ input: overPng }]).png().toFile(path.join(out, "cover.png"));
}

/** UI cards: real studio screenshots on graphite with faint contours, rounded, with a caption. */
async function cards(uiDir: string) {
  const land: Land = (u, v) => { const x = u * H, y = v * H; return 60 * Math.exp(-((x - 700) ** 2 + (y - 1100) ** 2) / (2 * 420 * 420)) + 30 * Math.exp(-((x - 200) ** 2 + (y - 400) ** 2) / (2 * 300 * 300)) + 3 * Math.sin(x / 130) * Math.cos(y / 170) + y * 0.005; };
  const f = field(0, W, H, { levels: 40, land });
  const bg = await sharp(Buffer.from(doc(W, H, drawField(f, { minor: "#1d1f21", index: "#2e2a25", minorW: 1.4, indexW: 2.2 }), C.ink))).png().toBuffer();
  const items: [string, string][] = [
    ["1-layers.jpg", "CONTOURS · 20 M INTERVAL · TERRAIN 1×"],
    ["2-section.jpg", "SECTION A–A′ · 3,257 M · 2,848–4,475 M"],
    ["3-elevation.jpg", "ELEVATION DIAGRAM · A3 SHEET"],
    ["4-plan.jpg", "SITE PLAN EDITOR · IN METRES"],
    ["5-export.jpg", "DXF · PDF · SVG · STL · OBJ · IFC · GEOJSON"],
  ];
  const cw = 900, ch = Math.round(cw * 756 / 800), x = (W - cw) / 2, y = 600;
  for (const [file, label] of items) {
    const shot = await sharp(path.join(uiDir, file)).resize(cw, ch, { kernel: "lanczos3" }).png().toBuffer();
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${cw}" height="${ch}"><rect width="${cw}" height="${ch}" rx="22" fill="#fff"/></svg>`);
    const rounded = await sharp(shot).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
    const deco = doc(W, H, `<rect x="${x - 2}" y="${y + 18}" width="${cw + 4}" height="${ch + 4}" rx="24" fill="#000" opacity="0.5"/>`
      + `<rect x="${x - 1}" y="${y - 1}" width="${cw + 2}" height="${ch + 2}" rx="23" fill="none" stroke="${C.rule2}" stroke-width="2"/>`);
    const capW = measure(label, 22, "mono", 0.08) + 40;
    const cap = doc(W, H, `<rect x="${x}" y="${y + ch + 28}" width="${n(capW)}" height="48" rx="10" fill="rgba(14,16,17,0.85)" stroke="${C.rule2}" stroke-width="1.5"/>` + text(x + 20, y + ch + 60, label, { size: 22, fill: C.fg, weight: "mono", tracking: 0.08 }));
    await sharp(bg).composite([{ input: Buffer.from(deco) }, { input: rounded, left: x, top: y }, { input: Buffer.from(cap) }]).png().toFile(path.join(out, `card-${file.replace(".jpg", ".png")}`));
  }
}

async function main() {
  mkdirSync(out, { recursive: true });
  if (coverBg === "--overlays") { await overlays(); console.log("overlays"); return; }
  if (coverBg === "--cards") { await cards(path.join(out, "ui")); console.log("cards"); return; }
  if (coverBg) { await cover(coverBg); console.log("cover"); return; }
  await overlays();
  await brandReveal();
  writeFileSync(path.join(out, "frames.done"), new Date().toISOString());
  console.log("overlays + brand reveal frames in", out);
}

main().catch((e) => { console.error(e); process.exit(1); });
