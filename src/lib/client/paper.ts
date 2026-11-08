/** Small helpers shared by the printed sheets (insolation, site analysis). */

export const MM = 72 / 25.4;
export const PAPER = { A4: [297, 210], A3: [420, 297], A2: [594, 420], A1: [841, 594] } as const satisfies Record<string, readonly [number, number]>;
export type PaperSize = keyof typeof PAPER;

/** Pixels per inch for a raster export: 200, less on large sheets so the image stays under about 8,000 px. */
export function rasterDpi(paper: PaperSize, want = 200) {
  return Math.min(want, Math.floor((8000 / PAPER[paper][0]) * 25.4));
}

export function slug(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase().slice(0, 60) || "site";
}

/** Georgian letters in the national romanisation (as on road signs), for the standard PDF fonts. */
const KA: Record<string, string> = {
  ა: "a", ბ: "b", გ: "g", დ: "d", ე: "e", ვ: "v", ზ: "z", თ: "t", ი: "i", კ: "k", ლ: "l", მ: "m", ნ: "n", ო: "o", პ: "p", ჟ: "zh",
  რ: "r", ს: "s", ტ: "t", უ: "u", ფ: "p", ქ: "k", ღ: "gh", ყ: "q", შ: "sh", ჩ: "ch", ც: "ts", ძ: "dz", წ: "ts", ჭ: "ch", ხ: "kh", ჯ: "j", ჰ: "h",
};

/** Latin-1 only for the standard PDF fonts (Georgian is romanised; other scripts become "?"). */
export function latin(s: string) {
  let out = "";
  for (const ch of s.normalize("NFD").replace(/[̀-ͯ]/g, "")) {
    const c = ch.codePointAt(0)!;
    if (KA[ch]) { out += KA[ch]; continue; }
    out += c >= 32 && c <= 255 ? ch : c === 0x2212 || c === 0x2013 || c === 0x2014 ? "-" : c === 0x2009 || c === 0x202f ? " " : "?";
  }
  return out;
}

export function b64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function canvasPng(c: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/png"));
  if (!blob) throw new Error("Could not read the rendered image.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** A JPEG of the canvas on its white background (quality 0.92 unless given). */
export async function canvasJpeg(c: HTMLCanvasElement, quality = 0.92): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", quality));
  if (!blob) throw new Error("Could not read the rendered image.");
  return new Uint8Array(await blob.arrayBuffer());
}

/** "#rrggbb" as 0–1 channels. */
export function rgb01(c: string): [number, number, number] {
  const v = parseInt(c.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

/** A rough width of Helvetica text, for wrapping before the fonts are loaded. */
export function textWidth(s: string, size: number, bold = false) {
  let w = 0;
  for (const ch of s) w += /[il.,:;'|!]/.test(ch) ? 0.25 : /[mwMW@]/.test(ch) ? 0.85 : /[A-Z0-9]/.test(ch) ? 0.64 : ch === " " ? 0.28 : 0.52;
  return w * size * (bold ? 1.06 : 1);
}

/** Lines of at most `width` mm. */
export function wrap(s: string, size: number, width: number, bold = false): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(next, size, bold) > width) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** A round length (1, 2 or 5 × 10ⁿ) no longer than `max`. */
export function niceLength(max: number) {
  const p = 10 ** Math.floor(Math.log10(Math.max(1e-9, max)));
  for (const m of [5, 2, 1]) if (m * p <= max) return m * p;
  return p;
}
