// Product Hunt / directory gallery: 1270x760 images from real TOPOLUMA footage and screenshots.
import sharp from "sharp";
import { readFileSync, mkdirSync } from "node:fs";
const OUT = process.argv[2]; mkdirSync(OUT, { recursive: true });
const W = 1270, H = 760, BG = "#0e1011", PAPER = "#ecebe6", MUTED = "#a3a8a6", ACC = "#e08a4f";
const LOGO = "/home/claude/terraslice/public/brand/social/logos/topoluma-logo-horizontal-inverse.svg";
const PH = "/tmp/ph", UI = "/home/claude/reel/ui";
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const text = (lines, { x, y, size, weight = 600, color = PAPER, lh = 1.18, anchor = "start" }) =>
  lines.map((l, i) => `<text x="${x}" y="${y + i * size * lh}" font-family="Geist" font-weight="${weight}" font-size="${size}" fill="${color}" text-anchor="${anchor}" letter-spacing="${size > 30 ? -0.6 : 0}">${esc(l)}</text>`).join("");
const chips = (items, x, y) => { let cx = x, out = ""; for (const t of items) { const w = 18 + t.length * 9.6; out += `<rect x="${cx}" y="${y}" width="${w}" height="32" rx="8" fill="#1d2023" stroke="#2e3236"/><text x="${cx + w / 2}" y="${y + 21}" font-family="Geist" font-weight="500" font-size="15" fill="${PAPER}" text-anchor="middle">${t}</text>`; cx += w + 8; } return out; };
const svg = (body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${body}</svg>`);
const logo = async (w) => sharp(readFileSync(LOGO)).resize({ width: w }).png().toBuffer();
// landscape crop from a vertical 1080x1920 frame: keep full width, take a band around cy (0-1)
const band = async (file, cy, w, h) => { const hh = Math.round(1080 * h / w); const top = Math.max(0, Math.min(1920 - hh, Math.round(1920 * cy - hh / 2))); return sharp(file).extract({ left: 0, top, width: 1080, height: hh }).resize(w, h).toBuffer(); };
const shot = async (file, w) => { const meta = await sharp(file).metadata(); const img = sharp(file).extract({ left: 0, top: 0, width: meta.width, height: meta.height - 34 }).resize({ width: w }); const buf = await img.png().toBuffer(); const m = await sharp(buf).metadata();
  const mask = Buffer.from(`<svg width="${m.width}" height="${m.height}"><rect width="${m.width}" height="${m.height}" rx="12"/></svg>`);
  return { buf: await sharp(buf).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer(), w: m.width, h: m.height }; };
const shadow = (x, y, w, h) => `<rect x="${x - 1}" y="${y - 1}" width="${w + 2}" height="${h + 2}" rx="13" fill="none" stroke="#33383c"/>`;

async function hero() {
  const pic = await band(`${PH}/n-c-orbit.png`, 0.52, 700, 760);
  const lg = await logo(300);
  const right = svg(`<rect x="700" width="570" height="760" fill="${BG}"/>
    <defs><linearGradient id="f" x1="0" x2="1"><stop offset="0.5" stop-color="${BG}" stop-opacity="0"/><stop offset="1" stop-color="${BG}"/></linearGradient></defs><rect width="702" height="760" fill="url(#f)"/><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${BG}" stop-opacity="0"/><stop offset="1" stop-color="${BG}" stop-opacity="0.85"/></linearGradient></defs><rect y="660" width="702" height="100" fill="url(#b)"/>
    ${text(["Contours, 3D terrain", "and site analysis", "for any site"], { x: 750, y: 300, size: 44 })}
    ${text(["Draw an area anywhere on Earth and get", "files for CAD, BIM and 3D printing."], { x: 750, y: 470, size: 19, weight: 400, color: MUTED, lh: 1.45 })}
    ${chips(["DXF", "PDF", "SVG", "STL", "OBJ", "IFC", "GeoJSON"], 750, 548)}
    ${text(["Free during the beta · topoluma.com"], { x: 750, y: 640, size: 17, weight: 500, color: ACC })}
    ${text(["Live studio: the Matterhorn in 3D · imagery Sentinel-2 cloudless 2016 by EOX (CC BY 4.0)"], { x: 24, y: 740, size: 12, weight: 400, color: "#d8d8d4" })}`);
  await sharp({ create: { width: W, height: H, channels: 3, background: BG } }).composite([{ input: pic, left: 0, top: 0 }, { input: right }, { input: lg, left: 740, top: 150 }]).png().toFile(`${OUT}/topoluma-gallery-1-hero-1270x760.png`);
}
async function split(n, name, title, sub, bgFile, cy, uiFile, credit) {
  const pic = await band(bgFile, cy, W, H);
  const s = await shot(uiFile, 540);
  const sx = W - s.w - 48, sy = Math.round((H - s.h) / 2);
  const over = svg(`<defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="${BG}" stop-opacity="0.94"/><stop offset="0.55" stop-color="${BG}" stop-opacity="0.72"/><stop offset="1" stop-color="${BG}" stop-opacity="0.35"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#g)"/>
    ${text(title, { x: 56, y: 250, size: 46 })}
    ${text(sub, { x: 56, y: 250 + title.length * 54 + 30, size: 19, weight: 400, color: MUTED, lh: 1.45 })}
    ${shadow(sx, sy, s.w, s.h)}
    ${text([credit], { x: 24, y: 744, size: 12, weight: 400, color: "#b8bbb8" })}`);
  const lg = await logo(190);
  await sharp(pic).composite([{ input: over }, { input: s.buf, left: sx, top: sy }, { input: lg, left: 48, top: 48 }]).png().toFile(`${OUT}/topoluma-gallery-${n}-${name}-1270x760.png`);
}
async function twoUp() {
  const a = await shot(`${UI}/2-section.jpg`, 520), b = await shot(`${UI}/3-elevation.jpg`, 520);
  const y = 200, ax = 90, bx = W - 90 - b.w;
  const over = svg(`<rect width="${W}" height="${H}" fill="${BG}"/>
    ${text(["Sections and site analysis, from the same terrain"], { x: W / 2, y: 120, size: 38, anchor: "middle" })}
    ${text(["Sections with buildings cut on the line · sun, shadows, wind, slope, aspect and analysis sheets"], { x: W / 2, y: 160, size: 18, weight: 400, color: MUTED, anchor: "middle" })}
    ${shadow(ax, y, a.w, a.h)}${shadow(bx, y, b.w, b.h)}
    ${text(["Real screenshots of the TOPOLUMA studio (Matterhorn, 5 km × 5 km)"], { x: W / 2, y: 744, size: 12, weight: 400, color: "#8d918f", anchor: "middle" })}`);
  await sharp({ create: { width: W, height: H, channels: 3, background: BG } }).composite([{ input: over }, { input: a.buf, left: ax, top: y }, { input: b.buf, left: bx, top: y }]).png().toFile(`${OUT}/topoluma-gallery-3-sections-analysis-1270x760.png`);
}
await hero();
await split(2, "contours", ["Contour lines on", "real terrain"], ["Interval from 0.25 m to 100 m, with index lines,", "labels and smoothing. Copernicus GLO-30 worldwide,", "national models down to about 1 m where open."], `${PH}/n-d-contours3d.png`, 0.5, `${UI}/1-layers.jpg`, "Live studio: contours draped on 3D terrain · map data © OpenStreetMap contributors");
await twoUp();
await split(4, "export", ["Export to CAD,", "BIM and 3D"], ["DXF 2D and 3D, PDF, SVG, STL, OBJ, IFC 4 and", "GeoJSON, at a true scale, in local or UTM", "coordinates. No account needed to export."], `${PH}/n-e-contours2d.png`, 0.5, `${UI}/5-export.jpg`, "Real screenshot of the Export panel · map data © OpenStreetMap contributors");
// logo 240x240 for Product Hunt, 512 for other directories
const mark = readFileSync("/home/claude/terraslice/public/brand/social/logos/topoluma-icon-square.svg");
await sharp(mark).resize(240, 240).png().toFile(`${OUT}/topoluma-logo-240.png`);
await sharp(mark).resize(512, 512).png().toFile(`${OUT}/topoluma-logo-512.png`);
console.log("ok");
