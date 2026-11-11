import type { XY } from "../geo/types";
import { ImportError, type ParsedFile, type SrcFeature, type SrcGeometry, type SrcLayer, type Units } from "./types";

/**
 * ASCII DXF reader. Model-space entities become features in drawing coordinates, with their layer
 * and colour:
 * - LINE, LWPOLYLINE and POLYLINE (bulges become arcs);
 * - ARC, CIRCLE and ELLIPSE;
 * - SPLINE (B-spline evaluated from control points, or through fit points);
 * - POINT, TEXT, MTEXT and ATTRIB;
 * - SOLID, TRACE and 3DFACE;
 * - HATCH boundaries (polyline, line, arc and ellipse edges);
 * - LEADER;
 * - INSERT, including nested blocks and MINSERT arrays, and DIMENSION blocks.
 *
 * Other entity types are counted and reported, never dropped silently. Heights (z) are ignored: the
 * result is a plan.
 */

interface Raw { type: string; codes: number[]; vals: string[] }

const INSUNITS: Record<number, Units> = { 1: "in", 2: "ft", 4: "mm", 5: "cm", 6: "m", 7: "km", 10: "yd", 14: "dm" };

/** AutoCAD Colour Index → "#rrggbb" (1–9 standard, 10–249 the hue wheel, 250–255 greys). */
export function aciColor(i: number): string | undefined {
  const STD: Record<number, string> = { 1: "#ff0000", 2: "#ffff00", 3: "#00ff00", 4: "#00ffff", 5: "#0000ff", 6: "#ff00ff", 7: "#ffffff", 8: "#808080", 9: "#c0c0c0" };
  if (STD[i]) return STD[i];
  if (i >= 250 && i <= 255) { const g = Math.round(51 + (i - 250) * 40.8); const h = g.toString(16).padStart(2, "0"); return `#${h}${h}${h}`; }
  if (i < 10 || i > 249) return undefined;
  const hue = Math.floor((i - 10) / 10) * 15, j = i % 10;
  const v = [1, 1, 0.8, 0.8, 0.6, 0.6, 0.5, 0.5, 0.3, 0.3][j], s = j % 2 ? 0.5 : 1;
  const f = (n: number) => { const k = (n + hue / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return "#" + [f(5), f(3), f(1)].map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("");
}
const trueColor = (v: string) => `#${(parseInt(v, 10) & 0xffffff).toString(16).padStart(6, "0")}`;

/** 2D affine transform [a, b, c, d, e, f]: x' = a x + c y + e, y' = b x + d y + f. */
type M = [number, number, number, number, number, number];
const I: M = [1, 0, 0, 1, 0, 0];
const mul = (p: M, q: M): M => [p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1], p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3], p[0] * q[4] + p[2] * q[5] + p[4], p[1] * q[4] + p[3] * q[5] + p[5]];
const ap = (m: M, [x, y]: XY): XY => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const scaleOf = (m: M) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
const angleOf = (m: M) => (Math.atan2(m[1], m[0]) * 180) / Math.PI;

const num = (e: Raw, code: number, def = 0) => { const k = e.codes.indexOf(code); if (k < 0) return def; const n = parseFloat(e.vals[k]); return Number.isFinite(n) ? n : def; };
const str = (e: Raw, code: number) => { const k = e.codes.indexOf(code); return k < 0 ? undefined : e.vals[k]; };
const all = (e: Raw, code: number) => e.codes.flatMap((c, k) => (c === code ? [parseFloat(e.vals[k])] : []));

function arcPoints(c: XY, r: number, a0: number, a1: number, ccw = true): XY[] {
  let sweep = a1 - a0;
  if (ccw) { while (sweep <= 0) sweep += 2 * Math.PI; } else { while (sweep >= 0) sweep -= 2 * Math.PI; }
  const n = Math.max(6, Math.ceil(Math.abs(sweep) / (Math.PI / 36)));
  return Array.from({ length: n + 1 }, (_, k) => { const a = a0 + (sweep * k) / n; return [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)] as XY; });
}

