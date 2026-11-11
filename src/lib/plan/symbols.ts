import type { XY } from "../geo/types";

/**
 * Landscape and site furniture symbols, drawn to scale: each is a few closed or open outlines in
 * metres around its insertion point (x east, y north, facing east before rotation). The same
 * outlines are drawn on screen, in the presentation and in PDF/SVG sheets.
 */

export const SYMBOLS = ["shrub", "hedge", "bench", "lamp", "bin", "bikes", "car", "person", "accessible"] as const;
export type SymbolKind = (typeof SYMBOLS)[number];
/** symbols offered in the tool (the accessible sign is placed by parking rows, but can be placed by hand too) */
export const SYMBOL_NAME: Record<SymbolKind, string> = {
  shrub: "Shrub", hedge: "Hedge (2 m)", bench: "Bench", lamp: "Street light", bin: "Litter bin", bikes: "Bike stands (4)", car: "Car", person: "Person", accessible: "Accessible sign",
};

export interface SymbolPrim {
  pts: XY[];
  closed: boolean;
  fill: string | null;
  stroke: string | null;
  /** line weight on paper (mm) */
  w: number;
}

const ring = (cx: number, cy: number, r: number, n = 20, wobble = 0, seed = 1): XY[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const k = wobble ? 1 + wobble * Math.sin(a * 5 + seed) * Math.cos(a * 3 - seed) : 1;
    return [cx + r * k * Math.cos(a), cy + r * k * Math.sin(a)] as XY;
  });
const box = (x0: number, y0: number, x1: number, y1: number): XY[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const roundedBox = (x0: number, y0: number, x1: number, y1: number, r: number): XY[] => {
  const out: XY[] = [];
  const corner = (cx: number, cy: number, a0: number) => { for (let i = 0; i <= 4; i++) { const a = a0 + (i / 4) * (Math.PI / 2); out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  corner(x1 - r, y0 + r, -Math.PI / 2); corner(x1 - r, y1 - r, 0); corner(x0 + r, y1 - r, Math.PI / 2); corner(x0 + r, y0 + r, Math.PI);
  return out;
};

const INK = "#3b3f45";
const GREEN = "#7fae6b", GREEN_DARK = "#4f7a43";

/** The outlines of a symbol at its natural size. */
export function symbolShape(kind: SymbolKind): SymbolPrim[] {
  switch (kind) {
    case "shrub":
      return [
        { pts: ring(0, 0, 0.6, 28, 0.12, 2), closed: true, fill: GREEN, stroke: GREEN_DARK, w: 0.18 },
        { pts: ring(0.12, 0.1, 0.28, 16, 0.15, 5), closed: true, fill: "#97c283", stroke: null, w: 0 },
      ];
    case "hedge":
      return [{ pts: roundedBox(-1, -0.35, 1, 0.35, 0.3), closed: true, fill: GREEN, stroke: GREEN_DARK, w: 0.18 }];
    case "bench":
      return [
        { pts: box(-0.9, -0.25, 0.9, 0.25), closed: true, fill: "#d8c3a1", stroke: INK, w: 0.18 },
        { pts: box(-0.9, 0.25, 0.9, 0.35), closed: true, fill: INK, stroke: null, w: 0 },
        { pts: [[-0.9, 0], [0.9, 0]], closed: false, fill: null, stroke: INK, w: 0.1 },
      ];
    case "lamp":
      return [
        { pts: ring(0, 0, 0.18, 16), closed: true, fill: INK, stroke: null, w: 0 },
        { pts: ring(0, 0, 0.45, 24), closed: true, fill: null, stroke: INK, w: 0.13 },
        { pts: [[-0.6, 0], [0.6, 0]], closed: false, fill: null, stroke: INK, w: 0.1 },
        { pts: [[0, -0.6], [0, 0.6]], closed: false, fill: null, stroke: INK, w: 0.1 },
      ];
    case "bin":
      return [
        { pts: ring(0, 0, 0.3, 20), closed: true, fill: "#e8e6e1", stroke: INK, w: 0.18 },
        { pts: ring(0, 0, 0.16, 16), closed: true, fill: null, stroke: INK, w: 0.1 },
      ];
    case "bikes": {
      const out: SymbolPrim[] = [{ pts: box(-1.6, -0.9, 1.6, 0.9), closed: true, fill: null, stroke: INK, w: 0.13 }];
      for (const x of [-1.2, -0.4, 0.4, 1.2]) out.push({ pts: [[x, -0.9], [x, 0.9]], closed: false, fill: null, stroke: INK, w: 0.25 });
      return out;
    }
    case "car":
      return [
        { pts: roundedBox(-2.25, -0.9, 2.25, 0.9, 0.35), closed: true, fill: "#f4f4f2", stroke: INK, w: 0.18 },
        { pts: [[0.55, -0.75], [1.15, -0.65], [1.15, 0.65], [0.55, 0.75]], closed: true, fill: "#b9c3cc", stroke: INK, w: 0.1 },
        { pts: [[-1.15, -0.7], [-1.55, -0.6], [-1.55, 0.6], [-1.15, 0.7]], closed: true, fill: "#b9c3cc", stroke: INK, w: 0.1 },
        { pts: box(-1.15, -0.72, 0.55, 0.72), closed: true, fill: null, stroke: INK, w: 0.1 },
      ];
    case "person":
      return [
        { pts: [[-0.12, -0.28], [0.12, -0.28], [0.18, 0], [0.12, 0.28], [-0.12, 0.28], [-0.18, 0]], closed: true, fill: "#5b6068", stroke: null, w: 0 },
        { pts: ring(0, 0, 0.12, 14), closed: true, fill: "#2b2f35", stroke: null, w: 0 },
      ];
    case "accessible": {
      // the wheelchair pictogram on a blue square, 1.2 m
      const out: SymbolPrim[] = [{ pts: box(-0.6, -0.6, 0.6, 0.6), closed: true, fill: "#2f6fb3", stroke: null, w: 0 }];
      const W = "#ffffff";
      out.push({ pts: ring(-0.02, 0.38, 0.09, 12), closed: true, fill: W, stroke: null, w: 0 });
      out.push({ pts: ring(-0.06, -0.2, 0.26, 24).slice(4, 22), closed: false, fill: null, stroke: W, w: 0.5 });
      out.push({ pts: [[-0.04, 0.24], [-0.06, -0.05], [0.18, -0.05], [0.3, -0.32]], closed: false, fill: null, stroke: W, w: 0.5 });
      out.push({ pts: [[-0.05, 0.1], [0.14, 0.1]], closed: false, fill: null, stroke: W, w: 0.4 });
      return out;
    }
  }
}

/** A symbol's outlines placed at `at`, turned `deg` anticlockwise and scaled by `k`. */
export function placeSymbol(kind: SymbolKind, at: XY, deg = 0, k = 1): SymbolPrim[] {
  const a = (deg * Math.PI) / 180, c = Math.cos(a) * k, s = Math.sin(a) * k;
  return symbolShape(kind).map((p) => ({ ...p, pts: p.pts.map(([x, y]) => [at[0] + x * c - y * s, at[1] + x * s + y * c] as XY) }));
}
