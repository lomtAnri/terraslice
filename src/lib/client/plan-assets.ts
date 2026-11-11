"use client";

/**
 * Reading pictures for the site plan: PNG, JPEG, WEBP, TIFF, SVG and PDF pages. Everything ends up
 * as a PNG or JPEG (what PDF files can embed) plus a decoded bitmap for drawing. The user's file
 * itself is never changed; PDF pages are rendered to a picture at a chosen resolution.
 */

export type PlanFileKind = "png" | "jpeg" | "webp" | "tiff" | "svg" | "pdf" | "dxf";

/** Largest file accepted for the plan (the same as a stored project file). */
export const MAX_PLAN_FILE_BYTES = 60 * 1024 * 1024;
/** Largest picture kept: memory for a canvas, and a sensible project size. */
export const MAX_IMAGE_PIXELS = 40_000_000;
export const MAX_IMAGE_SIDE = 12_000;

export const PLAN_ACCEPT = ".png,.jpg,.jpeg,.webp,.tif,.tiff,.svg,.pdf,.dxf";

const startsWith = (b: Uint8Array, sig: number[]) => sig.every((v, i) => b[i] === v);

/** What a file is, from its content first and its name second. */
export function planFileKind(name: string, bytes: Uint8Array): PlanFileKind | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])) return "png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return "webp";
  if (startsWith(bytes, [0x49, 0x49, 0x2a, 0x00]) || startsWith(bytes, [0x4d, 0x4d, 0x00, 0x2a])) return "tiff";
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46])) return "pdf";
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const head = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart().toLowerCase();
  if (ext === "svg" || head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"))) return "svg";
  if (ext === "dxf") return "dxf";
  if (ext === "dwg" || startsWith(bytes, [0x41, 0x43, 0x31, 0x30])) return null; // "AC10…": DWG
  return null;
}

/** Why a file cannot be read, in words for the import list. */
export function unsupportedReason(name: string, bytes: Uint8Array): string {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (ext === "dwg" || startsWith(bytes, [0x41, 0x43, 0x31, 0x30])) return "DWG cannot be read in the browser. In your CAD program use Save As → DXF (AutoCAD 2018 DXF or older), then import the DXF.";
  if (["obj", "glb", "gltf", "fbx", "skp", "3dm"].includes(ext)) return "3D models are not placed in the 2D plan. Export a plan view as PDF, PNG or DXF instead.";
  if (["heic", "heif", "bmp", "gif"].includes(ext)) return "This picture format is not supported. Save it as PNG or JPEG.";
  return "This file type is not supported here. Use PNG, JPEG, WEBP, TIFF, SVG, PDF or DXF.";
}

export interface DecodedImage {
  bytes: Uint8Array;
  mime: "image/png" | "image/jpeg";
  w: number;
  h: number;
  bitmap: ImageBitmap;
  /** the picture was made smaller to stay within the limits */
  reduced: boolean;
}

function canvasOf(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  return c;
}

async function canvasBytes(c: HTMLCanvasElement, mime: "image/png" | "image/jpeg", q = 0.92): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, mime, q));
  if (!blob) throw new Error("The picture could not be encoded (it may be too large for this browser).");
  return new Uint8Array(await blob.arrayBuffer());
}

/** The size that keeps a picture within the pixel limits. */
export function fitWithin(w: number, h: number): { w: number; h: number; reduced: boolean } {
  const k = Math.min(1, Math.sqrt(MAX_IMAGE_PIXELS / (w * h)), MAX_IMAGE_SIDE / Math.max(w, h));
  return k >= 1 ? { w, h, reduced: false } : { w: Math.max(1, Math.floor(w * k)), h: Math.max(1, Math.floor(h * k)), reduced: true };
}

/** Re-draw a source into PNG at most the allowed size. */
async function toPng(src: CanvasImageSource, w: number, h: number): Promise<DecodedImage> {
  const f = fitWithin(w, h);
  const c = canvasOf(f.w, f.h);
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, f.w, f.h);
  const bytes = await canvasBytes(c, "image/png");
  return { bytes, mime: "image/png", w: f.w, h: f.h, bitmap: await createImageBitmap(c), reduced: f.reduced };
}