/** Points of a polyline segment with a bulge (tan of a quarter of the arc angle), end excluded. */
function bulgeSeg(p: XY, q: XY, b: number): XY[] {
  if (!b) return [p];
  const th = 4 * Math.atan(b);
  const dx = q[0] - p[0], dy = q[1] - p[1], c = Math.hypot(dx, dy);
  if (c < 1e-12) return [p];
  const r = c / (2 * Math.sin(th / 2));
  // centre: from the chord midpoint along its normal
  const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
  const h = r * Math.cos(th / 2);
  const cx = mx - (dy / c) * h, cy = my + (dx / c) * h;
  const a0 = Math.atan2(p[1] - cy, p[0] - cx);
  const pts = arcPoints([cx, cy], Math.abs(r), a0, a0 + th, th > 0);
  return pts.slice(0, -1);
}

function polyWithBulges(v: XY[], bulges: number[], closed: boolean): XY[] {
  const out: XY[] = [];
  const n = v.length;
  for (let k = 0; k < n; k++) {
    if (!closed && k === n - 1) { out.push(v[k]); break; }
    out.push(...bulgeSeg(v[k], v[(k + 1) % n], bulges[k] ?? 0));
  }
  return out;
}

/** de Boor evaluation of a (rational) B-spline. */
function bspline(ctrl: XY[], knots: number[], degree: number, weights: number[], samples: number): XY[] {
  const n = ctrl.length;
  if (knots.length !== n + degree + 1) return ctrl;
  const lo = knots[degree], hi = knots[n];
  const w = weights.length === n ? weights : ctrl.map(() => 1);
  const out: XY[] = [];
  for (let s = 0; s <= samples; s++) {
    const t = s === samples ? hi - 1e-9 * (hi - lo) : lo + ((hi - lo) * s) / samples;
    let k = degree;
    while (k < n - 1 && t >= knots[k + 1]) k++;
    const d = Array.from({ length: degree + 1 }, (_, j) => { const p = ctrl[j + k - degree], ww = w[j + k - degree]; return [p[0] * ww, p[1] * ww, ww]; });
    for (let r = 1; r <= degree; r++) for (let j = degree; j >= r; j--) {
      const i = j + k - degree;
      const den = knots[i + degree - r + 1] - knots[i];
      const a = den ? (t - knots[i]) / den : 0;
      for (let c = 0; c < 3; c++) d[j][c] = (1 - a) * d[j - 1][c] + a * d[j][c];
    }
    out.push([d[degree][0] / d[degree][2], d[degree][1] / d[degree][2]]);
  }
  return out;
}

/**
 * Georgian written with the AcadNusx family of fonts (common in Georgian CAD and cadastral files):
 * Latin letters on the Georgian keyboard layout that the font draws as Georgian. Converted to real
 * Georgian so the text is readable and searchable anywhere.
 */
const NUSX: Record<string, string> = {
  a: "ა", b: "ბ", g: "გ", d: "დ", e: "ე", v: "ვ", z: "ზ", T: "თ", i: "ი", k: "კ", l: "ლ", m: "მ", n: "ნ", o: "ო", p: "პ", J: "ჟ", r: "რ", s: "ს", t: "ტ", u: "უ",
  f: "ფ", q: "ქ", R: "ღ", y: "ყ", S: "შ", C: "ჩ", c: "ც", Z: "ძ", w: "წ", W: "ჭ", x: "ხ", j: "ჯ", h: "ჰ",
};
export const nusxToGeorgian = (s: string) => s.replace(/[A-Za-z]/g, (ch) => NUSX[ch] ?? ch);
/** Whether a text style's font is one of the Latin-coded Georgian fonts. */
const NUSX_FONT = /nusx|litnusx|acadmtavr|mtavr/i;

/** Non-ASCII characters written as \U+XXXX (AutoCAD before 2007, and DXF writers that stay ASCII). */
export function unicodeEscapes(s: string): string {
  return s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
}

