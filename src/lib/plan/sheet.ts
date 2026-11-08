import { bbox, unionBox, type Box, type Plan } from "./model";

/**
 * Sheet geometry for the site plan download: paper, margins, the frame the drawing sits in, and the
 * scale. Pure arithmetic, shared by the panel (to warn before downloading) and the export.
 *
 * At 1:n one metre on the ground is 1000/n mm on paper: 1:200 → 5 mm, 1:500 → 2 mm.
 */

/** Landscape width × height in mm (ISO 216). */
export const SHEET_PAPERS = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594], A0: [1189, 841] } as const;
export type SheetPaper = keyof typeof SHEET_PAPERS;
export const PAPER_ORDER: SheetPaper[] = ["A4", "A3", "A2", "A1", "A0"];

/** Scales offered in the panel (1:n). */
export const SHEET_SCALES = [50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];
/** Scales tried when fitting the drawing, finest first. */
const FIT_SCALES = [50, 100, 200, 250, 500, 1000, 1250, 2000, 2500, 5000, 10000, 20000, 25000, 50000];

export const DPI_CHOICES = [72, 96, 150, 200, 300, 450, 600];
/** Raster quality presets (dpi of images: the presentation, PNG and JPEG). Vector content does not depend on them. */
export const QUALITY_PRESETS = { draft: 96, standard: 150, high: 300, ultra: 600 } as const;
export type QualityPreset = keyof typeof QUALITY_PRESETS;
export const presetOf = (dpi: number): QualityPreset | "custom" => (Object.entries(QUALITY_PRESETS).find(([, v]) => v === dpi)?.[0] as QualityPreset | undefined) ?? "custom";

/** What a browser canvas can reliably hold (Chromium: 16,384 px a side, about 268 Mpx; memory sets the practical limit lower). */
export const MAX_RASTER_PIXELS = 50_000_000;
export const MAX_RASTER_SIDE = 16_384;

export const mmPerMetre = (scale: number) => 1000 / scale;

export interface SheetSettings { paper: SheetPaper; orientation: "landscape" | "portrait" | "auto"; scale: number | null }

export interface SheetGeometry {
  paper: SheetPaper;
  landscape: boolean;
  /** page size in mm */
  W: number;
  H: number;
  /** type and margins grow with the paper (A3 landscape is the design size) */
  k: number;
  margin: number;
  /** height of the title strip under the frame */
  strip: number;
  frame: { x: number; y: number; w: number; h: number };
  /** the scale used (the chosen one, or the fitted one) */
  scale: number;
  /** the finest listed scale at which the drawing fits this paper */
  fitScale: number;
  /** the drawing (with a small margin) fits the frame at `scale` */
  fits: boolean;
  /** size of the drawing on paper at `scale`, mm */
  drawing: [number, number];
  /** centre of the drawing on the ground, plan metres */
  center: [number, number];
}

/** Drawing size on the ground with the breathing room left around it. */
function padded(content: Box): [number, number] {
  return [Math.max(5, content[2] - content[0]) * 1.08, Math.max(5, content[3] - content[1]) * 1.08];
}

function layoutFor(paper: SheetPaper, landscape: boolean) {
  const [a, b] = SHEET_PAPERS[paper];
  const [W, H] = landscape ? [a, b] : [b, a];
  const k = Math.min(W, H) / 297;
  const margin = 10 * k, strip = 20 * k;
  return { W, H, k, margin, strip, frame: { x: margin, y: margin, w: W - 2 * margin, h: H - 2 * margin - strip } };
}

export function sheetGeometry(s: SheetSettings, content: Box): SheetGeometry {
  const [cw, ch] = padded(content);
  const landscape = s.orientation === "auto" ? cw >= ch : s.orientation === "landscape";
  const L = layoutFor(s.paper, landscape);
  const fitsAt = (n: number) => (cw * 1000) / n <= L.frame.w + 1e-6 && (ch * 1000) / n <= L.frame.h + 1e-6;
  const fitScale = FIT_SCALES.find(fitsAt) ?? FIT_SCALES[FIT_SCALES.length - 1];
  const scale = s.scale ?? fitScale;
  return {
    paper: s.paper, landscape, ...L, scale, fitScale, fits: fitsAt(scale),
    drawing: [(cw * 1000) / scale, (ch * 1000) / scale],
    center: [(content[0] + content[2]) / 2, (content[1] + content[3]) / 2],
  };
}

/** Larger papers on which the drawing fits at the chosen scale (for the "does not fit" advice). */
export function papersThatFit(s: SheetSettings, content: Box): SheetPaper[] {
  if (s.scale == null) return [];
  return PAPER_ORDER.filter((p) => PAPER_ORDER.indexOf(p) > PAPER_ORDER.indexOf(s.paper) && sheetGeometry({ ...s, paper: p }, content).fits);
}

/** The highest dpi a canvas can render this page at. */
export function maxRasterDpi(Wmm: number, Hmm: number): number {
  const byArea = Math.sqrt(MAX_RASTER_PIXELS / (Wmm * Hmm)) * 25.4;
  const bySide = (MAX_RASTER_SIDE / Math.max(Wmm, Hmm)) * 25.4;
  return Math.max(36, Math.floor(Math.min(byArea, bySide)));
}

/** What the sheet frames: the visible plan, or the parcel/area when the plan is empty. */
export function sheetContent(plan: Plan, fit: Box | null): Box {
  const off = new Set(plan.sheet.omit);
  const visible = new Set(plan.layers.filter((l) => l.visible && !off.has(`l:${l.id}`)).map((l) => l.id));
  const els = plan.elements.filter((e) => visible.has(e.layer));
  return unionBox(els.map(bbox)) ?? fit ?? [-50, -50, 50, 50];
}

export const planSheetGeometry = (plan: Plan, fit: Box | null): SheetGeometry => sheetGeometry(plan.sheet, sheetContent(plan, fit));

/** Surroundings categories that can be left off the sheet, in panel order. */
export const SURROUNDINGS = [
  ["buildings", "Buildings"],
  ["roads", "Roads, paths and railways"],
  ["water", "Water"],
  ["vegetation", "Parks and woods"],
  ["trees", "Trees around the site"],
  ["contours", "Contours"],
  ["parcel", "Parcel"],
  ["setbacks", "Buildable area (setbacks)"],
  ["files", "Imported files"],
] as const;
export type Surrounding = (typeof SURROUNDINGS)[number][0];

/** The category of an underlay group, by its key. */
export function groupCategory(key: string): Surrounding {
  if (key === "buildings") return "buildings";
  if (key.startsWith("road-") || key === "paths" || key === "rail") return "roads";
  if (key === "water" || key === "rivers") return "water";
  if (key === "green") return "vegetation";
  if (key.startsWith("contours")) return "contours";
  if (key === "parcel") return "parcel";
  if (key === "buildable") return "setbacks";
  return "files";
}