/** PNG, JPEG, WEBP, TIFF or SVG to a stored picture. */
export async function decodeRaster(kind: PlanFileKind, bytes: Uint8Array): Promise<DecodedImage> {
  if (kind === "png" || kind === "jpeg") {
    const mime = kind === "png" ? "image/png" : "image/jpeg";
    const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: mime }));
    const f = fitWithin(bitmap.width, bitmap.height);
    if (!f.reduced) return { bytes, mime, w: bitmap.width, h: bitmap.height, bitmap, reduced: false };
    const out = await toPng(bitmap, bitmap.width, bitmap.height);
    bitmap.close();
    return out;
  }
  if (kind === "webp") {
    const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: "image/webp" }));
    const out = await toPng(bitmap, bitmap.width, bitmap.height);
    bitmap.close();
    return out;
  }
  if (kind === "tiff") {
    const UTIF = (await import("utif")).default;
    const ifds = UTIF.decode(bytes);
    const first = ifds.find((d) => d.width > 0 && d.height > 0) ?? ifds[0];
    if (!first) throw new Error("No picture was found in this TIFF.");
    UTIF.decodeImage(bytes, first);
    const { width: w, height: h } = first;
    if (!(w > 0 && h > 0)) throw new Error("This TIFF could not be decoded (unsupported compression).");
    if (w * h > 400_000_000) throw new Error("This TIFF is too large to open in the browser.");
    const rgba = UTIF.toRGBA8(first);
    const c = canvasOf(w, h);
    const px = new Uint8ClampedArray(w * h * 4);
    px.set(rgba.subarray(0, w * h * 4));
    c.getContext("2d")!.putImageData(new ImageData(px, w, h), 0, 0);
    return toPng(c, w, h);
  }
  if (kind === "svg") {
    const text = new TextDecoder().decode(bytes);
    // size from width/height or the viewBox, drawn at up to 4000 px on the long side
    const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text);
    const wAttr = /<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i.exec(text), hAttr = /<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i.exec(text);
    const w0 = Number(vb?.[1] ?? wAttr?.[1] ?? 1000), h0 = Number(vb?.[2] ?? hAttr?.[1] ?? 1000);
    const k = 4000 / Math.max(w0, h0);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/svg+xml" }));
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      return await toPng(img, Math.max(1, Math.round(w0 * k)), Math.max(1, Math.round(h0 * k)));
    } finally { URL.revokeObjectURL(url); }
  }
  throw new Error("Not a picture.");
}

// --- PDF ------------------------------------------------------------------------------------------

export interface PdfFile {
  pages: number;
  /** page size in mm (as printed) */
  pageMm(n: number): Promise<[number, number]>;
  thumbnail(n: number, maxPx?: number): Promise<string>;
  render(n: number, dpi: number): Promise<DecodedImage & { dpi: number }>;
  destroy(): void;
}

const PT_MM = 25.4 / 72;

export async function openPdf(bytes: Uint8Array): Promise<PdfFile> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
  // pdf.js keeps the buffer it is given; pass a copy so the caller's bytes stay usable
  const task = pdfjs.getDocument({ data: bytes.slice() });
  const doc = await task.promise;
  const draw = async (n: number, scale: number) => {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale });
    const c = canvasOf(Math.max(1, Math.floor(vp.width)), Math.max(1, Math.floor(vp.height)));
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff"; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvas: c, canvasContext: g, viewport: vp }).promise;
    page.cleanup();
    return c;
  };
  return {
    pages: doc.numPages,
    async pageMm(n) { const p = await doc.getPage(n); const vp = p.getViewport({ scale: 1 }); return [vp.width * PT_MM, vp.height * PT_MM]; },
    async thumbnail(n, maxPx = 220) {
      const p = await doc.getPage(n); const vp = p.getViewport({ scale: 1 });
      const c = await draw(n, maxPx / Math.max(vp.width, vp.height));
      return c.toDataURL("image/png");
    },
    async render(n, dpi) {
      const p = await doc.getPage(n); const vp = p.getViewport({ scale: 1 });
      // keep within the pixel limits by lowering the resolution, and say so
      const want = dpi / 72;
      const f = fitWithin(Math.ceil(vp.width * want), Math.ceil(vp.height * want));
      const scale = f.reduced ? f.w / vp.width : want;
      const c = await draw(n, scale);
      const bytes = await canvasBytes(c, "image/png");
      return { bytes, mime: "image/png", w: c.width, h: c.height, bitmap: await createImageBitmap(c), reduced: f.reduced, dpi: Math.round(scale * 72) };
    },
    destroy() { void task.destroy(); },
  };
}