/** MTEXT without its formatting codes. */
export function plainMtext(s: string): string {
  return s
    .replace(/\\P/g, "\n").replace(/\\~/g, " ")
    .replace(/\\[ACcFfHhLlOoQqTtWwKk][^;\\{}]*;?/g, "")
    .replace(/\\S([^;]*)[#^/]([^;]*);/g, "$1/$2")
    .replace(/[{}]/g, "").replace(/\\\\/g, "\\").trim();
}

interface Prim { geometry: SrcGeometry; entity: string; text?: string; textHeight?: number; rotation?: number }
const MAX_FEATURES = 400_000;

export function parseDxf(text: string): ParsedFile {
  if (text.startsWith("AutoCAD Binary DXF")) throw new ImportError("This is a binary DXF. Save it from your CAD program as an ASCII DXF and import it again.");
  if (/^AC10\d\d/.test(text)) throw new ImportError("This is a DWG file. Save it as DXF (File › Save As › DXF) and import that.");
  const lines = text.split(/\r\n|\r|\n/);
  const codes: number[] = [], vals: string[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const c = parseInt(lines[i], 10);
    if (Number.isNaN(c)) throw new ImportError("This does not look like an ASCII DXF file.");
    codes.push(c); vals.push(lines[i + 1].trim());
  }
  if (!vals.includes("SECTION")) throw new ImportError("This does not look like a DXF file.");

  let units: Units | undefined;
  const layers = new Map<string, SrcLayer>();
  /** text styles whose font writes Georgian with Latin letters */
  const nusxStyles = new Set<string>();
  const blocks = new Map<string, { base: XY; ents: Raw[] }>();
  let entities: Raw[] = [];
  const warnings: string[] = [];

  // entities from index i until code 0 with one of the end names; returns the list and the index after
  const readEntities = (i: number, end: Set<string>): [Raw[], number] => {
    const out: Raw[] = [];
    while (i < codes.length && !(codes[i] === 0 && end.has(vals[i]))) {
      if (codes[i] !== 0) { i++; continue; }
      const e: Raw = { type: vals[i], codes: [], vals: [] };
      i++;
      while (i < codes.length && codes[i] !== 0) { e.codes.push(codes[i]); e.vals.push(vals[i]); i++; }
      out.push(e);
    }
    return [out, i];
  };

  for (let i = 0; i < codes.length; i++) {
    if (!(codes[i] === 0 && vals[i] === "SECTION" && codes[i + 1] === 2)) continue;
    const name = vals[i + 1];
    i += 2;
    if (name === "HEADER") {
      for (; i < codes.length && !(codes[i] === 0 && vals[i] === "ENDSEC"); i++) {
        if (codes[i] === 9 && vals[i] === "$INSUNITS" && codes[i + 1] === 70) units = INSUNITS[parseInt(vals[i + 1], 10)];
      }
    } else if (name === "TABLES") {
      const [ents, j] = readEntities(i, new Set(["ENDSEC"]));
      for (const e of ents) if (e.type === "STYLE" && NUSX_FONT.test(`${str(e, 3) ?? ""} ${str(e, 4) ?? ""}`)) nusxStyles.add((str(e, 2) ?? "").toUpperCase());
      for (const e of ents) if (e.type === "LAYER") {
        const n = str(e, 2) ?? "0";
        const ci = num(e, 62, 7), tc = str(e, 420), flags = num(e, 70);
        layers.set(n, { name: n, color: tc ? trueColor(tc) : aciColor(Math.abs(ci)), off: ci < 0 || (flags & 1) === 1 });
      }
      i = j;
    } else if (name === "BLOCKS") {
      while (i < codes.length && !(codes[i] === 0 && vals[i] === "ENDSEC")) {
        if (codes[i] === 0 && vals[i] === "BLOCK") {
          // the BLOCK record itself
          const b: Raw = { type: "BLOCK", codes: [], vals: [] };
          let j = i + 1;
          while (j < codes.length && codes[j] !== 0) { b.codes.push(codes[j]); b.vals.push(vals[j]); j++; }
          const [ents, k] = readEntities(j, new Set(["ENDBLK"]));
          blocks.set(str(b, 2) ?? "", { base: [num(b, 10), num(b, 20)], ents });
          i = k + 1;
        } else i++;
      }
    } else if (name === "ENTITIES") {
      const [ents, j] = readEntities(i, new Set(["ENDSEC"]));
      entities = ents;
      i = j;
    }
  }

  const unsupported: Record<string, number> = {};
  const skip = (t: string) => { unsupported[t] = (unsupported[t] ?? 0) + 1; };
  const features: SrcFeature[] = [];
  let paper = 0, truncated = false, ocs = 0;
  const layerColor = (l: string) => layers.get(l)?.color;

  /** Geometry of one entity in its own (block) coordinates; POLYLINE/INSERT handled by the walker. */
  const geom = (e: Raw): Prim[] | null => {
    const t = e.type;
    const P = (cx: number, cy: number): XY => [num(e, cx), num(e, cy)];
    switch (t) {
      case "LINE": return [{ entity: t, geometry: { type: "LineString", coordinates: [P(10, 20), P(11, 21)] } }];
      case "POINT": return [{ entity: t, geometry: { type: "Point", coordinates: P(10, 20) } }];
      case "LWPOLYLINE": {
        const v: XY[] = [], b: number[] = [];
        for (let k = 0; k < e.codes.length; k++) {
          if (e.codes[k] === 10) { v.push([parseFloat(e.vals[k]), 0]); b.push(0); }
          else if (e.codes[k] === 20 && v.length) v[v.length - 1][1] = parseFloat(e.vals[k]);
          else if (e.codes[k] === 42 && v.length) b[b.length - 1] = parseFloat(e.vals[k]);
        }
        const closed = (num(e, 70) & 1) === 1;
        return v.length < 2 ? null : [line(polyWithBulges(v, b, closed), closed, t)];
      }
      case "CIRCLE": return [line(arcPoints(P(10, 20), num(e, 40), 0, 2 * Math.PI).slice(0, -1), true, t)];
      case "ARC": return [line(arcPoints(P(10, 20), num(e, 40), (num(e, 50) * Math.PI) / 180, (num(e, 51) * Math.PI) / 180), false, t)];
      case "ELLIPSE": {
        const c = P(10, 20), m: XY = [num(e, 11), num(e, 21)], k = num(e, 40, 1);
        const t0 = num(e, 41, 0);
        let t1 = num(e, 42, 2 * Math.PI);
        while (t1 <= t0) t1 += 2 * Math.PI;
        const full = Math.abs(t1 - t0 - 2 * Math.PI) < 1e-6;
        const n = Math.max(12, Math.ceil(((t1 - t0) / (2 * Math.PI)) * 96));
        const pts = Array.from({ length: n + 1 }, (_, s) => { const a = t0 + ((t1 - t0) * s) / n; return [c[0] + m[0] * Math.cos(a) - m[1] * k * Math.sin(a), c[1] + m[1] * Math.cos(a) + m[0] * k * Math.sin(a)] as XY; });
        return [line(full ? pts.slice(0, -1) : pts, full, t)];
      }
      case "SPLINE": {
        const xs = all(e, 10), ys = all(e, 20), fx = all(e, 11), fy = all(e, 21);
        const closed = (num(e, 70) & 1) === 1;
        let pts: XY[];
        if (xs.length >= 2) {
          const ctrl = xs.map((x, k) => [x, ys[k] ?? 0] as XY);
          pts = bspline(ctrl, all(e, 40), num(e, 71, 3), all(e, 41), Math.min(800, Math.max(24, ctrl.length * 10)));
        } else if (fx.length >= 2) pts = fx.map((x, k) => [x, fy[k] ?? 0] as XY);
        else return null;
        return [line(pts, closed, t)];
      }
      case "TEXT": case "ATTRIB": {
        const aligned = num(e, 72) !== 0 || num(e, 73) !== 0 || num(e, 74) !== 0;
        const at = aligned && e.codes.includes(11) ? P(11, 21) : P(10, 20);
        const raw = unicodeEscapes(str(e, 1) ?? "");
        const georgian = nusxStyles.has((str(e, 7) ?? "STANDARD").toUpperCase());
        return [{ entity: t, geometry: { type: "Point", coordinates: at }, text: georgian ? nusxToGeorgian(raw) : raw, textHeight: num(e, 40, 1), rotation: num(e, 50) }];
      }
      case "MTEXT": {
        const body = e.codes.flatMap((c, k) => (c === 3 ? [e.vals[k]] : [])).join("") + (str(e, 1) ?? "");
        const rot = e.codes.includes(11) ? (Math.atan2(num(e, 21), num(e, 11)) * 180) / Math.PI : num(e, 50);
        // the style's font, or a font switched on inside the text (\fAcadNusx|…)
        const georgian = nusxStyles.has((str(e, 7) ?? "STANDARD").toUpperCase()) || /\\f[^;|]*(nusx|mtavr)/i.test(body);
        const plain = unicodeEscapes(plainMtext(body));
        return [{ entity: t, geometry: { type: "Point", coordinates: P(10, 20) }, text: georgian ? nusxToGeorgian(plain) : plain, textHeight: num(e, 40, 1), rotation: rot }];
      }
      case "SOLID": case "TRACE": case "3DFACE": {
        const pts = [P(10, 20), P(11, 21), t === "3DFACE" ? P(12, 22) : P(13, 23), t === "3DFACE" ? P(13, 23) : P(12, 22)];
        const uniq = pts.filter((p, k) => k === 0 || p[0] !== pts[k - 1][0] || p[1] !== pts[k - 1][1]);
        return uniq.length < 3 ? null : [{ entity: t, geometry: { type: "Polygon", coordinates: [uniq] } }];
      }
      case "LEADER": {
        const xs = all(e, 10), ys = all(e, 20);
        return xs.length < 2 ? null : [line(xs.map((x, k) => [x, ys[k] ?? 0]), false, t)];
      }
      case "HATCH": return hatch(e);
      default: return null;
    }
  };

  function line(pts: XY[], closed: boolean, entity: string): Prim {
    return closed && pts.length >= 3
      ? { entity, geometry: { type: "Polygon", coordinates: [pts] } }
      : { entity, geometry: { type: "LineString", coordinates: pts } };
  }

  /** Boundary loops of a HATCH as one polygon (outer and holes, even-odd). */
  function hatch(e: Raw): Prim[] | null {
    const C = e.codes, V = e.vals;
    let k = C.indexOf(91);
    if (k < 0) return null;
    const paths = parseInt(V[k], 10);
    const rings: XY[][] = [];
    k++;
    const f = (kk: number) => parseFloat(V[kk]);
    const until = (code: number) => { while (k < C.length && C[k] !== code) k++; };
    for (let p = 0; p < paths && k < C.length; p++) {
      until(92);
      const flags = parseInt(V[k], 10); k++;
      if (flags & 2) {
        until(72); const hasBulge = parseInt(V[k], 10) === 1; k++;
        until(93); const n = parseInt(V[k], 10); k++;
        const v: XY[] = [], b: number[] = [];
        for (let s = 0; s < n; s++) {
          until(10); const x = f(k); k++; until(20); const y = f(k); k++;
          v.push([x, y]);
          b.push(hasBulge && C[k] === 42 ? f(k++) : 0);
        }
        if (v.length >= 3) rings.push(polyWithBulges(v, b, true));
      } else {
        until(93); const n = parseInt(V[k], 10); k++;
        const ring: XY[] = [];
        for (let s = 0; s < n; s++) {
          until(72); const type = parseInt(V[k], 10); k++;
          if (type === 1) {
            until(10); const x0 = f(k); k++; until(20); const y0 = f(k); k++;
            until(11); const x1 = f(k); k++; until(21); const y1 = f(k); k++;
            ring.push([x0, y0], [x1, y1]);
          } else if (type === 2) {
            until(10); const cx = f(k); k++; until(20); const cy = f(k); k++;
            until(40); const r = f(k); k++; until(50); const a0 = f(k); k++; until(51); const a1 = f(k); k++;
            until(73); const ccw = parseInt(V[k], 10) !== 0; k++;
            const s0 = ccw ? a0 : -a0, s1 = ccw ? a1 : -a1;
            ring.push(...arcPoints([cx, cy], r, (s0 * Math.PI) / 180, (s1 * Math.PI) / 180, ccw));
          } else if (type === 3) {
            until(10); const cx = f(k); k++; until(20); const cy = f(k); k++;
            until(11); const mx = f(k); k++; until(21); const my = f(k); k++;
            until(40); const ratio = f(k); k++; until(50); let a0 = (f(k) * Math.PI) / 180; k++; until(51); let a1 = (f(k) * Math.PI) / 180; k++;
            until(73); const ccw = parseInt(V[k], 10) !== 0; k++;
            if (!ccw) { [a0, a1] = [-a0, -a1]; }
            let sweep = a1 - a0; while (sweep <= 0) sweep += 2 * Math.PI;
            const n2 = Math.max(8, Math.ceil(sweep / (Math.PI / 24)));
            for (let q = 0; q <= n2; q++) { const a = a0 + (sweep * q) / n2; ring.push([cx + mx * Math.cos(a) - my * ratio * Math.sin(a), cy + my * Math.cos(a) + mx * ratio * Math.sin(a)]); }
          } else {
            skip("HATCH spline edge");
            return null;
          }
        }
        const clean = ring.filter((p, q) => q === 0 || Math.abs(p[0] - ring[q - 1][0]) > 1e-9 || Math.abs(p[1] - ring[q - 1][1]) > 1e-9);
        if (clean.length >= 3) rings.push(clean);
      }
      until(97); k++;
    }
    return rings.length ? [{ entity: "HATCH", geometry: { type: "Polygon", coordinates: rings } }] : null;
  }

  const emit = (p: Prim, m: M, layer: string, color: string | undefined) => {
    if (features.length >= MAX_FEATURES) { truncated = true; return; }
    const tr = (pts: XY[]) => pts.map((q) => ap(m, q));
    const g = p.geometry;
    const geometry: SrcGeometry = g.type === "Point" ? { type: "Point", coordinates: ap(m, g.coordinates) }
      : g.type === "LineString" ? { type: "LineString", coordinates: tr(g.coordinates) }
      : { type: "Polygon", coordinates: g.coordinates.map(tr) };
    const f: SrcFeature = { layer, geometry, entity: p.entity, color };
    if (p.text !== undefined) { f.text = p.text; f.textHeight = (p.textHeight ?? 1) * scaleOf(m); f.rotation = (p.rotation ?? 0) + angleOf(m); }
    features.push(f);
  };

  /** OCS with extrusion (0, 0, -1): x is mirrored (the arbitrary-axis case of most mirrored blocks). */
  const ocsMatrix = (e: Raw): M => {
    const z = num(e, 230, 1);
    if (z >= 0) return I;
    if (Math.abs(num(e, 210)) > 1e-9 || Math.abs(num(e, 220)) > 1e-9) ocs++;
    return [-1, 0, 0, 1, 0, 0];
  };

  const walk = (ents: Raw[], m: M, parentLayer: string | null, parentColor: string | undefined, depth: number) => {
    for (let k = 0; k < ents.length; k++) {
      const e = ents[k];
      if (num(e, 67) === 1) { paper++; continue; }
      let layer = str(e, 8) ?? "0";
      if (layer === "0" && parentLayer) layer = parentLayer;
      if (!layers.has(layer)) layers.set(layer, { name: layer });
      const ci = num(e, 62, 256), tc = str(e, 420);
      const color = tc ? trueColor(tc) : ci === 0 ? parentColor : ci === 256 ? layerColor(layer) ?? parentColor : aciColor(Math.abs(ci));
      const om = mul(m, ocsMatrix(e));
      if (e.type === "POLYLINE") {
        const flags = num(e, 70);
        const v: XY[] = [], b: number[] = [];
        let j = k + 1;
        for (; j < ents.length && ents[j].type === "VERTEX"; j++) {
          const vf = num(ents[j], 70);
          if (vf & 128 && !(vf & 64)) continue; // face records of a polyface mesh
          v.push([num(ents[j], 10), num(ents[j], 20)]);
          b.push(num(ents[j], 42));
        }
        if (j < ents.length && ents[j].type === "SEQEND") j++;
        k = j - 1;
        if (flags & 16 || flags & 64) { skip(flags & 64 ? "POLYLINE (polyface mesh)" : "POLYLINE (polygon mesh)"); continue; }
        if (v.length >= 2) emit(line(polyWithBulges(v, b, (flags & 1) === 1), (flags & 1) === 1, "POLYLINE"), flags & 8 ? m : om, layer, color);
        continue;
      }
      if (e.type === "INSERT" || e.type === "DIMENSION") {
        const name = str(e, 2) ?? "";
        const blk = blocks.get(name);
        // attributes follow an INSERT until SEQEND (absolute positions, outside the block transform)
        if (e.type === "INSERT" && num(e, 66) === 1) {
          let j = k + 1;
          for (; j < ents.length && ents[j].type === "ATTRIB"; j++) {
            const a = ents[j];
            if ((num(a, 70) & 1) === 1) continue; // invisible
            const pr = geom(a);
            if (pr) for (const p of pr) emit(p, mul(m, ocsMatrix(a)), layer, color);
          }
          if (j < ents.length && ents[j].type === "SEQEND") j++;
          k = j - 1;
        }
        if (!blk) { if (e.type === "INSERT") warnings.push(`Block "${name}" is used but not defined.`); continue; }
        if (depth > 12) { warnings.push(`Blocks nested more than 12 deep were not expanded (${name}).`); continue; }
        if (e.type === "DIMENSION") { walk(blk.ents, m, layer, color, depth + 1); continue; }
        const sx = num(e, 41, 1), sy = num(e, 42, 1), rot = (num(e, 50) * Math.PI) / 180;
        const cols = Math.max(1, num(e, 70, 1)), rows = Math.max(1, num(e, 71, 1)), dx = num(e, 44), dy = num(e, 45);
        const cos = Math.cos(rot), sin = Math.sin(rot);
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
          const t: M = mul(mul(mul([cos, sin, -sin, cos, num(e, 10), num(e, 20)], [1, 0, 0, 1, c * dx, r * dy]), [sx, 0, 0, sy, 0, 0]), [1, 0, 0, 1, -blk.base[0], -blk.base[1]]);
          walk(blk.ents, mul(om, t), layer, color, depth + 1);
        }
        continue;
      }
      if (["VERTEX", "SEQEND", "ATTDEF", "VIEWPORT"].includes(e.type)) continue;
      const pr = geom(e);
      if (!pr) { if (!["LWPOLYLINE", "SPLINE", "HATCH", "SOLID", "TRACE", "3DFACE", "LEADER"].includes(e.type)) skip(e.type); continue; }
      for (const p of pr) emit(p, om, layer, color);
    }
  };
  walk(entities, I, null, undefined, 0);

  if (paper) warnings.push(`${paper.toLocaleString("en-US")} paper-space entities (layouts) were left out; only model space is imported.`);
  if (ocs) warnings.push(`${ocs} entities use a tilted coordinate system and were drawn as if flat.`);
  if (truncated) warnings.push(`The drawing has more than ${MAX_FEATURES.toLocaleString("en-US")} pieces; the rest were left out.`);
  if (!features.length) warnings.push("No drawable model-space geometry was found.");
  const used = new Set(features.map((f) => f.layer));
  return { format: "dxf", features, layers: [...layers.values()].filter((l) => used.has(l.name)), units, unsupported, warnings };
}
