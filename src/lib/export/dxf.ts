import type { Mesh } from "../geo/mesh";
import type { XY } from "../geo/types";

/** Minimal DXF R12 (AC1009) writer — the most widely readable DXF flavour (AutoCAD, ArchiCAD, Revit, Rhino, SketchUp, QGIS). */
export interface DxfLayer { name: string; color: number }

const n = (v: number) => (Math.abs(v) < 1e-9 ? "0" : Number(v.toFixed(4)).toString());

export class DxfWriter {
  private out: string[] = [];
  private layers = new Map<string, number>();
  private ext = { minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity };

  layer(name: string, color: number): string {
    const clean = name.toUpperCase().replace(/[^A-Z0-9_\-$]/g, "_").slice(0, 31);
    if (!this.layers.has(clean)) this.layers.set(clean, color);
    return clean;
  }

  private g(code: number, value: string | number) {
    this.out.push(String(code), typeof value === "number" ? n(value) : value);
  }

  private grow(x: number, y: number, z = 0) {
    const e = this.ext;
    if (x < e.minX) e.minX = x; if (y < e.minY) e.minY = y; if (z < e.minZ) e.minZ = z;
    if (x > e.maxX) e.maxX = x; if (y > e.maxY) e.maxY = y; if (z > e.maxZ) e.maxZ = z;
  }

  /** 2D polyline at a constant elevation (contours get their height this way). */
  polyline(layer: string, pts: XY[], closed: boolean, elevation = 0) {
    if (pts.length < 2) return;
    this.g(0, "POLYLINE"); this.g(8, layer); this.g(66, 1);
    this.g(10, 0); this.g(20, 0); this.g(30, elevation); this.g(70, closed ? 1 : 0);
    for (const [x, y] of pts) {
      this.g(0, "VERTEX"); this.g(8, layer); this.g(10, x); this.g(20, y); this.g(30, elevation);
      this.grow(x, y, elevation);
    }
    this.g(0, "SEQEND"); this.g(8, layer);
  }

  polyline3d(layer: string, pts: [number, number, number][], closed: boolean) {
    if (pts.length < 2) return;
    this.g(0, "POLYLINE"); this.g(8, layer); this.g(66, 1);
    this.g(10, 0); this.g(20, 0); this.g(30, 0); this.g(70, 8 | (closed ? 1 : 0));
    for (const [x, y, z] of pts) {
      this.g(0, "VERTEX"); this.g(8, layer); this.g(10, x); this.g(20, y); this.g(30, z); this.g(70, 32);
      this.grow(x, y, z);
    }
    this.g(0, "SEQEND"); this.g(8, layer);
  }

  line(layer: string, a: XY, b: XY, z = 0) {
    this.g(0, "LINE"); this.g(8, layer);
    this.g(10, a[0]); this.g(20, a[1]); this.g(30, z); this.g(11, b[0]); this.g(21, b[1]); this.g(31, z);
    this.grow(a[0], a[1], z); this.grow(b[0], b[1], z);
  }

  circle(layer: string, c: XY, r: number, z = 0) {
    this.g(0, "CIRCLE"); this.g(8, layer); this.g(10, c[0]); this.g(20, c[1]); this.g(30, z); this.g(40, r);
    this.grow(c[0] - r, c[1] - r, z); this.grow(c[0] + r, c[1] + r, z);
  }

  point(layer: string, x: number, y: number, z = 0) {
    this.g(0, "POINT"); this.g(8, layer); this.g(10, x); this.g(20, y); this.g(30, z);
    this.grow(x, y, z);
  }

  /** Single-line text; align "left" | "center" | "right", vertical baseline or middle. */
  text(layer: string, p: XY, height: number, value: string, rotation = 0, align: "left" | "center" | "right" = "center", middle = true, z = 0) {
    const t = value.replace(/[\r\n]+/g, " ");
    this.g(0, "TEXT"); this.g(8, layer);
    this.g(10, p[0]); this.g(20, p[1]); this.g(30, z); this.g(40, height); this.g(1, t);
    if (rotation) this.g(50, rotation);
    const h = align === "center" ? 1 : align === "right" ? 2 : 0;
    const v = middle ? 2 : 0;
    if (h) this.g(72, h);
    if (h || v) { this.g(11, p[0]); this.g(21, p[1]); this.g(31, z); }
    if (v) this.g(73, v);
    this.grow(p[0], p[1], z);
  }

