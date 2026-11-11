import { PDFDocument, rgb, LineCapStyle } from "pdf-lib";
import { drawRuns, embedFonts, textWidth } from "@/lib/export/fonts";
import { zipSync } from "fflate";
import type { SunModel } from "@/lib/geo/sun-model";
import { clock, localToUtc, sunDay, sunPath, sunPosition, utcLabel, type IsoDate } from "@/lib/geo/sun";
import { canvasJpeg, latin, PAPER, rasterDpi, slug, type PaperSize } from "@/lib/client/paper";
import { makeRenderer, SUN_COLORS, SunScene, THREE, VIEW_AZIMUTH, type ViewDir } from "./sun-scene";

export interface SheetInput {
  model: SunModel;
  /** plan image for the terrain (the shown layers) */
  drape: ImageBitmap | null;
  visible: { buildings: boolean; trees: boolean; bridges: boolean };
  title: string;
  lat: number;
  lng: number;
  tz: string;
  dates: { date: IsoDate; label: string }[];
  /** "noon" or a clock time HH:MM for the shadows and the sun on each panel */
  time: string;
  view: ViewDir;
  paper: PaperSize;
  formats: ("pdf" | "png" | "jpg" | "svg")[];
}

export interface SheetFile { name: string; mime: string; data: Uint8Array }

type Pt = [number, number];
type Prim =
  | { t: "poly"; pts: Pt[]; stroke: string; width: number; close?: boolean; opacity?: number }
  | { t: "circle"; x: number; y: number; r: number; fill: string; stroke?: string; width?: number }
  | { t: "text"; x: number; y: number; s: string; size: number; color: string; bold?: boolean; align?: "left" | "center" | "right" }
  | { t: "image"; x: number; y: number; w: number; h: number; png: Uint8Array };

const MM = 72 / 25.4;
const ELEVATION = 30;
const RENDER_DPI = 200;

