import fontkit from "@pdf-lib/fontkit";
import { degrees, rgb, StandardFonts, type PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";

/**
 * Fonts for PDFs. Noto Sans (Latin, Greek, Cyrillic) and Noto Sans Georgian, both SIL Open Font
 * Licence 1.1 (public/fonts/OFL.txt), are embedded as subsets so place names and titles in any of
 * these scripts appear as real, selectable text. If the font files cannot be loaded (offline, or a
 * test without a loader) the standard Helvetica fonts are used and unsupported characters become "?".
 */

export const FONT_FILES = {
  regular: "NotoSans-Regular.ttf",
  bold: "NotoSans-Bold.ttf",
  geoRegular: "NotoSansGeorgian-Regular.ttf",
  geoBold: "NotoSansGeorgian-Bold.ttf",
} as const;

type Loader = (file: string) => Promise<Uint8Array>;

const defaultLoader: Loader = async (file) => {
  const origin = (globalThis as { location?: { origin?: string } }).location?.origin;
  if (!origin) throw new Error("no origin to load fonts from");
  const r = await fetch(`${origin}/fonts/${file}`);
  if (!r.ok) throw new Error(`font ${file}: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
};

let loader: Loader = defaultLoader;
const cache = new Map<string, Promise<Uint8Array | null>>();

/** Replace how font files are read (tests read them from disk). */
export function setFontLoader(fn: Loader) { loader = fn; cache.clear(); }

function load(file: string) {
  let p = cache.get(file);
  if (!p) { p = loader(file).catch(() => null); cache.set(file, p); }
  return p;
}

export interface PdfFonts {
  regular: PDFFont;
  bold: PDFFont;
  geoRegular: PDFFont | null;
  geoBold: PDFFont | null;
  /** real Unicode fonts are embedded (otherwise Helvetica with Latin-1 only) */
  unicode: boolean;
}

export async function embedFonts(doc: PDFDocument): Promise<PdfFonts> {
  const [r, b, gr, gb] = await Promise.all([load(FONT_FILES.regular), load(FONT_FILES.bold), load(FONT_FILES.geoRegular), load(FONT_FILES.geoBold)]);
  if (r && b) {
    try {
      doc.registerFontkit(fontkit);
      const [regular, bold] = await Promise.all([doc.embedFont(r, { subset: true }), doc.embedFont(b, { subset: true })]);
      const geoRegular = gr ? await doc.embedFont(gr, { subset: true }) : null;
      const geoBold = gb ? await doc.embedFont(gb, { subset: true }) : null;
      return { regular, bold, geoRegular, geoBold, unicode: true };
    } catch { /* fall through to the standard fonts */ }
  }
  return { regular: await doc.embedFont(StandardFonts.Helvetica), bold: await doc.embedFont(StandardFonts.HelveticaBold), geoRegular: null, geoBold: null, unicode: false };
}

/** Standard PDF fonts only cover Latin-1: strip accents, replace anything else. */
export function latin1(s: string): string {
  const t = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
  let out = "";
  for (const ch of t) { const c = ch.codePointAt(0)!; out += c >= 32 && c <= 255 && c !== 127 ? ch : c === 0x2013 || c === 0x2014 ? "-" : c === 0x2032 || c === 0x2019 ? "'" : c === 0x2026 ? "..." : "?"; }
  return out;
}

const isGeorgian = (c: number) => (c >= 0x10a0 && c <= 0x10ff) || (c >= 0x1c90 && c <= 0x1cbf) || (c >= 0x2d00 && c <= 0x2d2f);

export interface Run { text: string; font: PDFFont }

/** Split text into runs per font: Georgian letters in Noto Sans Georgian, the rest in Noto Sans. */
export function textRuns(f: PdfFonts, s: string, bold = false): Run[] {
  const main = bold ? f.bold : f.regular;
  if (!f.unicode) return [{ text: latin1(s), font: main }];
  const geo = (bold ? f.geoBold : f.geoRegular) ?? null;
  const clean = s.replace(/[\u0000-\u001f\u007f]/g, " ");
  const out: Run[] = [];
  for (const ch of clean) {
    const font = geo && isGeorgian(ch.codePointAt(0)!) ? geo : main;
    const last = out[out.length - 1];
    if (last && last.font === font) last.text += ch; else out.push({ text: ch, font });
  }
  return out;
}

/** Width in points of `s` at `sizePt`. */
export function textWidth(f: PdfFonts, s: string, sizePt: number, bold = false): number {
  return textRuns(f, s, bold).reduce((w, r) => w + r.font.widthOfTextAtSize(r.text, sizePt), 0);
}

function hex(h: string) {
  const v = parseInt(h.replace("#", "").slice(0, 6), 16) || 0;
  return rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255);
}

/** Draw text starting at (x, y) in points (y up), rotated counter-clockwise by `angle` degrees. */
export function drawRuns(page: PDFPage, f: PdfFonts, s: string, o: { x: number; y: number; sizePt: number; color?: string; angle?: number; bold?: boolean; opacity?: number }) {
  const a = ((o.angle ?? 0) * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
  let adv = 0;
  for (const r of textRuns(f, s, o.bold)) {
    if (!r.text) continue;
    page.drawText(r.text, { x: o.x + adv * c, y: o.y + adv * sn, size: o.sizePt, font: r.font, color: hex(o.color ?? "#1d1f23"), rotate: degrees(o.angle ?? 0), opacity: o.opacity });
    adv += r.font.widthOfTextAtSize(r.text, o.sizePt);
  }
  return adv;
}