  face(layer: string, a: number[], b: number[], c: number[], d: number[] = c) {
    this.g(0, "3DFACE"); this.g(8, layer);
    this.g(10, a[0]); this.g(20, a[1]); this.g(30, a[2]);
    this.g(11, b[0]); this.g(21, b[1]); this.g(31, b[2]);
    this.g(12, c[0]); this.g(22, c[1]); this.g(32, c[2]);
    this.g(13, d[0]); this.g(23, d[1]); this.g(33, d[2]);
    for (const p of [a, b, c, d]) this.grow(p[0], p[1], p[2]);
  }

  mesh(layer: string, m: Mesh, map: (x: number, y: number, z: number) => number[]) {
    const P = m.positions;
    const v = (i: number) => map(P[3 * i], P[3 * i + 1], P[3 * i + 2]);
    for (let t = 0; t < m.indices.length; t += 3) this.face(layer, v(m.indices[t]), v(m.indices[t + 1]), v(m.indices[t + 2]));
  }

  toString(comment?: string): string {
    const head: string[] = [];
    const g = (code: number, value: string | number) => head.push(String(code), typeof value === "number" ? n(value) : value);
    if (comment) for (const line of comment.split("\n")) g(999, line.slice(0, 250));
    const e = this.ext;
    const ok = Number.isFinite(e.minX);
    g(0, "SECTION"); g(2, "HEADER");
    g(9, "$ACADVER"); g(1, "AC1009");
    g(9, "$INSBASE"); g(10, 0); g(20, 0); g(30, 0);
    g(9, "$EXTMIN"); g(10, ok ? e.minX : 0); g(20, ok ? e.minY : 0); g(30, ok ? e.minZ : 0);
    g(9, "$EXTMAX"); g(10, ok ? e.maxX : 0); g(20, ok ? e.maxY : 0); g(30, ok ? e.maxZ : 0);
    g(9, "$LUNITS"); g(70, 2);
    g(9, "$LUPREC"); g(70, 3);
    g(0, "ENDSEC");
    g(0, "SECTION"); g(2, "TABLES");
    g(0, "TABLE"); g(2, "LTYPE"); g(70, 1);
    g(0, "LTYPE"); g(2, "CONTINUOUS"); g(70, 0); g(3, "Solid line"); g(72, 65); g(73, 0); g(40, 0);
    g(0, "ENDTAB");
    g(0, "TABLE"); g(2, "LAYER"); g(70, this.layers.size + 1);
    g(0, "LAYER"); g(2, "0"); g(70, 0); g(62, 7); g(6, "CONTINUOUS");
    for (const [name, color] of this.layers) { g(0, "LAYER"); g(2, name); g(70, 0); g(62, color); g(6, "CONTINUOUS"); }
    g(0, "ENDTAB");
    g(0, "TABLE"); g(2, "STYLE"); g(70, 1);
    g(0, "STYLE"); g(2, "STANDARD"); g(70, 0); g(40, 0); g(41, 1); g(50, 0); g(71, 0); g(42, 2.5); g(3, "txt"); g(4, "");
    g(0, "ENDTAB");
    g(0, "ENDSEC");
    g(0, "SECTION"); g(2, "BLOCKS"); g(0, "ENDSEC");
    g(0, "SECTION"); g(2, "ENTITIES");
    const tail = ["0", "ENDSEC", "0", "EOF"];
    return head.concat(this.out, tail).join("\r\n") + "\r\n";
  }
}

/** DXF R12 is 8-bit; keep plain ASCII and escape the rest as \U+XXXX (AutoCAD unicode escape). */
export function dxfText(s: string): string {
  let out = "";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    out += c < 128 ? ch : c <= 0xffff ? `\\U+${c.toString(16).toUpperCase().padStart(4, "0")}` : "?";
  }
  return out;
}