async function canvasPng(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
  if (!blob) throw new Error("Could not read the rendered image.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** Lay out and draw the sheet: title, one panel per date (model with shadows, compass, sun path, times). */
export async function buildSheet(inp: SheetInput): Promise<{ W: number; H: number; prims: Prim[]; summary: { date: IsoDate; sunrise: string | null; noon: string; sunset: string | null }[] }> {
  const [W, H] = PAPER[inp.paper];
  const k = W / 420; // sizes are designed for A3
  const M = 12 * k;
  const prims: Prim[] = [];
  const instant0 = inp.dates[0] ? localToUtc(...(inp.dates[0].date.split("-").map(Number) as [number, number, number]), 12, 0, inp.tz) : Date.now();
  prims.push({ t: "text", x: M, y: M + 9 * k, s: "Insolation", size: 9 * k, color: "#1d1f23", bold: false });
  const shadowNote = inp.time === "noon" ? "sun and shadows at solar noon" : `sun and shadows at ${inp.time}`;
  prims.push({ t: "text", x: M, y: M + 15.5 * k, s: `${inp.title} · ${inp.lat.toFixed(5)}, ${inp.lng.toFixed(5)} · times in ${inp.tz} (${utcLabel(instant0, inp.tz)}) · ${shadowNote}`, size: 3 * k, color: "#5b6068" });
  prims.push({ t: "text", x: W - M, y: H - M + 4 * k, s: "Sun positions: NOAA solar calculator · Map data © OpenStreetMap contributors (ODbL) · Elevation © Mapterhorn, Copernicus · Terraslice", size: 2.2 * k, color: "#8a8f96", align: "right" });

  const n = inp.dates.length;
  const cols = n === 1 ? 1 : 2, rows = n <= 2 ? 1 : 2;
  const top = M + 22 * k, bottom = H - M - 2 * k;
  const cw = (W - 2 * M) / cols, ch = (bottom - top) / rows;

  const canvas = document.createElement("canvas");
  const renderer = makeRenderer(canvas, { preserve: true, alpha: true });
  renderer.setPixelRatio(1);
  const scene = new SunScene(inp.model);
  scene.overlay.visible = false;
  scene.setDrape(inp.drape);
  scene.setVisible(inp.visible);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 10);
  const summary: { date: IsoDate; sunrise: string | null; noon: string; sunset: string | null }[] = [];
  try {
    for (let i = 0; i < n; i++) {
      const { date, label } = inp.dates[i];
      const px0 = M + (i % cols) * cw, py0 = top + Math.floor(i / cols) * ch;
      const labelSize = 3.6 * k;
      prims.push({ t: "text", x: px0 + 4 * k, y: py0 + labelSize, s: label, size: labelSize, color: "#1d1f23", bold: true });
      // the drawing below the label
      const dx = px0 + 2 * k, dy = py0 + labelSize + 2 * k, dw = cw - 4 * k, dh = ch - labelSize - 4 * k;
      // large sheets render the models at a lower resolution, so the drawing buffer stays within what GPUs allow
      const dpi = Math.min(RENDER_DPI, (4096 / Math.max(dw, dh)) * 25.4);
      const pxW = Math.round((dw / 25.4) * dpi), pxH = Math.round((dh / 25.4) * dpi);
      renderer.setSize(pxW, pxH, false);
      scene.frame(camera, dw / dh, VIEW_AZIMUTH[inp.view], ELEVATION, 0.07);
      const toMm = (p: InstanceType<typeof THREE.Vector3>): Pt => { const q = p.clone().project(camera); return [dx + ((q.x + 1) / 2) * dw, dy + ((1 - q.y) / 2) * dh]; };

      const day = sunDay(date, inp.lat, inp.lng, inp.tz);
      const path = sunPath(day, inp.lat, inp.lng, 120);
      const [yy, mm, dd] = date.split("-").map(Number);
      const t = inp.time === "noon" ? day.noon.getTime() : localToUtc(yy, mm, dd, Number(inp.time.slice(0, 2)), Number(inp.time.slice(3, 5)), inp.tz);
      const pos = sunPosition(t, inp.lat, inp.lng);
      const up = day.polar !== "night" && pos.altitude > 0;
      summary.push({ date, sunrise: day.sunrise ? clock(day.sunrise, inp.tz) : null, noon: clock(day.noon, inp.tz), sunset: day.sunset ? clock(day.sunset, inp.tz) : null });

      // compass behind the model
      const R = scene.ringRadius;
      const circle = (r: number) => Array.from({ length: 241 }, (_, j) => { const a = (j / 240) * Math.PI * 2; return toMm(scene.at(Math.cos(a) * r, Math.sin(a) * r, 0)); });
      prims.push({ t: "poly", pts: circle(R), stroke: SUN_COLORS.ring, width: 0.25 * k });
      prims.push({ t: "poly", pts: circle(R * 1.035), stroke: SUN_COLORS.ring, width: 0.25 * k });
      for (let deg = 0; deg < 360; deg += 15) {
        const a = (deg * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a);
        prims.push({ t: "poly", pts: [toMm(scene.at(s * R, c * R, 0)), toMm(scene.at(s * R * 1.035, c * R * 1.035, 0))], stroke: SUN_COLORS.ring, width: 0.2 * k });
      }
      for (const deg of [0, 90]) {
        const a = (deg * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a);
        prims.push({ t: "poly", pts: [toMm(scene.at(-s * R, -c * R, 0)), toMm(scene.at(s * R, c * R, 0))], stroke: "#c3c6ca", width: 0.18 * k });
      }
      for (const [name, deg] of [["N", 0], ["E", 90], ["S", 180], ["W", 270]] as const) {
        const a = (deg * Math.PI) / 180;
        const [x, y] = toMm(scene.at(Math.sin(a) * R * 1.13, Math.cos(a) * R * 1.13, 0));
        prims.push({ t: "text", x, y: y + 1.1 * k, s: name, size: 2.9 * k, color: "#1d1f23", align: "center", bold: true });
      }

      // the model lit by the sun
      scene.setSun(up ? pos : null);
      renderer.render(scene.scene, camera);
      prims.push({ t: "image", x: dx, y: dy, w: dw, h: dh, png: await canvasPng(canvas) });

      // the day's arc, the sun and the times on top
      if (path.length > 1) {
        prims.push({ t: "poly", pts: path.map((p) => toMm(scene.dome(p))), stroke: SUN_COLORS.path, width: 0.55 * k });
        const lab = (p: Pt, s: string, color: string, below: boolean) => prims.push({ t: "text", x: p[0], y: p[1] + (below ? 3.6 * k : -2.4 * k), s, size: 2.5 * k, color, align: "center", bold: true });
        if (day.sunrise) { const p = toMm(scene.dome(path[0])); prims.push({ t: "circle", x: p[0], y: p[1], r: 0.7 * k, fill: SUN_COLORS.sunrise }); lab(p, clock(day.sunrise, inp.tz), SUN_COLORS.sunrise, true); }
        if (day.sunset) { const p = toMm(scene.dome(path[path.length - 1])); prims.push({ t: "circle", x: p[0], y: p[1], r: 0.7 * k, fill: SUN_COLORS.sunset }); lab(p, clock(day.sunset, inp.tz), SUN_COLORS.sunset, true); }
        if (up) {
          const p = toMm(scene.dome(pos));
          prims.push({ t: "circle", x: p[0], y: p[1], r: 2.6 * k, fill: SUN_COLORS.path });
          prims.push({ t: "text", x: p[0], y: p[1] - 4 * k, s: clock(t, inp.tz), size: 2.5 * k, color: SUN_COLORS.noon, align: "center", bold: true });
        }
      }
      if (day.polar === "night") prims.push({ t: "text", x: dx + dw / 2, y: dy + 6 * k, s: "The sun does not rise on this date", size: 2.6 * k, color: "#5b6068", align: "center" });
      else if (!up) prims.push({ t: "text", x: dx + dw / 2, y: dy + 6 * k, s: `The sun is below the horizon at ${clock(t, inp.tz)}`, size: 2.6 * k, color: "#5b6068", align: "center" });
    }
  } finally {
    scene.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
  return { W, H, prims, summary };
}

// --- output -----------------------------------------------------------------------------------

function hex(c: string) {
  const v = parseInt(c.slice(1), 16);
  return rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}

export async function sheetPdf(W: number, H: number, prims: Prim[], title: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(latin(`${title} - insolation`));
  doc.setCreator("Terraslice");
  const page = doc.addPage([W * MM, H * MM]);
  const fonts = await embedFonts(doc);
  for (const p of prims) {
    if (p.t === "poly") {
      if (p.pts.length < 2) continue;
      const d = p.pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(3)} ${y.toFixed(3)}`).join(" ") + (p.close ? " Z" : "");
      page.drawSvgPath(d, { x: 0, y: H * MM, scale: MM, borderColor: hex(p.stroke), borderWidth: p.width * MM, borderLineCap: LineCapStyle.Round, borderOpacity: p.opacity });
    } else if (p.t === "circle") {
      page.drawCircle({ x: p.x * MM, y: (H - p.y) * MM, size: p.r * MM, color: hex(p.fill), borderColor: p.stroke ? hex(p.stroke) : undefined, borderWidth: p.stroke ? (p.width ?? 0.2) * MM : 0 });
    } else if (p.t === "text") {
      const s = p.s, size = p.size * MM;
      const w = textWidth(fonts, s, size, p.bold);
      const x = p.align === "center" ? p.x * MM - w / 2 : p.align === "right" ? p.x * MM - w : p.x * MM;
      drawRuns(page, fonts, s, { x, y: (H - p.y) * MM, sizePt: size, color: p.color, bold: p.bold });
    } else {
      const img = await doc.embedPng(p.png);
      page.drawImage(img, { x: p.x * MM, y: (H - p.y - p.h) * MM, width: p.w * MM, height: p.h * MM });
    }
  }
  return doc.save();
}

function b64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sheetSvg(W: number, H: number, prims: Prim[]): string {
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">`, `<rect width="${W}" height="${H}" fill="#ffffff"/>`];
  for (const p of prims) {
    if (p.t === "poly") out.push(`<polyline points="${p.pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ")}" fill="none" stroke="${p.stroke}" stroke-width="${p.width.toFixed(3)}" stroke-linecap="round" stroke-linejoin="round"${p.opacity !== undefined ? ` stroke-opacity="${p.opacity}"` : ""}/>`);
    else if (p.t === "circle") out.push(`<circle cx="${p.x.toFixed(2)}" cy="${p.y.toFixed(2)}" r="${p.r.toFixed(2)}" fill="${p.fill}"/>`);
    else if (p.t === "text") out.push(`<text x="${p.x.toFixed(2)}" y="${p.y.toFixed(2)}" font-size="${p.size.toFixed(2)}" fill="${p.color}"${p.bold ? ' font-weight="700"' : ""}${p.align === "center" ? ' text-anchor="middle"' : p.align === "right" ? ' text-anchor="end"' : ""}>${esc(p.s)}</text>`);
    else out.push(`<image x="${p.x.toFixed(2)}" y="${p.y.toFixed(2)}" width="${p.w.toFixed(2)}" height="${p.h.toFixed(2)}" href="data:image/png;base64,${b64(p.png)}"/>`);
  }
  out.push("</svg>");
  return out.join("\n");
}

export async function sheetPng(W: number, H: number, prims: Prim[], dpi = 150): Promise<Uint8Array> {
  return canvasPng(await sheetCanvas(W, H, prims, dpi));
}

async function sheetCanvas(W: number, H: number, prims: Prim[], dpi: number): Promise<HTMLCanvasElement> {
  const s = dpi / 25.4;
  const c = document.createElement("canvas");
  c.width = Math.round(W * s); c.height = Math.round(H * s);
  const g = c.getContext("2d")!;
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height);
  g.lineCap = "round"; g.lineJoin = "round";
  for (const p of prims) {
    if (p.t === "poly") {
      g.beginPath(); p.pts.forEach(([x, y], i) => (i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s)));
      if (p.close) g.closePath();
      g.strokeStyle = p.stroke; g.lineWidth = p.width * s; g.globalAlpha = p.opacity ?? 1; g.stroke(); g.globalAlpha = 1;
    } else if (p.t === "circle") {
      g.beginPath(); g.arc(p.x * s, p.y * s, p.r * s, 0, Math.PI * 2); g.fillStyle = p.fill; g.fill();
    } else if (p.t === "text") {
      g.font = `${p.bold ? "700 " : ""}${p.size * s}px Helvetica, Arial, sans-serif`;
      g.fillStyle = p.color; g.textAlign = p.align ?? "left"; g.textBaseline = "alphabetic";
      g.fillText(p.s, p.x * s, p.y * s);
    } else {
      const bmp = await createImageBitmap(new Blob([p.png as BlobPart], { type: "image/png" }));
      g.drawImage(bmp, p.x * s, p.y * s, p.w * s, p.h * s);
      bmp.close();
    }
  }
  return c;
}

/** The insolation sheet in the chosen formats (zipped when there is more than one). */
export async function renderInsolationSheet(inp: SheetInput): Promise<SheetFile> {
  const { W, H, prims } = await buildSheet(inp);
  const base = `${slug(inp.title)}_insolation`;
  const files: SheetFile[] = [];
  for (const f of inp.formats) {
    if (f === "pdf") files.push({ name: `${base}.pdf`, mime: "application/pdf", data: await sheetPdf(W, H, prims, inp.title) });
    if (f === "svg") files.push({ name: `${base}.svg`, mime: "image/svg+xml", data: new TextEncoder().encode(sheetSvg(W, H, prims)) });
    if (f === "png") files.push({ name: `${base}.png`, mime: "image/png", data: await sheetPng(W, H, prims, rasterDpi(inp.paper, 150)) });
    if (f === "jpg") files.push({ name: `${base}.jpg`, mime: "image/jpeg", data: await canvasJpeg(await sheetCanvas(W, H, prims, rasterDpi(inp.paper, 150))) });
  }
  if (files.length === 1) return files[0];
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) entries[f.name] = f.data;
  return { name: `${base}.zip`, mime: "application/zip", data: zipSync(entries, { level: 6 }) };
}
